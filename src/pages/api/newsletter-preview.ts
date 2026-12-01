import type { NextApiRequest, NextApiResponse } from "next"
import { CONTACT_EMAIL } from "src/constants"
import { DEFAULT_SITE_URL } from "src/constants/communication"
import { DEFAULT_CAMPAIGN_ID, getCampaign } from "src/constants/newsletters"
import { badRequest, respond } from "src/helpers-api"
import { firestore, getObject } from "src/helpers-api/firebase"
import { sendEmail } from "src/helpers-api/mail"
import { buildCampaignEmail, EMAIL_PATTERN, isNewsletterAdminAuthorized } from "src/helpers-api/newsletter"
import type { User } from "src/types/model"

interface Payload {
  email: string
}

const SEND_ERROR = `L'e-mail d'essai n'a pas pu être envoyé, réessayez plus tard ou écrivez-nous à ${CONTACT_EMAIL}`
const NOTHING_TO_SHOW = "Ce destinataire n'a aucune annonce à mettre en avant : aucun e-mail ne lui serait envoyé."

const loadRecipient = async (uid: unknown) => {
  if (typeof uid !== "string" || !uid.trim()) {
    return null
  }
  return getObject<User>(await firestore.collection("users").doc(uid.trim()).get())
}

// GET : l'e-mail d'une newsletter tel qu'il sera reçu (pour une newsletter personnalisée, celui du destinataire `uid`).
// POST : envoie cet e-mail, à titre d'essai, à l'adresse indiquée.
const handler = async (req: NextApiRequest, res: NextApiResponse) => {
  if (req.method !== "GET" && req.method !== "POST") {
    return badRequest(res)
  }

  if (!(await isNewsletterAdminAuthorized(req))) {
    return res.status(403).json({
      errors: {
        email: "L'envoi d'un e-mail d'essai est réservé aux comptes administrateurs.",
      },
    })
  }

  const params = req.method === "GET" ? req.query : req.body || {}
  const campaign = getCampaign(params.campaign ?? DEFAULT_CAMPAIGN_ID)
  if (!campaign) {
    return badRequest(res)
  }

  const baseUrl = process.env.NEXT_PUBLIC_URL || DEFAULT_SITE_URL
  const recipient = campaign.personalized ? await loadRecipient(params.uid) : null
  const newsletter = await buildCampaignEmail(campaign, baseUrl, recipient)

  if (req.method === "GET") {
    if (!newsletter) {
      return res.status(404).json({ error: NOTHING_TO_SHOW })
    }
    return res.status(200).json(newsletter)
  }

  const rawEmail = typeof params.email === "string" ? params.email.trim() : ""
  if (!EMAIL_PATTERN.test(rawEmail)) {
    return respond<Payload>(res, { email: "Adresse e-mail invalide" })
  }
  if (!newsletter) {
    return respond<Payload>(res, { email: NOTHING_TO_SHOW })
  }

  try {
    await sendEmail(rawEmail, newsletter.subject, newsletter.html, newsletter.text)
  } catch (error) {
    console.error("newsletter-preview: échec de l'envoi de l'e-mail", error)
    return respond<Payload>(res, { email: SEND_ERROR })
  }

  return respond(res)
}

export default handler
