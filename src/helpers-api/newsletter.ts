import { createHmac, timingSafeEqual } from "crypto"
import type { NextApiRequest } from "next"
import { USER_ROLE } from "src/constants"
import { buildNewsletterEmail, DEFAULT_SITE_URL, type NewsletterEmail } from "src/constants/communication"
import {
  type NewsletterAudience,
  type NewsletterAudienceSummary,
  type NewsletterCampaign,
  type NewsletterRecipientOption,
  PRODUCER_STATS_CAMPAIGN_ID,
  PRODUCER_STATS_MIN_VIEWS,
} from "src/constants/newsletters"
import {
  buildProducerStatsEmail,
  type ProducerStatsInput,
  type ProducerStatsProduct,
  selectProducerStats,
} from "src/constants/producerStats"
import { firestore, getObject, getToken } from "src/helpers-api/firebase"
import { listSentRecipientsSince } from "src/helpers-api/mail"
import type { Product, User } from "src/types/model"

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export const getSigningSecret = () =>
  process.env.FIREBASE_PRIVATE_KEY || process.env.MAILJET_PRIVATE_KEY || "leschouxdacote-newsletter-preview"

export const createUnsubscribeToken = (uid: string) =>
  createHmac("sha256", getSigningSecret()).update(`newsletter-unsubscribe:${uid}`).digest("hex").slice(0, 32)

export const verifyUnsubscribeToken = (uid: string, token: string) => {
  if (!uid || !token) {
    return false
  }
  const expected = Buffer.from(createUnsubscribeToken(uid), "utf8")
  const provided = Buffer.from(token, "utf8")
  if (expected.length !== provided.length) {
    return false
  }
  return timingSafeEqual(expected, provided)
}

export const buildUnsubscribeUrl = (baseUrl: string, uid: string) => {
  const cleanBase = baseUrl.replace(/\/+$/, "")
  const token = createUnsubscribeToken(uid)
  return `${cleanBase}/desinscription-newsletter?uid=${encodeURIComponent(uid)}&token=${encodeURIComponent(token)}`
}

// Suivi des envois de newsletter : un document par campagne et par destinataire, dans une collection de premier
// niveau (refusée par défaut dans firestore.rules, lue et écrite uniquement par le SDK admin).
export const NEWSLETTER_DELIVERIES = "newsletterDeliveries"

export type DeliverySource = "send" | "history"

const deliveryDocId = (campaignId: string, uid: string) => `${campaignId}_${uid}`
const historyMarkerId = (campaignId: string) => `${campaignId}__history`

export const getDeliveredUids = async (campaignId: string) => {
  const snapshot = await firestore.collection(NEWSLETTER_DELIVERIES).where("campaignId", "==", campaignId).get()
  const uids = new Set<string>()
  snapshot.forEach((doc) => {
    const uid = doc.get("uid")
    if (typeof uid === "string" && uid) {
      uids.add(uid)
    }
  })
  return uids
}

export const isDelivered = async (campaignId: string, uid: string) =>
  (await firestore.collection(NEWSLETTER_DELIVERIES).doc(deliveryDocId(campaignId, uid)).get()).exists

export const markDelivered = (campaignId: string, uid: string, email: string, source: DeliverySource) =>
  firestore.collection(NEWSLETTER_DELIVERIES).doc(deliveryDocId(campaignId, uid)).set({
    campaignId,
    uid,
    email,
    sentAt: new Date(),
    source,
  })

// Écriture groupée (lots de 400, sous la limite de 500 opérations par lot de Firestore).
export const markDeliveredMany = async (
  campaignId: string,
  entries: { uid: string; email: string }[],
  source: DeliverySource,
) => {
  for (let index = 0; index < entries.length; index += 400) {
    const batch = firestore.batch()
    entries.slice(index, index + 400).forEach(({ uid, email }) => {
      batch.set(firestore.collection(NEWSLETTER_DELIVERIES).doc(deliveryDocId(campaignId, uid)), {
        campaignId,
        uid,
        email,
        sentAt: new Date(),
        source,
      })
    })
    await batch.commit()
  }
}

// Le marqueur n'a pas de champ « uid » : il n'est jamais compté comme un destinataire servi.
export const isHistoryImported = async (campaignId: string) =>
  (await firestore.collection(NEWSLETTER_DELIVERIES).doc(historyMarkerId(campaignId)).get()).exists

export const markHistoryImported = (campaignId: string, matched: number) =>
  firestore.collection(NEWSLETTER_DELIVERIES).doc(historyMarkerId(campaignId)).set({
    campaignId,
    historyImportedAt: new Date(),
    matched,
  })

const normalizeEmail = (value: unknown) => (typeof value === "string" ? value.trim().toLowerCase() : "")

const matchesAudience = (user: User, audience: NewsletterAudience) => {
  if (audience === "producers") {
    return user.role === USER_ROLE.PRODUCER
  }
  if (audience === "buyers") {
    return user.role === USER_ROLE.BUYER
  }
  return user.role === USER_ROLE.PRODUCER || user.role === USER_ROLE.BUYER
}

// Producteurs ayant au moins une annonce au-delà du seuil de vues, quel que soit l'état de l'annonce.
const getProducerStatsEligibleUids = async () => {
  const snapshot = await firestore.collection("products").where("views", ">", PRODUCER_STATS_MIN_VIEWS).get()
  const uids = new Set<string>()
  snapshot.forEach((doc) => {
    const uid = doc.get("uid")
    if (typeof uid === "string" && uid) {
      uids.add(uid)
    }
  })
  return uids
}

// Premier chargement de la newsletter « réservation » : relit l'historique du service d'envoi pour noter ceux qui
// l'ont déjà reçue lors d'un envoi précédent. Renvoie false si cet historique n'a pas pu être lu.
const importHistory = async (campaign: NewsletterCampaign, users: User[]) => {
  // Dans l'Aperçu, aucun e-mail n'est jamais parti : il n'y a pas d'historique à relire.
  if (!campaign.historyStart || process.env.MAIL_RELAY_URL) {
    return true
  }
  if (await isHistoryImported(campaign.id)) {
    return true
  }

  const fromTs = Math.floor(new Date(`${campaign.historyStart}T00:00:00Z`).getTime() / 1000)
  const { subject } = buildNewsletterEmail(DEFAULT_SITE_URL)
  const sentEmails = await listSentRecipientsSince(fromTs, subject)
  if (!sentEmails) {
    return false
  }

  const matched = users
    .map((user) => ({ uid: user.objectID, email: normalizeEmail(user.email) }))
    .filter(({ email }) => email && sentEmails.has(email))
  await markDeliveredMany(campaign.id, matched, "history")
  await markHistoryImported(campaign.id, matched.length)
  return true
}

// Destinataires d'une newsletter : dédoublonnés par e-mail, administrateurs exclus, désinscrits et déjà servis comptés.
export const getCampaignRecipients = async (
  campaign: NewsletterCampaign,
  audience: NewsletterAudience,
): Promise<NewsletterAudienceSummary> => {
  const snapshot = await firestore.collection("users").get()
  const users: User[] = []
  snapshot.forEach((doc) => {
    const user = getObject<User>(doc)
    if (user) {
      users.push(user)
    }
  })

  const historyChecked = await importHistory(campaign, users)
  const deliveredUids = await getDeliveredUids(campaign.id)
  const eligibleUids = campaign.id === PRODUCER_STATS_CAMPAIGN_ID ? await getProducerStatsEligibleUids() : null

  const seenEmails = new Set<string>()
  const recipientUids: string[] = []
  const candidates: NewsletterRecipientOption[] = []
  let unsubscribedCount = 0
  let alreadySentCount = 0

  users.forEach((user) => {
    if (user.isAdmin || !matchesAudience(user, audience)) {
      return
    }
    if (eligibleUids && !eligibleUids.has(user.objectID)) {
      return
    }
    const email = normalizeEmail(user.email)
    if (!EMAIL_PATTERN.test(email) || seenEmails.has(email)) {
      return
    }
    seenEmails.add(email)
    if (campaign.personalized) {
      const name = user.role === USER_ROLE.PRODUCER && user.name ? user.name : `${user.firstname} ${user.lastname}`
      candidates.push({ uid: user.objectID, label: `${name.trim()} (${email})` })
    }
    if (deliveredUids.has(user.objectID)) {
      alreadySentCount += 1
      return
    }
    if (user.newsletterUnsubscribed) {
      unsubscribedCount += 1
      return
    }
    recipientUids.push(user.objectID)
  })

  candidates.sort((a, b) => a.label.localeCompare(b.label, "fr"))

  return {
    campaign: campaign.id,
    audience,
    count: recipientUids.length,
    alreadySentCount,
    unsubscribedCount,
    total: alreadySentCount + recipientUids.length,
    recipientUids,
    historyChecked,
    ...(campaign.personalized ? { candidates } : {}),
  }
}

// Annonces d'un producteur, sous la forme attendue par le bilan des vues.
export const loadProducerStatsInput = async (producer: User): Promise<ProducerStatsInput> => {
  const snapshot = await firestore.collection("products").where("uid", "==", producer.objectID).get()
  const products: ProducerStatsProduct[] = []
  snapshot.forEach((doc) => {
    const product = getObject<Product>(doc)
    if (product) {
      products.push({
        objectID: product.objectID,
        title: product.title,
        city: product.city ?? "",
        photo: product.photo,
        views: typeof product.views === "number" ? product.views : null,
        expires: typeof product.expires === "number" ? product.expires : null,
        hasSlots: Array.isArray(product.slots) && product.slots.length > 0,
      })
    }
  })
  return {
    producerName: producer.role === USER_ROLE.PRODUCER ? producer.name : "",
    firstname: producer.firstname,
    products,
  }
}

// E-mail d'une newsletter. Pour une newsletter personnalisée, il faut le destinataire : null s'il n'y a rien à lui dire.
export const buildCampaignEmail = async (
  campaign: NewsletterCampaign,
  baseUrl: string,
  recipient: User | null,
  unsubscribeUrl?: string,
): Promise<NewsletterEmail | null> => {
  if (campaign.id === PRODUCER_STATS_CAMPAIGN_ID) {
    if (!recipient || recipient.role !== USER_ROLE.PRODUCER) {
      return null
    }
    const input = await loadProducerStatsInput(recipient)
    const stats = selectProducerStats(input.products, Date.now())
    if (stats.highlights.length === 0) {
      return null
    }
    return buildProducerStatsEmail(baseUrl, input, Date.now(), unsubscribeUrl)
  }
  return buildNewsletterEmail(baseUrl, unsubscribeUrl)
}

export const isNewsletterAdminAuthorized = async (req: NextApiRequest) => {
  // Dans l'Aperçu Kedalia, les e-mails sont capturés localement et ne partent jamais vers Mailjet
  if (process.env.MAIL_RELAY_URL) {
    return true
  }

  const token = await getToken(req)
  if (!token) {
    return false
  }

  const userDoc = await firestore.collection("users").doc(token.uid).get()
  const currentUser = getObject(userDoc) as User | null
  return Boolean(currentUser?.isAdmin)
}
