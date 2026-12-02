import { COLORS, CONTACT_EMAIL } from "src/constants"
import type { NewsletterEmail } from "src/constants/communication"
import { PRODUCER_STATS_MIN_VIEWS } from "src/constants/newsletters"
import { getProductPath } from "src/helpers/url"

// Newsletter « Vos annonces en chiffres » : un e-mail propre à chaque producteur, construit à partir de ses annonces.

export interface ProducerStatsProduct {
  objectID: string
  title: string
  city: string
  photo: string
  views: number | null
  expires: number | null // null = désactivée
  hasSlots: boolean
}

export interface ProducerStatsHighlight {
  objectID: string
  title: string
  city: string
  photo: string
  views: number
  online: boolean
}

export interface ProducerStats {
  totalViews: number
  highlights: ProducerStatsHighlight[]
  othersCount: number
  othersViews: number
  usesSlots: boolean
}

export interface ProducerStatsInput {
  producerName: string
  firstname?: string
  products: ProducerStatsProduct[]
}

export const isOnline = (product: Pick<ProducerStatsProduct, "expires">, now: number) =>
  typeof product.expires === "number" && product.expires > now

// Règles du bilan : mise en avant au-delà du seuil (par vues décroissantes), le reste résumé en une ligne.
export const selectProducerStats = (products: ProducerStatsProduct[], now: number): ProducerStats => {
  const highlights: ProducerStatsHighlight[] = []
  let totalViews = 0
  let othersCount = 0
  let othersViews = 0

  products.forEach((product) => {
    const views = product.views || 0
    totalViews += views
    if (views > PRODUCER_STATS_MIN_VIEWS) {
      highlights.push({
        objectID: product.objectID,
        title: product.title,
        city: product.city,
        photo: product.photo,
        views,
        online: isOnline(product, now),
      })
    } else {
      othersCount += 1
      othersViews += views
    }
  })

  highlights.sort((a, b) => b.views - a.views)

  return {
    totalViews,
    highlights,
    othersCount,
    othersViews,
    usesSlots: products.some((product) => product.hasSlots),
  }
}

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")

const formatNumber = (value: number) => value.toLocaleString("fr-FR").replace(/ | /g, " ")

const viewsLabel = (views: number) => `${formatNumber(views)} vue${views > 1 ? "s" : ""}`

export const buildProducerStatsSubject = (totalViews: number) =>
  `Vos annonces ont été vues ${formatNumber(totalViews)} fois sur Les Choux d'à Côté`

export const buildProducerStatsEmail = (
  baseUrl: string,
  input: ProducerStatsInput,
  now: number,
  unsubscribeUrl?: string,
): NewsletterEmail => {
  const siteUrl = baseUrl.replace(/\/+$/, "")
  const stats = selectProducerStats(input.products, now)
  const helpSlotsUrl = `${siteUrl}/aide/creneaux`
  const helpBookingsUrl = `${siteUrl}/aide/reservations-clients`
  const accountUrl = `${siteUrl}/compte/producteur/annonces`
  const unsubscribeLink = unsubscribeUrl || `${siteUrl}/desinscription-newsletter`
  const productUrl = (item: ProducerStatsHighlight) => `${siteUrl}${getProductPath(item)}`
  const republishUrl = (id: string) => `${siteUrl}/compte/producteur/annonce/${id}`

  const greeting = input.firstname ? `Bonjour ${input.firstname},` : "Bonjour,"
  const name = input.producerName || "votre exploitation"
  const subject = buildProducerStatsSubject(stats.totalViews)
  const preheader = `Merci et bravo : voici le bilan des vues de vos annonces, annonce par annonce.`
  const hasOffline = stats.highlights.some((item) => !item.online)
  const othersLine =
    stats.othersCount > 0
      ? `Et ${stats.othersCount} autre${stats.othersCount > 1 ? "s" : ""} annonce${stats.othersCount > 1 ? "s" : ""}, ${viewsLabel(stats.othersViews)} au total.`
      : ""

  const highlightRows = stats.highlights
    .map(
      (item) => `
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid ${COLORS.border};border-radius:6px;margin:0 0 14px;">
                  <tr>
                    <td width="96" style="padding:12px;vertical-align:top;">
                      <a href="${productUrl(item)}"><img src="${escapeHtml(item.photo)}" alt="" width="84" height="84" style="display:block;width:84px;height:84px;object-fit:cover;border-radius:4px;border:0;" /></a>
                    </td>
                    <td style="padding:12px 12px 12px 0;vertical-align:top;">
                      <p style="margin:0 0 4px;font-weight:bold;font-size:16px;">
                        <a href="${productUrl(item)}" style="color:${COLORS.text};text-decoration:none;">${escapeHtml(item.title)}</a>
                      </p>
                      <p style="margin:0 0 6px;color:${COLORS.green};font-weight:bold;">${viewsLabel(item.views)} <span style="color:${COLORS.muted};font-weight:normal;font-size:13px;">depuis sa publication</span></p>
                      ${
                        item.online
                          ? `<p style="margin:0;font-size:13px;color:${COLORS.muted};">Annonce en ligne</p>`
                          : `<p style="margin:0 0 10px;font-size:13px;color:${COLORS.muted};">Cette annonce n'est plus en ligne. Le produit est toujours disponible ? Remettez-la en ligne avant les fêtes.</p>
                      <a href="${republishUrl(item.objectID)}" style="display:inline-block;background-color:${COLORS.green};color:#ffffff;text-decoration:none;font-weight:bold;padding:9px 14px;border-radius:4px;font-size:14px;">Remettre en ligne</a>`
                      }
                    </td>
                  </tr>
                </table>`,
    )
    .join("")

  const bookingHtml = stats.usesSlots
    ? `<h2 style="margin:0 0 10px;font-size:18px;color:${COLORS.green};">Merci d'utiliser la réservation</h2>
                      <p style="margin:0 0 8px;">
                        Vous proposez déjà des créneaux de retrait : merci ! Vos clients réservent leur quantité en
                        quelques clics et vous retrouvez toutes leurs réservations dans votre espace.
                      </p>
                      <p style="margin:0;">
                        Pensez à ajouter des créneaux pour les fêtes.
                        (<a href="${helpBookingsUrl}" style="color:${COLORS.green};">Gérer vos réservations</a>)
                      </p>`
    : `<h2 style="margin:0 0 10px;font-size:18px;color:${COLORS.green};">Nouveau : la réservation sur créneaux</h2>
                      <p style="margin:0 0 8px;">Transformez ces vues en ventes, sans intermédiaire ni commission :</p>
                      <ol style="margin:0 0 8px;padding-left:20px;">
                        <li>ajoutez vos dates et horaires de retrait à une annonce ;</li>
                        <li>indiquez votre stock et, si besoin, une quantité maximale par personne ;</li>
                        <li>vos clients réservent, vous retrouvez leurs réservations dans votre espace et ils règlent au retrait.</li>
                      </ol>
                      <p style="margin:0;"><a href="${helpSlotsUrl}" style="color:${COLORS.green};font-weight:bold;">Voir le guide des créneaux</a></p>`

  const html = `<!DOCTYPE html>
<html lang="fr">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(subject)}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#f4f8f4;font-family:Arial,Helvetica,sans-serif;color:${COLORS.text};line-height:1.6;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${preheader}</div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f4f8f4;padding:24px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background-color:#ffffff;border:1px solid ${COLORS.border};border-radius:6px;overflow:hidden;">
            <tr>
              <td style="background-color:${COLORS.green};padding:24px 28px;color:#ffffff;">
                <p style="margin:0;font-size:13px;letter-spacing:0.4px;text-transform:uppercase;opacity:0.9;">Les Choux d'à Côté</p>
                <h1 style="margin:8px 0 0;font-size:24px;line-height:1.3;font-weight:bold;color:#ffffff;">
                  Vos annonces ont été vues ${formatNumber(stats.totalViews)} fois !
                </h1>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                <p style="margin:0 0 16px;">${escapeHtml(greeting)}</p>
                <p style="margin:0 0 20px;">
                  Bravo : les annonces de <strong>${escapeHtml(name)}</strong> ont attiré
                  <strong>${viewsLabel(stats.totalViews)}</strong> sur Les Choux d'à Côté depuis leur publication.
                  Merci de faire vivre le circuit court près de chez vous ! Voici celles qui ont le plus retenu
                  l'attention.
                </p>
                ${highlightRows}
                ${othersLine ? `<p style="margin:0 0 22px;color:${COLORS.muted};">${othersLine}</p>` : ""}
                ${
                  hasOffline
                    ? `<p style="margin:0 0 22px;">
                  Certaines de ces annonces ne sont plus en ligne, alors qu'elles intéressaient du monde. Si ces
                  produits sont toujours disponibles, republiez-les : c'est le bon moment pour préparer les ventes des fêtes.
                </p>`
                    : ""
                }

                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f4f8f4;border-left:4px solid ${COLORS.green};border-radius:4px;margin:0 0 22px;">
                  <tr>
                    <td style="padding:16px 18px;">
                      ${bookingHtml}
                    </td>
                  </tr>
                </table>

                <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 24px;">
                  <tr>
                    <td>
                      <a href="${accountUrl}" style="display:inline-block;background-color:${COLORS.green};color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 18px;border-radius:4px;">
                        Voir toutes mes annonces
                      </a>
                    </td>
                  </tr>
                </table>

                <p style="margin:0;">À très bientôt sur Les Choux d'à Côté,<br /><strong>Anthony Nguyen</strong></p>
              </td>
            </tr>
            <tr>
              <td style="background-color:#f7f7f7;padding:16px 28px;font-size:12px;color:${COLORS.muted};border-top:1px solid ${COLORS.border};">
                <p style="margin:0 0 8px;">
                  Les vues sont comptées depuis la publication de chaque annonce ; les vôtres ne sont pas comptées.<br />
                  Une question ou une remarque ? Écrivez-nous à
                  <a href="mailto:${CONTACT_EMAIL}" style="color:${COLORS.muted};">${CONTACT_EMAIL}</a>.
                </p>
                <p style="margin:0;">
                  Vous ne souhaitez plus recevoir nos actualités par e-mail ?
                  <a href="${unsubscribeLink}" style="color:${COLORS.muted};text-decoration:underline;">Se désinscrire</a>.
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`

  const textHighlights = stats.highlights.flatMap((item) => [
    `- ${item.title} : ${viewsLabel(item.views)} depuis sa publication${item.online ? "" : " (n'est plus en ligne)"}`,
    item.online
      ? `  ${productUrl(item)}`
      : `  Toujours disponible ? Remettez-la en ligne : ${republishUrl(item.objectID)}`,
  ])

  const textBooking = stats.usesSlots
    ? [
        "=== MERCI D'UTILISER LA RÉSERVATION ===",
        "Vous proposez déjà des créneaux de retrait : merci ! Pensez à ajouter des créneaux pour les fêtes.",
        `Gérer vos réservations : ${helpBookingsUrl}`,
      ]
    : [
        "=== NOUVEAU : LA RÉSERVATION SUR CRÉNEAUX ===",
        "Transformez ces vues en ventes, sans intermédiaire ni commission :",
        "1. ajoutez vos dates et horaires de retrait à une annonce ;",
        "2. indiquez votre stock et, si besoin, une quantité maximale par personne ;",
        "3. vos clients réservent, vous retrouvez leurs réservations dans votre espace et ils règlent au retrait.",
        `Guide des créneaux : ${helpSlotsUrl}`,
      ]

  const text = [
    greeting,
    "",
    `Bravo : les annonces de ${name} ont attiré ${viewsLabel(stats.totalViews)} sur Les Choux d'à Côté depuis leur publication. Merci de faire vivre le circuit court près de chez vous ! Voici celles qui ont le plus retenu l'attention :`,
    "",
    ...textHighlights,
    ...(othersLine ? ["", othersLine] : []),
    ...(hasOffline
      ? [
          "",
          "Certaines de ces annonces ne sont plus en ligne, alors qu'elles intéressaient du monde. Si ces produits sont toujours disponibles, republiez-les : c'est le bon moment pour préparer les ventes des fêtes.",
        ]
      : []),
    "",
    ...textBooking,
    "",
    `Voir toutes mes annonces : ${accountUrl}`,
    "",
    "À très bientôt sur Les Choux d'à Côté,",
    "Anthony Nguyen",
    `Contact : ${CONTACT_EMAIL}`,
    "",
    "Les vues sont comptées depuis la publication de chaque annonce ; les vôtres ne sont pas comptées.",
    `Se désinscrire des actualités : ${unsubscribeLink}`,
  ].join("\n")

  return { subject, preheader, html, text }
}
