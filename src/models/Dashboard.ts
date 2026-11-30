// Réponse de GET /api/dashboard (réservée aux administrateurs) : usage des créneaux, des suivis et
// classement des annonces par vues. Aucune donnée personnelle des acheteurs n'y figure.

// Créneau d'une annonce, avec le nombre de réservations reçues (réservations annulées non comptées :
// elles sont supprimées).
export interface DashboardSlot {
  productId: string
  productTitle: string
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

export interface DashboardProduct {
  objectID: string
  title: string
  producer: string
  views: number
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
  topViewed: DashboardProduct[] // 10 annonces les plus vues
  topViewedOnline: DashboardProduct[] // 10 annonces en ligne les plus vues
}

export const DASHBOARD_TOP_SIZE = 10
