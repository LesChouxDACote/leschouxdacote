import type { NextApiRequest, NextApiResponse } from "next"
import { DEFAULT_SITE_URL } from "src/constants/communication"
import {
  DEFAULT_CAMPAIGN_ID,
  getCampaign,
  type NewsletterAudience,
  type NewsletterSendResult,
} from "src/constants/newsletters"
import { badRequest } from "src/helpers-api"
import { firestore, getObject } from "src/helpers-api/firebase"
import { describeMailError, sendEmail } from "src/helpers-api/mail"
import {
  buildCampaignEmail,
  buildUnsubscribeUrl,
  EMAIL_PATTERN,
  getCampaignRecipients,
  isDelivered,
  isNewsletterAdminAuthorized,
  markDelivered,
} from "src/helpers-api/newsletter"
import type { User } from "src/types/model"

export type { NewsletterAudience, NewsletterAudienceSummary, NewsletterSendResult } from "src/constants/newsletters"

// Un destinataire par appel : chaque appel reste bref, et un échec ne concerne qu'une personne.
const MAX_BATCH_SIZE = 1

export const config = { maxDuration: 60 }

const parseAudience = (value: unknown): NewsletterAudience | null => {
  if (value === "all" || value === "producers" || value === "buyers") {
    return value
  }
  return null
}

const handler = async (req: NextApiRequest, res: NextApiResponse) => {
  if (!(await isNewsletterAdminAuthorized(req))) {
    return res.status(403).json({
      errors: {
        audience: "L'envoi de la newsletter aux utilisateurs est réservé aux comptes administrateurs.",
      },
    })
  }

  const campaign = getCampaign(req.query.campaign ?? req.body?.campaign ?? DEFAULT_CAMPAIGN_ID)
  if (!campaign) {
    return badRequest(res)
  }

  if (req.method === "GET") {
    const audience = parseAudience(req.query.audience ?? campaign.audiences[0])
    if (!audience || !campaign.audiences.includes(audience)) {
      return badRequest(res)
    }

    try {
      return res.status(200).json(await getCampaignRecipients(campaign, audience))
    } catch (error) {
      console.error("newsletter-send: échec du chargement des destinataires", error)
      return res.status(500).json({ ok: false })
    }
  }

  if (req.method === "POST") {
    const rawUids = Array.isArray(req.body?.uids) ? req.body.uids : []
    const uids = rawUids
      .filter((item: unknown): item is string => typeof item === "string" && item.trim().length > 0)
      .slice(0, MAX_BATCH_SIZE)

    if (uids.length === 0) {
      return badRequest(res)
    }

    const baseUrl = process.env.NEXT_PUBLIC_URL || DEFAULT_SITE_URL
    const result: NewsletterSendResult = { ok: true, sent: 0, skipped: 0, failed: 0 }

    for (const uid of uids) {
      try {
        const doc = await firestore.collection("users").doc(uid).get()
        const user = getObject<User>(doc)
        const email = typeof user?.email === "string" ? user.email.trim() : ""

        if (
          !user ||
          user.isAdmin ||
          user.newsletterUnsubscribed ||
          !EMAIL_PATTERN.test(email) ||
          (await isDelivered(campaign.id, uid))
        ) {
          result.skipped += 1
          continue
        }

        const unsubscribeUrl = buildUnsubscribeUrl(baseUrl, user.objectID)
        const newsletter = await buildCampaignEmail(campaign, baseUrl, user, unsubscribeUrl)
        if (!newsletter) {
          // Newsletter personnalisée sans rien à dire à cette personne (ex. plus d'annonce au-delà du seuil)
          result.skipped += 1
          continue
        }
        const outcome = await sendEmail(email, newsletter.subject, newsletter.html, newsletter.text)
        if (outcome.status !== "success") {
          result.failed += 1
          result.error = describeMailError({ ErrorMessage: (outcome as { errorMessage?: string }).errorMessage })
          continue
        }

        result.sent += 1
        try {
          await markDelivered(campaign.id, uid, email.toLowerCase(), "send")
        } catch (error) {
          // L'e-mail est parti : on le compte envoyé, même si la note n'a pas pu être enregistrée.
          console.error(`newsletter-send: envoi non noté pour ${uid}`, error)
        }
      } catch (error) {
        console.error(`newsletter-send: échec d'envoi pour ${uid}`, error)
        result.failed += 1
        result.error = describeMailError(error)
      }
    }

    return res.status(200).json(result)
  }

  return badRequest(res)
}

export default handler
