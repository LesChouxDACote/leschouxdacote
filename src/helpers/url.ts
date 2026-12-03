export const queryString = (query: Record<string, string>) =>
  Object.keys(query)
    .map((key) => `${key}=${encodeURIComponent(query[key])}`)
    .join("&")

// Adresse du site sans barre oblique finale : NEXT_PUBLIC_URL peut en avoir une (« https://…fr/ »), et les chemins
// qu'on lui accole commencent déjà par « / »
export const getSiteUrl = () => (process.env.NEXT_PUBLIC_URL || "").replace(/\/+$/, "")

const SLUG_MAX_LENGTH = 60

// « Œufs frais & bio » → « oeufs-frais-bio » : minuscules, sans accents, un tiret entre les mots
// Valeur absente (annonce ancienne sans ville ni titre) : chaîne vide, que getProductSlug écarte
export const slugify = (text: string | null | undefined) =>
  (text ?? "")
    .toLowerCase()
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, SLUG_MAX_LENGTH)
    .replace(/^-+|-+$/g, "")

// Adresse canonique d'une annonce : titre et ville lisibles, l'identifiant Firestore (sans tiret) en dernier
type ProductSlugSource = { objectID: string; title?: string | null; city?: string | null }

export const getProductSlug = ({ objectID, title, city }: ProductSlugSource) =>
  [slugify(title), slugify(city), objectID].filter(Boolean).join("-")

export const getProductPath = (product: ProductSlugSource) => `/annonce/${getProductSlug(product)}`

// Identifiant d'une annonce depuis son adresse : le dernier segment, ou l'ancienne adresse (identifiant seul) telle quelle
export const getProductIdFromParam = (param: string) => param.slice(param.lastIndexOf("-") + 1)
