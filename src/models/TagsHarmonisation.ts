// Harmonisation des tags des annonces (page réservée aux administrateurs, temporaire) : les tags de
// Firestore et ceux d'Algolia sont réunis par annonce, puis les tags proches sont soumis à l'administrateur.

export interface TagGroupTag {
  tag: string
  count: number // nombre d'annonces qui portent ce tag
}

export interface TagGroupProduct {
  objectID: string
  title: string
}

// Groupe de tags proches (le plus souvent une paire). L'id est stable tant que les tags du groupe ne
// changent pas : il sert de clé aux décisions gardées dans le navigateur.
export interface TagGroup {
  id: string
  tags: TagGroupTag[] // du plus utilisé au moins utilisé
  products: TagGroupProduct[] // annonces qui portent au moins un des tags du groupe
}

// keep : garder `value` (un des tags du groupe), les autres sont remplacés par lui
// keepAll : garder tous les tags du groupe tels quels
// rewrite : remplacer tous les tags du groupe par `value` (saisie libre)
export type TagDecisionKind = "keep" | "keepAll" | "rewrite"

export interface TagDecision {
  groupId: string
  kind: TagDecisionKind
  value?: string
}

// GET /api/tags-harmonisation
export interface TagsHarmonisationResponse {
  products: number // annonces lues dans Firestore
  tags: number // tags distincts après la fusion
  groups: TagGroup[]
}

// POST /api/tags-harmonisation { decisions }
export interface TagsHarmonisationPayload {
  decisions: TagDecision[]
}

export interface TagsHarmonisationReport {
  ok: true
  firestoreUpdated: number // annonces dont les tags ont changé dans Firestore
  algoliaUpdated: number // annonces dont les tags ont changé dans la recherche
  tagsTotal: number // tags proposés à la saisie après l'alignement
  tagsAdded: number // tags ajoutés aux suggestions
  tagsRemoved: number // tags retirés des suggestions
}
