import type { NextApiRequest, NextApiResponse } from "next"
import { PRODUCER_EMAIL_TYPES, type ProducerEmailType, SAMPLE_EMAIL_PREFIX } from "src/constants/relaunch"
import { badRequest, respond } from "src/helpers-api"
import { firestore, getObject, getToken } from "src/helpers-api/firebase"
import { MailjetTemplate, sendEmail, sendTemplateEmail } from "src/helpers-api/mail"
import {
  buildRelaunchEmail,
  buildReportEmail,
  type EmailProduct,
  EXPIRED_SUBJECT,
  getExpiredVariables,
  getReportData,
} from "src/helpers-api/producer-emails"
import type { Producer, Product, User } from "src/types/model"

const SAMPLE_SIZE = 2

// Exemple d'un e-mail de relance, envoyé à l'administrateur connecté depuis le tableau de bord, avec ses propres
// annonces ou, à défaut, les premières trouvées. Non suivi : ses liens ne prolongent que les annonces de
// l'administrateur.
const handler = async (req: NextApiRequest, res: NextApiResponse<ApiResponse<{ type: string }>>) => {
  if (req.method !== "POST") {
    return badRequest(res)
  }
  const token = await (getToken(req) || Promise.resolve(null)).catch(() => null)
  if (!token) {
    return badRequest(res, 403)
  }
  const admin = getObject<User>(await firestore.collection("users").doc(token.uid).get())
  if (!admin?.isAdmin) {
    return badRequest(res, 403)
  }
  const type = req.body?.type as ProducerEmailType
  if (!PRODUCER_EMAIL_TYPES.includes(type)) {
    return badRequest(res)
  }

  const own = await firestore.collection("products").where("uid", "==", token.uid).limit(SAMPLE_SIZE).get()
  const snapshot = own.empty ? await firestore.collection("products").limit(SAMPLE_SIZE).get() : own
  const products: EmailProduct[] = snapshot.docs
    .map((doc) => getObject<Product>(doc))
    .filter((product): product is Product => product !== null)
  if (!products.length) {
    return respond(res, { type: "Aucune annonce pour construire l'exemple." })
  }

  const emailId = `${SAMPLE_EMAIL_PREFIX}${token.uid}`
  const now = Date.now()
  const producer = admin as Producer

  try {
    if (type === "expired") {
      await sendTemplateEmail(
        admin.email,
        MailjetTemplate.expired,
        getExpiredVariables(products, emailId),
        EXPIRED_SUBJECT,
      )
    } else if (type === "report") {
      // Exemple du cas « plus rien en ligne », qui montre les boutons de remise en ligne
      const report = getReportData(producer, products, null, now)
      const { subject, html, text } = buildReportEmail(
        producer,
        { ...report, online: 0, ending: [], offline: products },
        emailId,
        now,
      )
      await sendEmail(admin.email, subject, html, text)
    } else {
      const { subject, html, text } = buildRelaunchEmail(type, producer, products, emailId, now)
      await sendEmail(admin.email, subject, html, text)
    }
  } catch (error) {
    console.error("relaunch-sample: échec de l'envoi", error)
    return respond(res, { type: "L'e-mail d'exemple n'a pas pu être envoyé." })
  }

  return respond(res)
}

export default handler
