import type { NextApiRequest, NextApiResponse } from "next"
import { USER_ROLE } from "src/constants"
import { PRODUCER_EMAIL_TYPES, PRODUCER_EMAILS } from "src/constants/relaunch"
import { badRequest } from "src/helpers-api"
import { firestore, getObject, getToken, toMillis } from "src/helpers-api/firebase"
import { getSlotEnd, getSlotKey, isProductActive } from "src/helpers/date"
import type { BookingSlot } from "src/models/Booking"
import type {
  DashboardProducerFollows,
  DashboardProducerSlots,
  DashboardProduct,
  DashboardProductStatus,
  DashboardRelaunchMonth,
  DashboardRelaunchProducer,
  DashboardResponse,
  DashboardSlot,
} from "src/models/Dashboard"
import type { Booking, Producer, ProducerEmail, Product, User } from "src/types/model"

// Annonce telle que lue depuis Firestore : les dates des créneaux (imbriquées) arrivent en { seconds }
// et sont normalisées en ms via toMillis.
interface ApiProduct extends Omit<Product, "slots"> {
  slots?: BookingSlot[]
  disabled?: number | null // dernière désactivation (absente sur les anciennes annonces)
}

const compareSlots = (a: DashboardSlot, b: DashboardSlot) =>
  a.date - b.date || a.heureDebut.localeCompare(b.heureDebut) || a.heureFin.localeCompare(b.heureFin)

const getProductStatus = (expires: number | null | undefined, now: number): DashboardProductStatus => {
  if (isProductActive(expires, now)) {
    return "online"
  }
  return expires ? "expired" : "disabled"
}

const toDashboardProduct = (product: ApiProduct, now: number): DashboardProduct => {
  const expires = toMillis(product.expires)
  return {
    objectID: product.objectID,
    title: product.title,
    city: product.city ?? "",
    producer: product.producer,
    producerId: product.uid,
    views: product.views ?? 0,
    created: toMillis(product.created) ?? 0,
    updated: toMillis(product.updated),
    disabled: toMillis(product.disabled),
    published: toMillis(product.published),
    expires,
    status: getProductStatus(expires, now),
  }
}

const getMonth = (ts: number) => {
  const date = new Date(ts)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`
}

// Suivi des relances : totaux par mois et par type d'e-mail, et par producteur (administrateurs exclus)
const getRelaunchStats = (emails: ProducerEmail[], producers: Producer[]): DashboardResponse["relaunch"] => {
  const names = Object.fromEntries(producers.map((producer) => [producer.objectID, producer.name]))
  const months: Record<string, DashboardRelaunchMonth> = {}
  const byProducer: Record<string, DashboardRelaunchProducer> = {}

  for (const email of emails) {
    if (!(email.uid in names) || !PRODUCER_EMAIL_TYPES.includes(email.type)) {
      continue
    }
    const key = `${getMonth(email.sent)}_${email.type}`
    const month = (months[key] ??= {
      month: getMonth(email.sent),
      type: email.type,
      sent: 0,
      clicked: 0,
      products: 0,
      republished: 0,
      durations: {},
    })
    const producer = (byProducer[email.uid] ??= {
      uid: email.uid,
      name: names[email.uid],
      received: 0,
      clicked: 0,
      republished: 0,
      lastRepublished: null,
    })
    const republished = Object.values(email.republished ?? {})
    month.sent += 1
    month.products += email.products?.length ?? 0
    month.republished += republished.length
    producer.received += 1
    if (email.clickedAt) {
      month.clicked += 1
      producer.clicked += 1
    }
    for (const { at, days } of republished) {
      month.durations[days] = (month.durations[days] ?? 0) + 1
      producer.republished += 1
      producer.lastRepublished = Math.max(producer.lastRepublished ?? 0, at)
    }
  }

  return {
    months: Object.values(months).sort(
      (a, b) =>
        b.month.localeCompare(a.month) || PRODUCER_EMAIL_TYPES.indexOf(a.type) - PRODUCER_EMAIL_TYPES.indexOf(b.type),
    ),
    producers: Object.values(byProducer).sort(
      (a, b) => a.republished - b.republished || a.clicked - b.clicked || b.received - a.received,
    ),
  }
}

// Tableau de bord des administrateurs : créneaux par producteur (avec le nombre de réservations
// reçues), nombre de suiveurs par producteur, et annonces les plus vues. Les comptes administrateurs
// sont exclus des tableaux.
const handler = async (req: NextApiRequest, res: NextApiResponse<DashboardResponse | ApiResponse<never>>) => {
  if (req.method !== "GET") {
    return badRequest(res)
  }
  const token = await (getToken(req) || Promise.resolve(null)).catch(() => null)
  if (!token) {
    return badRequest(res, 403)
  }
  const currentUser = getObject<User>(await firestore.collection("users").doc(token.uid).get())
  if (!currentUser?.isAdmin) {
    return badRequest(res, 403)
  }

  const [productsSnapshot, producersSnapshot, bookingsSnapshot, emailsSnapshot] = await Promise.all([
    firestore.collection("products").get(),
    firestore.collection("users").where("role", "==", USER_ROLE.PRODUCER).get(),
    firestore.collection("bookings").get(),
    firestore.collection(PRODUCER_EMAILS).get(),
  ])

  const producers = producersSnapshot.docs
    .map((doc) => getObject<Producer>(doc))
    .filter((producer): producer is Producer => producer !== null && !producer.isAdmin)
  const producerIds = producers.map(({ objectID }) => objectID)

  const products = productsSnapshot.docs
    .map((doc) => getObject<ApiProduct>(doc))
    .filter((product): product is ApiProduct => product !== null)
    .map((product) => ({
      ...product,
      slots: (product.slots ?? []).map((slot) => ({ ...slot, date: toMillis(slot.date) ?? 0 })),
    }))

  // Nombre de réservations par créneau (clé = productId_slotKey)
  const booked: Record<string, number> = {}
  for (const doc of bookingsSnapshot.docs) {
    const booking = getObject<Booking>(doc)
    if (!booking) {
      continue
    }
    const slotDate = toMillis(booking.slotDate) ?? 0
    const key = `${booking.productId}_${getSlotKey(new Date(slotDate), booking.heureDebut, booking.heureFin)}`
    booked[key] = (booked[key] ?? 0) + 1
  }

  const now = Date.now()

  // Créneaux, regroupés par producteur
  const slotsByProducer: Record<string, DashboardSlot[]> = {}
  for (const product of products) {
    if (!producerIds.includes(product.uid)) {
      continue
    }
    for (const slot of product.slots) {
      const date = new Date(slot.date)
      const item: DashboardSlot = {
        productId: product.objectID,
        productTitle: product.title,
        productCity: product.city ?? "",
        date: slot.date,
        heureDebut: slot.heureDebut,
        heureFin: slot.heureFin,
        reservationEnabled: slot.reservation != null,
        bookings: booked[`${product.objectID}_${getSlotKey(date, slot.heureDebut, slot.heureFin)}`] ?? 0,
        isPast: getSlotEnd(date, slot.heureFin) < now,
      }
      slotsByProducer[product.uid] = [...(slotsByProducer[product.uid] ?? []), item]
    }
  }

  const slotProducers: DashboardProducerSlots[] = producers
    .map((producer) => {
      const slots = slotsByProducer[producer.objectID] ?? []
      const upcoming = slots.filter((slot) => !slot.isPast).sort(compareSlots)
      const past = slots.filter((slot) => slot.isPast).sort((a, b) => compareSlots(b, a))
      return {
        uid: producer.objectID,
        name: producer.name,
        upcoming: upcoming.length,
        past: past.length,
        slots: [...upcoming, ...past],
      }
    })
    .sort(
      (a, b) =>
        b.upcoming + b.past - (a.upcoming + a.past) || b.upcoming - a.upcoming || a.name.localeCompare(b.name, "fr"),
    )

  const followProducers: DashboardProducerFollows[] = producers
    .map((producer) => ({
      uid: producer.objectID,
      name: producer.name,
      followers: Object.keys(producer.followers || {}).length,
    }))
    .sort((a, b) => b.followers - a.followers || a.name.localeCompare(b.name, "fr"))

  const body: DashboardResponse = {
    slots: {
      upcoming: slotProducers.reduce((sum, producer) => sum + producer.upcoming, 0),
      past: slotProducers.reduce((sum, producer) => sum + producer.past, 0),
      producers: slotProducers,
    },
    follows: {
      total: followProducers.reduce((sum, producer) => sum + producer.followers, 0),
      producers: followProducers,
    },
    products: products.map((product) => toDashboardProduct(product, now)).sort((a, b) => b.views - a.views),
    relaunch: getRelaunchStats(
      emailsSnapshot.docs.map((doc) => getObject<ProducerEmail>(doc)).filter((email) => email !== null),
      producers,
    ),
  }

  return res.status(200).json(body)
}

export default handler
