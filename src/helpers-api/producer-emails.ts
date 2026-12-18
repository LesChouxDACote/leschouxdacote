import { addDays, startOfHour, startOfMonth, subDays } from "date-fns"
import { COLORS, CONTACT_EMAIL, USER_ROLE } from "src/constants"
import {
  PRODUCER_EMAILS,
  type ProducerEmailType,
  RELAUNCH_DAYS_AFTER,
  RELAUNCH_DURATIONS,
  REMINDER_DAYS_BEFORE,
  REPORT_ENDING_DAYS,
  REPORT_OFFLINE_MAX,
} from "src/constants/relaunch"
import { firestore, getObject } from "src/helpers-api/firebase"
import { sendEmail } from "src/helpers-api/mail"
import { getRelaunchUrl } from "src/helpers-api/relaunch"
import { escapeHtml } from "src/helpers-api/reservation"
import { formatDate, getMaxAdditionalDays, isProductActive } from "src/helpers/date"
import { formatPrice } from "src/helpers/text"
import { getSiteUrl } from "src/helpers/url"
import type { ProductEncoded } from "src/models/Product"
import type { Producer, ProducerEmail, Product } from "src/types/model"

// E-mails de relance des producteurs, envoyés chaque matin par src/scripts/expired.ts : rappel 3 jours avant la fin
// d'une annonce, e-mail de fin, relances 1 semaine et 1 mois après la fin, et bilan le 1er du mois.

export type EmailProduct = Pick<
  Product,
  "objectID" | "title" | "city" | "photo" | "expires" | "views" | "uid" | "price"
>

export interface ReportData {
  views: number // vues depuis le bilan précédent (ou depuis la publication pour le premier)
  firstReport: boolean
  followers: number
  online: number // annonces en ligne
  ending: EmailProduct[] // annonces en ligne qui se terminent bientôt
  offline: EmailProduct[] // dernières annonces terminées, quand aucune n'est en ligne
}

interface BuiltEmail {
  subject: string
  html: string
  text: string
}

const formatEnd = (expires: number | null) => (expires ? formatDate(expires, "EEEE d MMMM") : "")
const plural = (count: number, word: string) => `${count} ${word}${count > 1 ? "s" : ""}`

const buttonStyle = `display:inline-block;background-color:${COLORS.green};color:#ffffff;text-decoration:none;font-weight:bold;padding:9px 14px;border-radius:4px;font-size:14px;margin:0 6px 6px 0;`

const getEditUrl = (product: EmailProduct) => `${getSiteUrl()}/compte/producteur/annonce/${product.objectID}`

// Boutons de durée possibles pour cette annonce (le maximum de publication peut en écarter)
const getChoices = (product: EmailProduct, now: number) =>
  RELAUNCH_DURATIONS.filter(({ days }) => days <= getMaxAdditionalDays(product.expires, now))

const productCard = (product: EmailProduct, emailId: string, now: number, status: string) => {
  const choices = getChoices(product, now)
  const buttons = choices
    .map(
      ({ days, label }) =>
        `<a href="${escapeHtml(getRelaunchUrl(emailId, product.objectID, days))}" style="${buttonStyle}">${label}</a>`,
    )
    .join("")
  return `
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid ${COLORS.border};border-radius:6px;margin:0 0 14px;">
                  <tr>
                    <td width="96" style="padding:12px;vertical-align:top;">
                      <img src="${escapeHtml(product.photo)}" alt="" width="84" height="84" style="display:block;width:84px;height:84px;object-fit:cover;border-radius:4px;border:0;" />
                    </td>
                    <td style="padding:12px 12px 12px 0;vertical-align:top;">
                      <p style="margin:0 0 4px;font-weight:bold;font-size:16px;">${escapeHtml(product.title)}</p>
                      <p style="margin:0 0 10px;font-size:13px;color:${COLORS.muted};">${escapeHtml(status)}</p>
                      ${buttons ? `<p style="margin:0 0 4px;font-size:13px;">Publier pour :</p><div>${buttons}</div>` : ""}
                      <p style="margin:4px 0 0;font-size:13px;"><a href="${escapeHtml(getEditUrl(product))}" style="color:${COLORS.green};">Modifier l'annonce avant</a></p>
                    </td>
                  </tr>
                </table>`
}

const productText = (product: EmailProduct, emailId: string, now: number, status: string) => [
  `- ${product.title} (${status})`,
  ...getChoices(product, now).map(
    ({ days, label }) => `  Publier pour ${label} : ${getRelaunchUrl(emailId, product.objectID, days)}`,
  ),
  `  Modifier l'annonce avant : ${getEditUrl(product)}`,
]

const layout = (title: string, body: string, footer: string) => `<!DOCTYPE html>
<html lang="fr">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(title)}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#f4f8f4;font-family:Arial,Helvetica,sans-serif;color:${COLORS.text};line-height:1.6;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f4f8f4;padding:24px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background-color:#ffffff;border:1px solid ${COLORS.border};border-radius:6px;overflow:hidden;">
            <tr>
              <td style="background-color:${COLORS.green};padding:24px 28px;color:#ffffff;">
                <p style="margin:0;font-size:13px;letter-spacing:0.4px;text-transform:uppercase;opacity:0.9;">Les Choux d'à Côté</p>
                <h1 style="margin:8px 0 0;font-size:22px;line-height:1.3;font-weight:bold;color:#ffffff;">${escapeHtml(title)}</h1>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                ${body}
                <p style="margin:20px 0 0;">À très bientôt sur Les Choux d'à Côté,<br /><strong>Anthony Nguyen</strong></p>
              </td>
            </tr>
            <tr>
              <td style="background-color:#f7f7f7;padding:16px 28px;font-size:12px;color:${COLORS.muted};border-top:1px solid ${COLORS.border};">
                <p style="margin:0 0 8px;">
                  Une question ? Écrivez-nous à
                  <a href="mailto:${CONTACT_EMAIL}" style="color:${COLORS.muted};">${CONTACT_EMAIL}</a>.
                </p>
                <p style="margin:0;">${footer}</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`

const getGreeting = (producer: Pick<Producer, "firstname">) =>
  producer.firstname ? `Bonjour ${producer.firstname},` : "Bonjour,"

const alertsUrl = () => `${getSiteUrl()}/compte/alertes`

const alertsFooter = () =>
  `Vous ne souhaitez plus recevoir ces alertes ? <a href="${alertsUrl()}" style="color:${COLORS.muted};text-decoration:underline;">Modifiez vos alertes</a>.`

const subjectFor = (products: EmailProduct[], one: (title: string) => string, many: (count: number) => string) =>
  products.length === 1 ? one(products[0].title) : many(products.length)

// Rappel avant la fin, ou relance après la fin
export const buildRelaunchEmail = (
  type: Exclude<ProducerEmailType, "expired" | "report">,
  producer: Pick<Producer, "firstname">,
  products: EmailProduct[],
  emailId: string,
  now: number,
): BuiltEmail => {
  const count = products.length
  let subject: string
  let title: string
  let intro: string
  let status: (product: EmailProduct) => string

  if (type === "reminder") {
    subject = subjectFor(
      products,
      (name) => `Votre annonce « ${name} » se termine dans ${REMINDER_DAYS_BEFORE} jours`,
      (n) => `${n} de vos annonces se terminent dans ${REMINDER_DAYS_BEFORE} jours`,
    )
    title = count > 1 ? "Vos annonces se terminent bientôt" : "Votre annonce se termine bientôt"
    intro =
      count > 1
        ? `Ces annonces ne seront plus visibles dans ${REMINDER_DAYS_BEFORE} jours. Les produits sont toujours disponibles ? Prolongez-les en un clic, sans vous connecter :`
        : `Cette annonce ne sera plus visible dans ${REMINDER_DAYS_BEFORE} jours. Le produit est toujours disponible ? Prolongez-la en un clic, sans vous connecter :`
    status = (product) => `Se termine le ${formatEnd(product.expires)}`
  } else {
    const since = type === "relaunch7" ? "une semaine" : "un mois"
    subject = subjectFor(
      products,
      (name) => `Votre annonce « ${name} » n'est plus en ligne depuis ${since}`,
      (n) => `${n} de vos annonces ne sont plus en ligne depuis ${since}`,
    )
    title = "Vos clients vous cherchent peut-être"
    intro =
      type === "relaunch7"
        ? `${count > 1 ? "Ces annonces ne sont" : "Cette annonce n'est"} plus en ligne depuis une semaine. Vos produits sont de nouveau disponibles ? Remettez-${count > 1 ? "les" : "la"} en ligne en un clic, sans vous connecter :`
        : `${count > 1 ? "Ces annonces ne sont" : "Cette annonce n'est"} plus en ligne depuis un mois. La saison revient ? Remettez-${count > 1 ? "les" : "la"} en ligne en un clic, sans vous connecter :`
    status = (product) => `Plus en ligne depuis le ${formatEnd(product.expires)}`
  }

  const greeting = getGreeting(producer)
  const html = layout(
    title,
    `<p style="margin:0 0 16px;">${escapeHtml(greeting)}</p>
                <p style="margin:0 0 20px;">${escapeHtml(intro)}</p>
                ${products.map((product) => productCard(product, emailId, now, status(product))).join("")}`,
    alertsFooter(),
  )
  const text = [
    greeting,
    "",
    intro,
    "",
    ...products.flatMap((product) => productText(product, emailId, now, status(product))),
    "",
    "À très bientôt sur Les Choux d'à Côté,",
    "Anthony Nguyen",
    `Contact : ${CONTACT_EMAIL}`,
    "",
    `Modifier vos alertes : ${alertsUrl()}`,
  ].join("\n")

  return { subject, html, text }
}

export const buildReportEmail = (
  producer: Pick<Producer, "firstname">,
  report: ReportData,
  emailId: string,
  now: number,
): BuiltEmail => {
  const greeting = getGreeting(producer)
  const sinceLabel = report.firstReport ? "depuis leur publication" : "depuis votre dernier bilan"
  const viewsLine = `${plural(report.views, "vue")} de vos annonces ${sinceLabel}`
  const followersLine = `${plural(report.followers, "abonné")} à vos annonces`
  const subject = `Votre bilan du mois : ${plural(report.views, "vue")} sur Les Choux d'à Côté`
  const newUrl = `${getSiteUrl()}/compte/producteur/annonce`
  const accountUrl = `${getSiteUrl()}/compte/producteur/annonces`

  let sectionHtml: string
  let sectionText: string[]
  if (report.online === 0) {
    const waiting =
      report.followers > 0
        ? `Vos ${plural(report.followers, "abonné")} attendent vos prochains produits !`
        : "Les acheteurs autour de chez vous attendent vos prochains produits !"
    const offlineIntro = report.offline.length
      ? "Aucune de vos annonces n'est en ligne en ce moment. Remettez en ligne les dernières en un clic, sans vous connecter :"
      : "Aucune de vos annonces n'est en ligne en ce moment."
    sectionHtml = `<h2 style="margin:0 0 10px;font-size:18px;color:${COLORS.green};">${escapeHtml(waiting)}</h2>
                <p style="margin:0 0 16px;">${escapeHtml(offlineIntro)}</p>
                ${report.offline.map((product) => productCard(product, emailId, now, `Plus en ligne depuis le ${formatEnd(product.expires)}`)).join("")}
                <p style="margin:0;"><a href="${newUrl}" style="color:${COLORS.green};font-weight:bold;">Publier une nouvelle annonce</a></p>`
    sectionText = [
      waiting,
      offlineIntro,
      "",
      ...report.offline.flatMap((product) =>
        productText(product, emailId, now, `plus en ligne depuis le ${formatEnd(product.expires)}`),
      ),
      "",
      `Publier une nouvelle annonce : ${newUrl}`,
    ]
  } else if (report.ending.length) {
    const endingIntro = "Ces annonces se terminent dans le mois. Prolongez-les en un clic, sans vous connecter :"
    sectionHtml = `<h2 style="margin:0 0 10px;font-size:18px;color:${COLORS.green};">Bientôt la fin</h2>
                <p style="margin:0 0 16px;">${endingIntro}</p>
                ${report.ending.map((product) => productCard(product, emailId, now, `Se termine le ${formatEnd(product.expires)}`)).join("")}`
    sectionText = [
      "Bientôt la fin",
      endingIntro,
      "",
      ...report.ending.flatMap((product) =>
        productText(product, emailId, now, `se termine le ${formatEnd(product.expires)}`),
      ),
    ]
  } else {
    const allGood = `Vos ${plural(report.online, "annonce")} en ligne le restent encore au moins un mois : rien à faire.`
    sectionHtml = `<p style="margin:0 0 16px;">${escapeHtml(allGood)}</p>
                <p style="margin:0;"><a href="${accountUrl}" style="color:${COLORS.green};font-weight:bold;">Voir mes annonces</a></p>`
    sectionText = [allGood, `Voir mes annonces : ${accountUrl}`]
  }

  const statBox = (value: string, label: string) =>
    `<td width="50%" style="padding:6px;"><div style="background-color:#f4f8f4;border-radius:6px;padding:14px;text-align:center;"><strong style="display:block;font-size:26px;color:${COLORS.green};">${value}</strong>${escapeHtml(label)}</div></td>`

  const html = layout(
    "Votre bilan du mois",
    `<p style="margin:0 0 16px;">${escapeHtml(greeting)}</p>
                <p style="margin:0 0 16px;">Voici où en sont vos annonces sur Les Choux d'à Côté.</p>
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 22px;">
                  <tr>
                    ${statBox(String(report.views), `${report.views > 1 ? "vues" : "vue"} ${sinceLabel}`)}
                    ${statBox(String(report.followers), report.followers > 1 ? "abonnés" : "abonné")}
                  </tr>
                </table>
                ${sectionHtml}`,
    `Vous ne souhaitez plus recevoir ce bilan ? <a href="${alertsUrl()}" style="color:${COLORS.muted};text-decoration:underline;">Modifiez vos alertes</a>.`,
  )
  const text = [
    greeting,
    "",
    "Voici où en sont vos annonces sur Les Choux d'à Côté :",
    `- ${viewsLine}`,
    `- ${followersLine}`,
    "",
    ...sectionText,
    "",
    "À très bientôt sur Les Choux d'à Côté,",
    "Anthony Nguyen",
    `Contact : ${CONTACT_EMAIL}`,
    "",
    `Ne plus recevoir ce bilan : ${alertsUrl()}`,
  ].join("\n")

  return { subject, html, text }
}

export const EXPIRED_SUBJECT = "Certaines de vos annonces ne sont plus en ligne"

const getProductPrice = (product: EmailProduct) => formatPrice({ price: product.price } as ProductEncoded)

// Carte d'une annonce de l'e-mail de fin : photo, titre, prix et un lien vers sa remise en ligne
const expiredCard = (product: EmailProduct, emailId: string) => {
  const price = getProductPrice(product)
  return `
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid ${COLORS.border};border-radius:6px;margin:0 0 14px;">
                  <tr>
                    <td width="96" style="padding:12px;vertical-align:top;">
                      <img src="${escapeHtml(product.photo)}" alt="" width="84" height="84" style="display:block;width:84px;height:84px;object-fit:cover;border-radius:4px;border:0;" />
                    </td>
                    <td style="padding:12px 12px 12px 0;vertical-align:top;">
                      <p style="margin:0 0 4px;font-weight:bold;font-size:16px;">${escapeHtml(product.title)}</p>
                      ${price ? `<p style="margin:0 0 10px;font-size:13px;color:${COLORS.muted};">${escapeHtml(price)}</p>` : ""}
                      <div><a href="${escapeHtml(getRelaunchUrl(emailId, product.objectID))}" style="${buttonStyle}">Remettre en ligne</a></div>
                    </td>
                  </tr>
                </table>`
}

// E-mail de fin : le lien de chaque annonce mène à sa remise en ligne
export const buildExpiredEmail = (
  producer: Pick<Producer, "firstname">,
  products: EmailProduct[],
  emailId: string,
): BuiltEmail => {
  const many = products.length > 1
  const title = many ? "Vos annonces sont terminées" : "Votre annonce est terminée"
  const intro = many
    ? "Ces annonces ne sont plus visibles depuis aujourd'hui. Les produits sont toujours disponibles ? Remettez-les en ligne en un clic :"
    : "Cette annonce n'est plus visible depuis aujourd'hui. Le produit est toujours disponible ? Remettez-la en ligne en un clic :"
  const greeting = getGreeting(producer)

  const html = layout(
    title,
    `<p style="margin:0 0 16px;">${escapeHtml(greeting)}</p>
                <p style="margin:0 0 20px;">${escapeHtml(intro)}</p>
                ${products.map((product) => expiredCard(product, emailId)).join("")}`,
    alertsFooter(),
  )
  const text = [
    greeting,
    "",
    intro,
    "",
    ...products.flatMap((product) => {
      const price = getProductPrice(product)
      return [
        `- ${product.title}${price ? ` (${price})` : ""}`,
        `  Remettre en ligne : ${getRelaunchUrl(emailId, product.objectID)}`,
      ]
    }),
    "",
    "À très bientôt sur Les Choux d'à Côté,",
    "Anthony Nguyen",
    `Contact : ${CONTACT_EMAIL}`,
    "",
    `Modifier vos alertes : ${alertsUrl()}`,
  ].join("\n")

  return { subject: EXPIRED_SUBJECT, html, text }
}

// Contenu du bilan d'un producteur. `previousViews` : vues par annonce au bilan précédent (null pour le premier).
export const getReportData = (
  producer: Pick<Producer, "followers">,
  products: EmailProduct[],
  previousViews: Record<string, number> | null,
  now: number,
): ReportData => {
  const online = products.filter((product) => isProductActive(product.expires, now))
  const endingLimit = addDays(now, REPORT_ENDING_DAYS).getTime()
  const views = products.reduce(
    (sum, product) => sum + Math.max(0, (product.views ?? 0) - (previousViews?.[product.objectID] ?? 0)),
    0,
  )
  return {
    views,
    firstReport: previousViews === null,
    followers: Object.keys(producer.followers ?? {}).length,
    online: online.length,
    ending: online
      .filter((product) => (product.expires as number) <= endingLimit)
      .sort((a, b) => (a.expires as number) - (b.expires as number)),
    offline: online.length
      ? []
      : products
          .filter((product) => product.expires != null)
          .sort((a, b) => (b.expires as number) - (a.expires as number))
          .slice(0, REPORT_OFFLINE_MAX),
  }
}

// Envoi suivi : le document est créé avant l'envoi (son identifiant signe les liens), supprimé si l'envoi échoue.
const sendTracked = async (
  type: ProducerEmailType,
  producer: Producer,
  products: EmailProduct[],
  build: (emailId: string) => Promise<unknown>,
  views?: Record<string, number>,
) => {
  const ref = firestore.collection(PRODUCER_EMAILS).doc()
  await ref.set({
    type,
    uid: producer.objectID,
    products: products.map(({ objectID }) => objectID),
    sent: new Date(),
    clickedAt: null,
    republished: {},
    ...(views ? { views } : {}),
  })
  try {
    return await build(ref.id)
  } catch (error) {
    await ref.delete()
    throw error
  }
}

export const sendRelaunchEmail = (
  type: Exclude<ProducerEmailType, "expired" | "report">,
  producer: Producer,
  products: EmailProduct[],
  now: number,
) =>
  sendTracked(type, producer, products, (emailId) => {
    const { subject, html, text } = buildRelaunchEmail(type, producer, products, emailId, now)
    return sendEmail(producer.email, subject, html, text)
  })

const sendExpiredEmail = (producer: Producer, products: EmailProduct[]) =>
  sendTracked("expired", producer, products, (emailId) => {
    const { subject, html, text } = buildExpiredEmail(producer, products, emailId)
    return sendEmail(producer.email, subject, html, text)
  })

const sendReportEmail = (producer: Producer, report: ReportData, products: EmailProduct[], now: number) =>
  sendTracked(
    "report",
    producer,
    [...report.ending, ...report.offline],
    (emailId) => {
      const { subject, html, text } = buildReportEmail(producer, report, emailId, now)
      return sendEmail(producer.email, subject, html, text)
    },
    Object.fromEntries(products.map((product) => [product.objectID, product.views ?? 0])),
  )

const getProductsExpiringBetween = async (start: Date, end: Date) => {
  const snapshot = await firestore.collection("products").where("expires", "<=", end).where("expires", ">", start).get()
  return snapshot.docs.map((doc) => getObject<Product>(doc)).filter((product): product is Product => product !== null)
}

const groupByProducer = (products: EmailProduct[]) => {
  const groups: Record<string, EmailProduct[]> = {}
  for (const product of products) {
    groups[product.uid] = [...(groups[product.uid] ?? []), product]
  }
  return groups
}

// Bilan du 1er du mois : producteurs ayant au moins une annonce, bilan activé, pas encore de bilan ce mois-ci
const sendReports = async (producers: Record<string, Producer>, now: Date) => {
  const [productsSnapshot, reportsSnapshot] = await Promise.all([
    firestore.collection("products").get(),
    firestore.collection(PRODUCER_EMAILS).where("type", "==", "report").get(),
  ])
  const products = productsSnapshot.docs
    .map((doc) => getObject<Product>(doc))
    .filter((product): product is Product => product !== null)
  const monthStart = startOfMonth(now).getTime()

  // Dernier bilan de chaque producteur
  const lastReports: Record<string, ProducerEmail> = {}
  for (const doc of reportsSnapshot.docs) {
    const report = getObject<ProducerEmail>(doc)
    if (report && (!lastReports[report.uid] || lastReports[report.uid].sent < report.sent)) {
      lastReports[report.uid] = report
    }
  }

  const tasks: Promise<unknown>[] = []
  for (const [uid, producerProducts] of Object.entries(groupByProducer(products))) {
    const producer = producers[uid]
    const last = lastReports[uid]
    if (!producer || producer.alertsReport === false || (last && last.sent >= monthStart)) {
      continue
    }
    const report = getReportData(producer, producerProducts, last?.views ?? null, now.getTime())
    tasks.push(sendReportEmail(producer, report, producerProducts, now.getTime()))
  }
  return Promise.allSettled(tasks)
}

export const sendDailyProducerEmails = async (now = new Date()) => {
  const producersSnapshot = await firestore.collection("users").where("role", "==", USER_ROLE.PRODUCER).get()
  const producers: Record<string, Producer> = {}
  producersSnapshot.forEach((doc) => {
    const producer = getObject<Producer>(doc)
    if (producer) {
      producers[doc.id] = producer
    }
  })

  // Fenêtres de 24 h sur la fin des annonces, alignées sur l'heure du lancement quotidien
  const end = startOfHour(now)
  const start = subDays(end, 1)
  const time = now.getTime()

  const [reminder, expired, relaunch7, relaunch30] = await Promise.all([
    getProductsExpiringBetween(addDays(start, REMINDER_DAYS_BEFORE), addDays(end, REMINDER_DAYS_BEFORE)),
    getProductsExpiringBetween(start, end),
    getProductsExpiringBetween(
      subDays(start, RELAUNCH_DAYS_AFTER.relaunch7),
      subDays(end, RELAUNCH_DAYS_AFTER.relaunch7),
    ),
    getProductsExpiringBetween(
      subDays(start, RELAUNCH_DAYS_AFTER.relaunch30),
      subDays(end, RELAUNCH_DAYS_AFTER.relaunch30),
    ),
  ])

  const tasks: Promise<unknown>[] = []
  const forEachProducer = (products: Product[], send: (producer: Producer, list: Product[]) => Promise<unknown>) => {
    for (const [uid, list] of Object.entries(groupByProducer(products))) {
      const producer = producers[uid]
      if (producer && producer.alertsExpired !== false) {
        tasks.push(send(producer, list as Product[]))
      }
    }
  }
  forEachProducer(reminder, (producer, list) => sendRelaunchEmail("reminder", producer, list, time))
  forEachProducer(expired, (producer, list) => sendExpiredEmail(producer, list))
  forEachProducer(relaunch7, (producer, list) => sendRelaunchEmail("relaunch7", producer, list, time))
  forEachProducer(relaunch30, (producer, list) => sendRelaunchEmail("relaunch30", producer, list, time))

  const results = await Promise.allSettled(tasks)
  const reports = now.getDate() === 1 ? await sendReports(producers, now) : []
  return [...results, ...reports]
}
