import type { NextApiRequest, NextApiResponse } from "next"
import { badRequest, respond } from "src/helpers-api"
import { firestore, getObject } from "src/helpers-api/firebase"
import {
  getProducer,
  getProduct,
  isValidCancelToken,
  sendBuyerEmail,
  sendProducerEmail,
} from "src/helpers-api/reservation"
import { getSlotEnd } from "src/helpers/date"
import type { GuestBookingSummary } from "src/models/Booking"
import type { Booking } from "src/types/model"

// Annulation d'une réservation sans compte, avec le lien de son e-mail récapitulatif
// (/reservation/annuler?id=…&token=…). GET : résumé de la réservation, sans donnée personnelle.
// POST : annulation. Lien invalide ou réservation déjà annulée : 404 ; créneau passé : 400.

const readParam = (value: unknown) => (typeof value === "string" ? value.trim() : "")

const findGuestBooking = async (id: string, token: string) => {
  if (!id || !token || id.includes("/")) {
    return null
  }
  const ref = firestore.collection("bookings").doc(id)
  const doc = await ref.get()
  const booking = doc.exists ? (getObject(doc) as Booking) : null
  if (!booking || !isValidCancelToken(booking, token)) {
    return null
  }
  return { ref, booking }
}

const isPast = (booking: Booking) => getSlotEnd(new Date(booking.slotDate), booking.heureFin) < Date.now()

const handler = async (req: NextApiRequest, res: NextApiResponse<GuestBookingSummary | ApiResponse<never>>) => {
  if (req.method === "GET") {
    const found = await findGuestBooking(readParam(req.query.id), readParam(req.query.token))
    if (!found) {
      return badRequest(res, 404)
    }
    const { booking } = found
    const product = await getProduct(booking.productId)
    const summary: GuestBookingSummary = {
      productId: booking.productId,
      title: product?.title ?? null,
      producer: product?.producer ?? null,
      unit: product?.unit ?? null,
      slotDate: booking.slotDate,
      heureDebut: booking.heureDebut,
      heureFin: booking.heureFin,
      quantity: booking.quantity,
      isPast: isPast(booking),
    }
    return res.status(200).json(summary)
  }

  if (req.method === "POST") {
    const found = await findGuestBooking(readParam(req.body?.id), readParam(req.body?.token))
    if (!found) {
      return badRequest(res, 404)
    }
    const { ref, booking } = found
    if (isPast(booking)) {
      return badRequest(res, 400)
    }

    await ref.delete()

    // E-mails au producteur et à l'acheteur, après la suppression : un échec d'envoi ne doit pas
    // faire échouer l'annulation. Annonce introuvable (supprimée) : pas d'e-mail.
    const product = await getProduct(booking.productId)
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
