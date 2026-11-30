import { timingSafeEqual } from "node:crypto"
import { UNIT_LABELS } from "src/constants"
import { DEFAULT_SITE_URL } from "src/constants/communication"
import { firestore, getObject, toMillis } from "src/helpers-api/firebase"
import { sendEmail } from "src/helpers-api/mail"
import { formatDate } from "src/helpers/date"
import { formatPhone } from "src/helpers/text"
import type { Booking, Product, Unit, User } from "src/types/model"

// Utilitaires partagés par les API de réservation (/api/reservation, /api/reservation-cancel) :
// lecture de l'annonce, e-mails au producteur et à l'acheteur.

// getProduct normalise les dates des créneaux en ms (getObject ne convertit en ms que les
// Timestamps de premier niveau, ceux imbriqués dans slots arrivent en { seconds }), d'où ce type
// local plutôt que Product.slots (date: Date côté client).
export interface ApiSlot {
  date: number
  heureDebut: string
  heureFin: string
  reservation?: {
    totalQuantity: number
    maxQuantityPerPerson?: number | null
    instructions?: string | null
  } | null
}

export interface ApiProduct extends Omit<Product, "slots"> {
  slots?: ApiSlot[]
}

export const escapeHtml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")

export const getUnitLabel = (unit: Unit | null | undefined) => (unit ? UNIT_LABELS[unit] : "")

export const getProduct = async (id: string) => {
  const doc = await firestore.collection("products").doc(id).get()
  if (!doc.exists) {
    return null
  }
  const product = getObject(doc) as ApiProduct
  // getObject ne convertit en ms que les Timestamps de premier niveau : les dates des créneaux
  // arrivent donc en { seconds }. Normalisation en ms, nécessaire pour la comparaison avec
  // la date envoyée par l'acheteur (POST) et pour la réponse GET. Valeur inattendue : 0 (créneau
  // traité comme passé).
  product.slots = (product.slots ?? []).map((slot) => ({ ...slot, date: toMillis(slot.date) ?? 0 }))
  return product
}

export const findSlot = (product: ApiProduct, slotDate: number, heureDebut: string, heureFin: string) =>
  (product.slots ?? []).find(
    (item) => item.date === slotDate && item.heureDebut === heureDebut && item.heureFin === heureFin,
  )

export const getProducer = async (product: ApiProduct) => {
  const producerDoc = await firestore.collection("users").doc(product.uid).get()
  return getObject(producerDoc) as User | null
}

// Adresses comparées sans tenir compte des majuscules ni des espaces autour
export const normalizeEmail = (email: string) => email.trim().toLowerCase()

// Comparaison en temps constant du secret du lien d'annulation
export const isValidCancelToken = (booking: Booking, token: string) => {
  if (!booking.guest || !booking.cancelToken || !token) {
    return false
  }
  const expected = Buffer.from(booking.cancelToken)
  const given = Buffer.from(token)
  return expected.length === given.length && timingSafeEqual(expected, given)
}

export const getCancelUrl = (booking: Pick<Booking, "objectID" | "cancelToken">) => {
  const baseUrl = process.env.NEXT_PUBLIC_URL || DEFAULT_SITE_URL
  return `${baseUrl}/reservation/annuler?id=${encodeURIComponent(booking.objectID)}&token=${encodeURIComponent(
    booking.cancelToken ?? "",
  )}`
}

const getSlotLabel = (booking: Pick<Booking, "slotDate" | "heureDebut" | "heureFin">) =>
  `Le ${formatDate(booking.slotDate)} de ${booking.heureDebut} à ${booking.heureFin}`

const getQuantityLabel = (quantity: number, totalQuantity: number | null | undefined, unitLabel: string) =>
  `${quantity}${totalQuantity != null ? ` / ${totalQuantity}` : ""}${unitLabel ? ` ${unitLabel}` : ""}`

// E-mail au producteur (nouvelle réservation, modification, annulation). Un échec d'envoi est
// seulement journalisé : il ne doit pas faire échouer l'opération de l'acheteur.
export const sendProducerEmail = async (
  label: "Nouvelle réservation" | "Modification de réservation" | "Annulation de réservation",
  booking: Pick<
    Booking,
    "slotDate" | "heureDebut" | "heureFin" | "quantity" | "firstname" | "lastname" | "phone" | "email" | "guest"
  >,
  product: ApiProduct,
  producer: User | null,
) => {
  const recipient = producer?.email ?? product.email
  if (!recipient) {
    return
  }
  const slot = findSlot(product, booking.slotDate, booking.heureDebut, booking.heureFin)
  const slotLabel = getSlotLabel(booking)
  const quantityLabel = getQuantityLabel(booking.quantity, slot?.reservation?.totalQuantity, getUnitLabel(product.unit))
  const quantityTitle = label === "Annulation de réservation" ? "Quantité annulée" : "Quantité réservée"
  const buyer = `${booking.firstname} ${booking.lastname}${booking.guest ? " (sans compte)" : ""}`
  try {
    await sendEmail(
      recipient,
      `${label} — ${product.title}`,
      [
        `<p>${label} pour votre annonce <strong>${escapeHtml(product.title)}</strong>.</p>`,
        "<ul>",
        `<li>Créneau : ${slotLabel}</li>`,
        `<li>${quantityTitle} : ${quantityLabel}</li>`,
        `<li>Réservé par : ${escapeHtml(buyer)}</li>`,
        `<li>Téléphone : ${escapeHtml(booking.phone)}</li>`,
        `<li>E-mail : ${escapeHtml(booking.email)}</li>`,
        "</ul>",
      ].join(""),
      [
        `${label} pour votre annonce « ${product.title} ».`,
        `Créneau : ${slotLabel}`,
        `${quantityTitle} : ${quantityLabel}`,
        `Réservé par : ${buyer}`,
        `Téléphone : ${booking.phone}`,
        `E-mail : ${booking.email}`,
      ].join("\n"),
    )
  } catch (error) {
    console.error("reservation: échec de l'e-mail au producteur", error)
  }
}

export type BuyerEmailKind = "created" | "updated" | "cancelled" | "producerUpdated"

const BUYER_EMAIL_TEXTS: Record<BuyerEmailKind, { subject: string; intro: string }> = {
  created: { subject: "Votre réservation", intro: "Votre réservation est bien enregistrée." },
  updated: { subject: "Votre réservation modifiée", intro: "Votre réservation a bien été modifiée." },
  cancelled: { subject: "Votre réservation annulée", intro: "Votre réservation a bien été annulée." },
  producerUpdated: {
    subject: "Votre réservation modifiée par le producteur",
    intro: "Le producteur a modifié la quantité de votre réservation.",
  },
}

// E-mail récapitulatif à l'acheteur (réservation, modification, annulation, quantité changée par
// le producteur). Sans compte, il porte le lien d'annulation (sauf une fois annulée). Un échec
// d'envoi est seulement journalisé.
export const sendBuyerEmail = async (
  kind: BuyerEmailKind,
  booking: Pick<
    Booking,
    "objectID" | "slotDate" | "heureDebut" | "heureFin" | "quantity" | "email" | "firstname" | "guest" | "cancelToken"
  >,
  product: ApiProduct,
  producer: User | null,
) => {
  if (!booking.email) {
    return
  }
  const { subject, intro } = BUYER_EMAIL_TEXTS[kind]
  const slot = findSlot(product, booking.slotDate, booking.heureDebut, booking.heureFin)
  const unitLabel = getUnitLabel(product.unit)
  const quantityLabel = `${booking.quantity}${unitLabel ? ` ${unitLabel}` : ""}`
  const instructions = kind === "cancelled" ? null : (slot?.reservation?.instructions ?? null)
  // Coordonnées publiques de l'annonce, comme sur sa fiche et dans « Mes réservations »
  const producerName = product.producer || [producer?.firstname, producer?.lastname].filter(Boolean).join(" ")
  const phone = product.phone ?? null
  const email = product.email ?? null
  const cancelUrl = booking.guest && booking.cancelToken && kind !== "cancelled" ? getCancelUrl(booking) : null

  const lines: [string, string][] = [
    ["Produit", product.title],
    ["Créneau de retrait", getSlotLabel(booking)],
    [kind === "cancelled" ? "Quantité annulée" : "Quantité réservée", quantityLabel],
    ["Adresse du retrait", product.address],
  ]
  if (instructions) {
    lines.push(["Consignes du producteur", instructions])
  }
  const contact: [string, string][] = [["Producteur", producerName]]
  if (phone) {
    contact.push(["Téléphone", formatPhone(phone)])
  }
  if (email) {
    contact.push(["E-mail", email])
  }

  const outro =
    kind === "cancelled"
      ? null
      : booking.guest
        ? "Pour modifier votre réservation, contactez le producteur. Vous pouvez aussi l'annuler avec le lien ci-dessous, puis réserver à nouveau."
        : "Vous retrouvez, modifiez ou annulez votre réservation dans « Mes réservations »."
  const payment =
    kind === "cancelled" ? null : "Le paiement se fait directement avec le producteur, au moment du retrait."

  const list = (items: [string, string][]) =>
    ["<ul>", ...items.map(([title, value]) => `<li>${escapeHtml(title)} : ${escapeHtml(value)}</li>`), "</ul>"].join("")

  try {
    await sendEmail(
      booking.email,
      `${subject} — ${product.title}`,
      [
        `<p>Bonjour ${escapeHtml(booking.firstname)},</p>`,
        `<p>${escapeHtml(intro)}</p>`,
        list(lines),
        "<p><strong>Contact du producteur</strong></p>",
        list(contact),
        payment ? `<p>${escapeHtml(payment)}</p>` : "",
        outro ? `<p>${escapeHtml(outro)}</p>` : "",
        cancelUrl ? `<p><a href="${escapeHtml(cancelUrl)}">Annuler ma réservation</a></p>` : "",
        "<p>Les Choux d'à Côté</p>",
      ].join(""),
      [
        `Bonjour ${booking.firstname},`,
        "",
        intro,
        "",
        ...lines.map(([title, value]) => `${title} : ${value}`),
        "",
        "Contact du producteur",
        ...contact.map(([title, value]) => `${title} : ${value}`),
        ...(payment ? ["", payment] : []),
        ...(outro ? ["", outro] : []),
        ...(cancelUrl ? ["", `Annuler ma réservation : ${cancelUrl}`] : []),
        "",
        "Les Choux d'à Côté",
      ].join("\n"),
    )
  } catch (error) {
    console.error("reservation: échec de l'e-mail à l'acheteur", error)
  }
}
