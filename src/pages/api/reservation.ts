import type { NextApiRequest, NextApiResponse } from "next"
import { randomUUID } from "node:crypto"
import { badRequest, respond } from "src/helpers-api"
import { firestore, getObject, getToken } from "src/helpers-api/firebase"
import {
  findSlot,
  getProducer,
  getProduct,
  getUnitLabel,
  normalizeEmail,
  sendBuyerEmail,
  sendProducerEmail,
  type ApiSlot,
} from "src/helpers-api/reservation"
import { getSlotEnd, getSlotKey } from "src/helpers/date"
import { validatePhoneNumber } from "src/helpers/validators"
import type { ReservationsResponse } from "src/models/Booking"
import type { Booking, User } from "src/types/model"

interface ReservationPayload {
  productId: string
  slot: { date: number; heureDebut: string; heureFin: string }
  quantity: number
  phone: string
  email: string
  // Acheteur sans compte uniquement (avec un compte, le nom vient de son profil)
  firstname?: string
  lastname?: string
}

// Modification par le producteur de la quantité d'une réservation d'acheteur (PATCH).
interface OwnerUpdatePayload {
  productId: string
  bookingId: string
  quantity: number
}

interface ReservationErrors {
  slot?: string
  quantity?: string
  phone?: string
  email?: string
  firstname?: string
  lastname?: string
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const NAME_MAX_LENGTH = 100

const DUPLICATE_EMAIL_ERROR =
  "Une réservation existe déjà avec cette adresse pour cette annonce. Pour la modifier, contactez le producteur, ou annulez-la avec le lien reçu par e-mail puis réservez à nouveau."

// Issue de la transaction de réservation (POST)
type TransactionResult =
  | { status: "duplicate" }
  | { status: "full"; remaining: number }
  | { status: "saved"; booking: Booking; wasUpdate: boolean }

// Le secret du lien d'annulation d'une réservation sans compte ne quitte jamais le serveur
const withoutSecret = ({ cancelToken: _cancelToken, ...booking }: Booking): Booking => booking

const handler = async (
  req: NextApiRequest,
  res: NextApiResponse<ReservationsResponse | ApiResponse<ReservationErrors>>,
) => {
  if (req.method === "GET") {
    const productId = req.query.productId
    if (typeof productId !== "string" || !productId) {
      return badRequest(res)
    }
    const product = await getProduct(productId)
    if (!product) {
      return badRequest(res, 404)
    }

    const { docs } = await firestore.collection("bookings").where("productId", "==", productId).get()
    const bookings = docs.map((doc) => withoutSecret(getObject(doc) as Booking)).sort((a, b) => a.created - b.created)

    const booked: Record<string, number> = {}
    for (const booking of bookings) {
      const key = getSlotKey(new Date(booking.slotDate), booking.heureDebut, booking.heureFin)
      booked[key] = (booked[key] ?? 0) + booking.quantity
    }

    const token = await getToken(req)
    const owner = Boolean(token && token.uid === product.uid)

    const body: ReservationsResponse = { owner, booked }
    if (token) {
      // La réservation de l'appelant connecté uniquement (préremplissage du formulaire côté
      // acheteur) : ses données personnelles restent confinées à leur propriétaire.
      const own = bookings.find((booking) => booking.uid === token.uid)
      if (own) {
        body.booking = own
      }
    }
    if (owner) {
      // Informations personnelles des acheteurs et créneaux persistés : réservés au producteur
      // propriétaire (la page de gestion reflète l'annonce enregistrée, pas les modifications du
      // formulaire en cours).
      body.bookings = bookings
      body.slots = (product.slots ?? [])
        .filter(
          (slot): slot is ApiSlot & { reservation: NonNullable<ApiSlot["reservation"]> } => slot.reservation != null,
        )
        .sort((a, b) => a.date - b.date || a.heureDebut.localeCompare(b.heureDebut))
    }
    return res.status(200).json(body)
  }

  // Réservation (ou sa modification) par un acheteur connecté, ou réservation d'un acheteur sans
  // compte (sans token) : une seule réservation par adresse e-mail et par annonce.
  if (req.method === "POST") {
    const token = await getToken(req)

    const payload = req.body as ReservationPayload
    const product = payload.productId ? await getProduct(payload.productId) : null
    if (!product) {
      return badRequest(res, 404)
    }

    const slot = findSlot(product, payload.slot?.date, payload.slot?.heureDebut, payload.slot?.heureFin)
    const now = Date.now()
    const quantity = Number(payload.quantity)
    const phone = String(payload.phone ?? "").trim()
    const email = String(payload.email ?? "").trim()
    const unitLabel = getUnitLabel(product.unit)

    const errors: ReservationErrors = {}
    if (!slot) {
      errors.slot = "Ce créneau n'est plus disponible"
    } else if (slot.reservation == null) {
      errors.slot = "La réservation n'est plus active sur ce créneau"
    } else if (getSlotEnd(new Date(slot.date), slot.heureFin) < now) {
      errors.slot = "Ce créneau est passé"
    }
    if (!Number.isInteger(quantity) || quantity <= 0) {
      errors.quantity = "La quantité doit être un nombre entier supérieur à 0"
    } else if (slot?.reservation?.maxQuantityPerPerson != null && quantity > slot.reservation.maxQuantityPerPerson) {
      errors.quantity = `La quantité ne peut pas dépasser ${slot.reservation.maxQuantityPerPerson} ${unitLabel}`.trim()
    }
    if (!validatePhoneNumber(phone)) {
      errors.phone = "Désolé, le numéro de téléphone est invalide"
    }
    if (!EMAIL_REGEX.test(email)) {
      errors.email = "Adresse e-mail invalide"
    }

    let firstname = ""
    let lastname = ""
    if (token) {
      const userDoc = await firestore.collection("users").doc(token.uid).get()
      const user = getObject(userDoc) as User | null
      if (!user) {
        return badRequest(res, 403)
      }
      firstname = user.firstname
      lastname = user.lastname
    } else {
      firstname = String(payload.firstname ?? "").trim()
      lastname = String(payload.lastname ?? "").trim()
      if (!firstname) {
        errors.firstname = "Le prénom est obligatoire"
      } else if (firstname.length > NAME_MAX_LENGTH) {
        errors.firstname = "Le prénom est trop long"
      }
      if (!lastname) {
        errors.lastname = "Le nom est obligatoire"
      } else if (lastname.length > NAME_MAX_LENGTH) {
        errors.lastname = "Le nom est trop long"
      }
    }

    if (Object.keys(errors).length > 0) {
      return respond<ReservationErrors>(res, errors)
    }
    if (!slot || slot.reservation == null) {
      // Déjà couvert par les erreurs ci-dessus : garde-fou (nécessaire au narrowing).
      return badRequest(res)
    }

    // La transaction rend le dépassement impossible si plusieurs acheteurs réservent le même
    // créneau en même temps, et le doublon d'adresse si la même adresse réserve deux fois.
    const bookingRef = firestore
      .collection("bookings")
      .doc(token ? `${payload.productId}_${token.uid}` : `${payload.productId}_guest_${randomUUID()}`)
    const { date: slotDate, heureDebut, heureFin } = payload.slot
    const totalQuantity = slot.reservation.totalQuantity

    const result = await firestore.runTransaction<TransactionResult>(async (transaction) => {
      const existingDoc = await transaction.get(bookingRef)
      const existing = existingDoc.exists ? (getObject(existingDoc) as Booking) : null

      const { docs } = await transaction.get(
        firestore.collection("bookings").where("productId", "==", payload.productId),
      )
      const others = docs.filter((doc) => doc.id !== bookingRef.id).map((doc) => getObject(doc) as Booking)

      if (others.some((booking) => normalizeEmail(booking.email ?? "") === normalizeEmail(email))) {
        return { status: "duplicate" }
      }

      const booked = others
        .filter(
          (booking) =>
            booking.slotDate === slotDate && booking.heureDebut === heureDebut && booking.heureFin === heureFin,
        )
        .reduce((sum, booking) => sum + booking.quantity, 0)

      const remaining = totalQuantity - booked
      if (quantity > remaining) {
        return { status: "full", remaining }
      }

      const booking: Omit<Booking, "objectID"> = {
        productId: payload.productId,
        uid: token ? token.uid : "",
        slotDate,
        heureDebut,
        heureFin,
        quantity,
        phone,
        email,
        firstname,
        lastname,
        created: existing?.created ?? now,
      }
      if (existing) {
        booking.updated = now
      }
      if (!token) {
        booking.guest = true
        booking.cancelToken = randomUUID()
      }
      transaction.set(bookingRef, booking)
      return { status: "saved", booking: { ...booking, objectID: bookingRef.id }, wasUpdate: existing != null }
    })

    if (result.status === "duplicate") {
      errors.email = DUPLICATE_EMAIL_ERROR
      return respond<ReservationErrors>(res, errors)
    }
    if (result.status === "full") {
      errors.quantity = [`Il ne reste que ${result.remaining}`, unitLabel, "pour ce créneau"].filter(Boolean).join(" ")
      return respond<ReservationErrors>(res, errors)
    }

    // E-mails au producteur et à l'acheteur, hors transaction : un échec d'envoi ne doit pas faire
    // échouer la réservation.
    const { booking: saved, wasUpdate } = result
    const producer = await getProducer(product)
    await sendProducerEmail(
      wasUpdate ? "Modification de réservation" : "Nouvelle réservation",
      saved,
      product,
      producer,
    )
    await sendBuyerEmail(wasUpdate ? "updated" : "created", saved, product, producer)

    return respond(res)
  }

  // Quantité d'une réservation modifiée par le producteur propriétaire de l'annonce, dans les mêmes
  // limites que l'acheteur (quota par personne, restant du créneau). L'acheteur en est prévenu
  // par e-mail.
  if (req.method === "PATCH") {
    const token = await getToken(req)
    if (!token) {
      return badRequest(res, 403)
    }

    const payload = req.body as OwnerUpdatePayload
    const product = payload.productId ? await getProduct(payload.productId) : null
    if (!product) {
      return badRequest(res, 404)
    }
    if (token.uid !== product.uid) {
      return badRequest(res, 403)
    }

    if (typeof payload.bookingId !== "string" || !payload.bookingId) {
      return badRequest(res)
    }
    const bookingRef = firestore.collection("bookings").doc(payload.bookingId)
    const bookingDoc = await bookingRef.get()
    const booking = bookingDoc.exists ? (getObject(bookingDoc) as Booking) : null
    if (!booking || booking.productId !== payload.productId) {
      return badRequest(res, 404)
    }

    const slot = findSlot(product, booking.slotDate, booking.heureDebut, booking.heureFin)
    const now = Date.now()
    const quantity = Number(payload.quantity)
    const unitLabel = getUnitLabel(product.unit)

    const errors: ReservationErrors = {}
    if (!slot) {
      errors.slot = "Ce créneau n'est plus disponible"
    } else if (slot.reservation == null) {
      errors.slot = "La réservation n'est plus active sur ce créneau"
    } else if (getSlotEnd(new Date(slot.date), slot.heureFin) < now) {
      errors.slot = "Ce créneau est passé"
    }
    if (!Number.isInteger(quantity) || quantity <= 0) {
      errors.quantity = "La quantité doit être un nombre entier supérieur à 0"
    } else if (slot?.reservation?.maxQuantityPerPerson != null && quantity > slot.reservation.maxQuantityPerPerson) {
      errors.quantity = `La quantité ne peut pas dépasser ${slot.reservation.maxQuantityPerPerson} ${unitLabel}`.trim()
    }
    if (Object.keys(errors).length > 0) {
      return respond<ReservationErrors>(res, errors)
    }
    if (!slot || slot.reservation == null) {
      // Déjà couvert par les erreurs ci-dessus : garde-fou (nécessaire au narrowing).
      return badRequest(res)
    }

    const totalQuantity = slot.reservation.totalQuantity
    let remaining = 0
    let found = true
    let current: Booking = booking

    await firestore.runTransaction(async (transaction) => {
      const currentDoc = await transaction.get(bookingRef)
      if (!currentDoc.exists) {
        // Annulée par l'acheteur entre-temps
        found = false
        return
      }
      current = getObject(currentDoc) as Booking

      const { docs } = await transaction.get(
        firestore.collection("bookings").where("productId", "==", payload.productId),
      )
      const booked = docs
        .filter((doc) => doc.id !== bookingRef.id)
        .map((doc) => getObject(doc) as Booking)
        .filter(
          (item) =>
            item.slotDate === booking.slotDate &&
            item.heureDebut === booking.heureDebut &&
            item.heureFin === booking.heureFin,
        )
        .reduce((sum, item) => sum + item.quantity, 0)

      remaining = totalQuantity - booked
      if (quantity > remaining) {
        return
      }
      transaction.update(bookingRef, { quantity, updated: now })
    })

    if (!found) {
      return badRequest(res, 404)
    }
    if (quantity > remaining) {
      errors.quantity = [`Il ne reste que ${remaining}`, unitLabel, "pour ce créneau"].filter(Boolean).join(" ")
      return respond<ReservationErrors>(res, errors)
    }

    // E-mail à l'acheteur, après l'enregistrement : un échec d'envoi ne doit pas faire échouer la
    // modification.
    if (current.quantity !== quantity) {
      const producer = await getProducer(product)
      await sendBuyerEmail("producerUpdated", { ...current, quantity }, product, producer)
    }

    return respond(res)
  }

  // Annulation d'une réservation par l'acheteur connecté : le doc est identifié de façon
  // déterministe (productId + uid de l'appelant), la suppression libère le quota pour les autres
  // acheteurs. Sans compte, l'annulation passe par le lien de l'e-mail (/api/reservation-cancel).
  if (req.method === "DELETE") {
    const token = await getToken(req)
    if (!token) {
      return badRequest(res, 403)
    }
    const productId = req.body?.productId
    if (typeof productId !== "string" || !productId) {
      return badRequest(res)
    }

    const bookingRef = firestore.collection("bookings").doc(`${productId}_${token.uid}`)
    const bookingDoc = await bookingRef.get()
    if (!bookingDoc.exists) {
      return badRequest(res, 404)
    }
    const booking = getObject(bookingDoc) as Booking

    // L'annulation reste possible sur une annonce indisponible (créneau retiré, annonce
    // supprimée) : elle n'est refusée que si le créneau lui-même est passé.
    if (getSlotEnd(new Date(booking.slotDate), booking.heureFin) < Date.now()) {
      return badRequest(res, 400)
    }

    await bookingRef.delete()

    // E-mails au producteur et à l'acheteur, après la suppression : un échec d'envoi ne doit pas
    // faire échouer l'annulation. Annonce introuvable (supprimée) : pas d'e-mail.
    const product = await getProduct(productId)
    if (product) {
      const producer = await getProducer(product)
      await sendProducerEmail("Annulation de réservation", booking, product, producer)
      await sendBuyerEmail("cancelled", booking, product, producer)
    }

    return respond(res)
  }

  badRequest(res)
}

export default handler
