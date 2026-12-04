// Relances des producteurs : rappel avant la fin d'une annonce, e-mail de fin, relances après la fin et bilan
// mensuel. Chaque envoi est noté dans la collection PRODUCER_EMAILS (lue et écrite uniquement par le SDK admin) pour
// le suivi du tableau de bord ; ses boutons mènent à /remise-en-ligne, qui prolonge l'annonce sans connexion.

export const PRODUCER_EMAILS = "producerEmails"

export type ProducerEmailType = "reminder" | "expired" | "relaunch7" | "relaunch30" | "report"

export const PRODUCER_EMAIL_TYPES: ProducerEmailType[] = ["reminder", "expired", "relaunch7", "relaunch30", "report"]

export const PRODUCER_EMAIL_LABELS: Record<ProducerEmailType, string> = {
  reminder: "Rappel 3 jours avant",
  expired: "Fin d'annonce",
  relaunch7: "Relance à 1 semaine",
  relaunch30: "Relance à 1 mois",
  report: "Bilan mensuel",
}

// Durées proposées par les boutons des e-mails et de la page de remise en ligne
export const RELAUNCH_DURATIONS = [
  { days: 7, label: "1 semaine" },
  { days: 30, label: "1 mois" },
  { days: 90, label: "3 mois" },
] as const

export type RelaunchDays = (typeof RELAUNCH_DURATIONS)[number]["days"]

export const isRelaunchDays = (value: unknown): value is RelaunchDays =>
  RELAUNCH_DURATIONS.some(({ days }) => days === value)

// Délais des envois, en jours par rapport à la fin de l'annonce
export const REMINDER_DAYS_BEFORE = 3
export const RELAUNCH_DAYS_AFTER = { relaunch7: 7, relaunch30: 30 } as const
// Bilan mensuel : annonces en ligne qui se terminent dans ce nombre de jours, et nombre maximum d'annonces
// terminées proposées quand plus rien n'est en ligne
export const REPORT_ENDING_DAYS = 30
export const REPORT_OFFLINE_MAX = 5

// Lien d'exemple envoyé depuis le tableau de bord : `sample_<uid de l'administrateur>`. Il n'est pas suivi, et ne
// prolonge que les annonces de cet administrateur.
export const SAMPLE_EMAIL_PREFIX = "sample_"

// Réponse de POST /api/relaunch
// ready : lien valide, aucune durée demandée ; extended : annonce prolongée ; already : déjà remise en ligne avec ce
// lien ; max : durée au-delà du maximum de publication ; sample : exemple portant sur l'annonce d'un autre
// producteur, laissée telle quelle ; invalid : lien invalide ou annonce supprimée
export type RelaunchStatus = "ready" | "extended" | "already" | "max" | "sample" | "invalid"

export interface RelaunchResult {
  status: RelaunchStatus
  productId?: string
  title?: string
  expires?: number | null // fin de publication, timestamp ms (null = désactivée)
  maxDays?: number // jours pouvant encore être ajoutés
}
