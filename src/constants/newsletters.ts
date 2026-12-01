import { NEWSLETTER_CAMPAIGN_ID, NEWSLETTER_CAMPAIGN_START } from "src/constants/communication"

// Registre des newsletters affichées sur la page « Newsletters » (réservée aux administrateurs).
// Ajouter une newsletter = ajouter une entrée ici, son modèle d'e-mail, et le brancher dans src/helpers-api/newsletter.ts.

export type NewsletterAudience = "all" | "producers" | "buyers"

export interface NewsletterCampaign {
  id: string
  title: string
  description: string
  audienceLabel: string
  // true : chaque destinataire reçoit un e-mail qui lui est propre (aperçu par destinataire)
  personalized: boolean
  // Publics proposés au moment de l'envoi (le premier est celui par défaut)
  audiences: NewsletterAudience[]
  // Premier envoi en production : l'historique du service d'envoi est relu à partir de ce jour
  historyStart?: string
}

export const PRODUCER_STATS_CAMPAIGN_ID = "annonces-en-chiffres-2026-12"
// Une annonce est mise en avant au-delà de ce nombre de vues (strictement)
export const PRODUCER_STATS_MIN_VIEWS = 50

export const NEWSLETTER_CAMPAIGNS: NewsletterCampaign[] = [
  {
    id: PRODUCER_STATS_CAMPAIGN_ID,
    title: "Vos annonces en chiffres",
    description:
      "Bilan personnel des vues de chaque producteur, avec une invitation à remettre en ligne les annonces qui ne le sont plus et la présentation de la réservation sur créneaux.",
    audienceLabel: `Producteurs ayant au moins une annonce à plus de ${PRODUCER_STATS_MIN_VIEWS} vues`,
    personalized: true,
    audiences: ["producers"],
  },
  {
    id: NEWSLETTER_CAMPAIGN_ID,
    title: "Lancement de la réservation",
    description: "Présentation de la réservation sur créneaux et des nouveautés de l'année.",
    audienceLabel: "Tous les utilisateurs, producteurs ou acheteurs",
    personalized: false,
    audiences: ["all", "producers", "buyers"],
    historyStart: NEWSLETTER_CAMPAIGN_START,
  },
]

export const DEFAULT_CAMPAIGN_ID = NEWSLETTER_CAMPAIGN_ID

export const getCampaign = (id: unknown): NewsletterCampaign | null =>
  NEWSLETTER_CAMPAIGNS.find((campaign) => campaign.id === id) || null

export const AUDIENCE_LABELS: Record<NewsletterAudience, string> = {
  all: "Tous les utilisateurs",
  producers: "Producteurs uniquement",
  buyers: "Acheteurs uniquement",
}

// Destinataire proposé pour l'aperçu d'une newsletter personnalisée
export interface NewsletterRecipientOption {
  uid: string
  label: string
}

export interface NewsletterAudienceSummary {
  campaign: string
  audience: NewsletterAudience
  // Destinataires qui ne l'ont pas encore reçue
  count: number
  alreadySentCount: number
  unsubscribedCount: number
  // Destinataires concernés, hors désinscrits : déjà servis + en attente
  total: number
  recipientUids: string[]
  historyChecked: boolean
  // Newsletter personnalisée : destinataires dont on peut afficher l'e-mail
  candidates?: NewsletterRecipientOption[]
}

export interface NewsletterSendResult {
  ok: boolean
  sent: number
  skipped: number
  failed: number
  error?: string
}
