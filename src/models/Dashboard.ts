// Réponse de GET /api/dashboard (réservée aux administrateurs) : usage des créneaux, des suivis et
// liste des annonces (dates, statut, vues). Aucune donnée personnelle des acheteurs n'y figure.

// Créneau d'une annonce, avec le nombre de réservations reçues (réservations annulées non comptées :
// elles sont supprimées).
export interface DashboardSlot {
  productId: string
  productTitle: string
  productCity: string // pour l'adresse lisible de l'annonce
  date: number // timestamp ms, minuit UTC
  heureDebut: string
  heureFin: string
  reservationEnabled: boolean
  bookings: number
  isPast: boolean // jugé sur la fin du créneau
}

export interface DashboardProducerSlots {
  uid: string
  name: string
  upcoming: number
  past: number
  slots: DashboardSlot[] // à venir (du plus proche au plus lointain), puis passés (du plus récent au plus ancien)
}

export interface DashboardProducerFollows {
  uid: string
  name: string
  followers: number
}

// online : en ligne ; expired : date d'expiration passée ; disabled : désactivée (pas de date d'expiration)
export type DashboardProductStatus = "online" | "expired" | "disabled"

export interface DashboardProduct {
  objectID: string
  title: string
  city: string // pour l'adresse lisible de l'annonce
  producer: string
  producerId: string // uid du producteur, pour le lien vers sa page
  views: number
  created: number // timestamp ms
  updated: number | null // dernière modification
  disabled: number | null // dernière désactivation (absente sur les anciennes annonces)
  published: number | null // dernière mise en ligne (null si désactivée)
  expires: number | null // fin de publication (null si désactivée)
  status: DashboardProductStatus
}

// Relances des producteurs (collection producerEmails), par mois et par type d'e-mail
export interface DashboardRelaunchMonth {
  month: string // "2026-12"
  type: import("src/constants/relaunch").ProducerEmailType
  sent: number // e-mails envoyés
  clicked: number // e-mails dont un lien a été ouvert
  products: number // annonces proposées à la remise en ligne
  republished: number // annonces remises en ligne depuis ces e-mails
  durations: Record<string, number> // nombre de jours choisis → remises en ligne
}

export interface DashboardRelaunchProducer {
  uid: string
  name: string
  received: number
  clicked: number
  republished: number
  lastRepublished: number | null // timestamp ms
}

// Réponse de POST /api/shorten-publications : nombre d'annonces de plus de LONG_PUBLICATION_DAYS jours ramenées à
// SHORTENED_PUBLICATION_DAYS jours
export interface ShortenPublicationsResponse extends ApiResponse<never> {
  shortened?: number
}

export interface DashboardResponse {
  slots: {
    upcoming: number
    past: number
    producers: DashboardProducerSlots[] // du plus grand nombre de créneaux au plus petit
  }
  follows: {
    total: number
    producers: DashboardProducerFollows[] // du plus suivi au moins suivi
  }
  products: DashboardProduct[] // toutes les annonces, de la plus vue à la moins vue
  relaunch: {
    months: DashboardRelaunchMonth[] // du mois le plus récent au plus ancien, puis dans l'ordre des types
    producers: DashboardRelaunchProducer[] // producteurs ayant reçu au moins un e-mail, les moins réactifs d'abord
  }
}
