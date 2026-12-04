import type { NextApiRequest, NextApiResponse } from "next"
import { isRelaunchDays, PRODUCER_EMAILS, type RelaunchResult, SAMPLE_EMAIL_PREFIX } from "src/constants/relaunch"
import { badRequest } from "src/helpers-api"
import { firestore, getObject } from "src/helpers-api/firebase"
import { extendProduct } from "src/helpers-api/publication"
import { verifyRelaunchToken } from "src/helpers-api/relaunch"
import { getMaxAdditionalDays } from "src/helpers/date"
import type { Product } from "src/types/model"

// Remise en ligne depuis un lien d'e-mail aux producteurs (sans connexion : le lien est signé). Note le premier clic
// sur l'envoi, puis, si une durée est demandée, prolonge l'annonce et note la remise en ligne.
const handler = async (req: NextApiRequest, res: NextApiResponse<RelaunchResult | ApiResponse<never>>) => {
  if (req.method !== "POST") {
    return badRequest(res)
  }

  const body = (req.body ?? {}) as Record<string, unknown>
  const emailId = typeof body.e === "string" ? body.e : ""
  const productId = typeof body.p === "string" ? body.p : ""
  const token = typeof body.t === "string" ? body.t : ""
  const days = body.d == null || body.d === "" ? null : Number(body.d)

  if (!verifyRelaunchToken(emailId, productId, token) || (days !== null && !isRelaunchDays(days))) {
    return res.status(200).json({ status: "invalid" })
  }

  const product = getObject<Product>(await firestore.collection("products").doc(productId).get())
  if (!product) {
    return res.status(200).json({ status: "invalid" })
  }

  const now = new Date()
  const result: RelaunchResult = {
    status: "ready",
    productId,
    title: product.title,
    expires: product.expires,
    maxDays: getMaxAdditionalDays(product.expires, now.getTime()),
  }

  // Exemple envoyé à un administrateur depuis le tableau de bord : pas de suivi, et seules ses propres annonces
  // sont prolongées.
  const sampleUid = emailId.startsWith(SAMPLE_EMAIL_PREFIX) ? emailId.slice(SAMPLE_EMAIL_PREFIX.length) : null
  const emailRef = sampleUid === null ? firestore.collection(PRODUCER_EMAILS).doc(emailId) : null
  const email = emailRef ? (await emailRef.get()).data() : undefined
  if (emailRef && !email) {
    return res.status(200).json({ status: "invalid" })
  }

  if (emailRef && email && !email.clickedAt) {
    await emailRef.update({ clickedAt: now })
  }

  if (days === null) {
    return res.status(200).json(result)
  }
  if (sampleUid !== null && sampleUid !== product.uid) {
    return res.status(200).json({ ...result, status: "sample" })
  }
  // Un même lien ne prolonge qu'une fois (un rechargement de la page ne rajoute pas de jours)
  if (email?.republished?.[productId]) {
    return res.status(200).json({ ...result, status: "already" })
  }

  const expires = await extendProduct(product, days, now)
  if (expires === null) {
    return res.status(200).json({ ...result, status: "max" })
  }

  if (emailRef) {
    await emailRef.update({ [`republished.${productId}`]: { at: now.getTime(), days } })
  }

  return res.status(200).json({
    ...result,
    status: "extended",
    expires,
    maxDays: getMaxAdditionalDays(expires, now.getTime()),
  })
}

export default handler
