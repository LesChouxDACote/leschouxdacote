import type { TagDecision, TagGroup } from "src/models/TagsHarmonisation"

// Logique de l'harmonisation des tags (sans accès réseau, partagée entre la route et la page).

export const MAX_TAG_LENGTH = 50

// Annonce réduite à ce dont l'harmonisation a besoin
export interface TagsProduct {
  objectID: string
  title: string
  tags: string[]
}

// Espaces superflus retirés, casse et accents conservés
export const cleanTag = (tag: string) => tag.trim().replace(/\s+/g, " ")

// Diacritiques combinants laissés par la décomposition NFD
const COMBINING_MARKS = /\p{M}/gu

// Clé de comparaison : minuscules, sans accents ni espaces superflus (« Tomate » et « tomate » ne font qu'un)
export const normalizeTag = (tag: string) => cleanTag(tag).toLowerCase().normalize("NFD").replace(COMBINING_MARKS, "")

// Réunion de listes de tags : une seule forme par clé normalisée (la première rencontrée), tags vides écartés
export const mergeTags = (...lists: (string[] | null | undefined)[]): string[] => {
  const seen = new Set<string>()
  const result: string[] = []
  lists.forEach((list) => {
    list?.forEach((raw) => {
      if (typeof raw !== "string") {
        return
      }
      const tag = cleanTag(raw)
      const key = normalizeTag(tag)
      if (key && !seen.has(key)) {
        seen.add(key)
        result.push(tag)
      }
    })
  })
  return result
}

const accentCount = (tag: string) => tag.normalize("NFD").length - tag.normalize("NFC").length

// Forme retenue parmi les variantes d'une même clé : la plus utilisée, à égalité celle en minuscules,
// puis la plus accentuée
export const pickCanonical = (forms: Record<string, number>): string => {
  const sorted = Object.keys(forms).sort(
    (a, b) =>
      forms[b] - forms[a] ||
      Number(b === b.toLowerCase()) - Number(a === a.toLowerCase()) ||
      accentCount(b) - accentCount(a) ||
      a.localeCompare(b, "fr"),
  )
  return sorted[0]
}

// Pour chaque clé normalisée, la forme retenue (comptée sur toutes les listes fournies)
export const buildCanonicalMap = (lists: string[][]): Map<string, string> => {
  const forms = new Map<string, Record<string, number>>()
  lists.forEach((list) => {
    list.forEach((raw) => {
      const tag = cleanTag(raw)
      const key = normalizeTag(tag)
      if (!key) {
        return
      }
      const counts = forms.get(key) ?? {}
      counts[tag] = (counts[tag] ?? 0) + 1
      forms.set(key, counts)
    })
  })
  const canonical = new Map<string, string>()
  forms.forEach((counts, key) => canonical.set(key, pickCanonical(counts)))
  return canonical
}

export const canonicalize = (tags: string[], canonical: Map<string, string>) =>
  mergeTags(tags.map((tag) => canonical.get(normalizeTag(tag)) ?? cleanTag(tag)))

// Distance d'édition, abandonnée dès qu'elle dépasse `max` (renvoie alors max + 1)
export const levenshtein = (a: string, b: string, max = Infinity): number => {
  if (Math.abs(a.length - b.length) > max) {
    return max + 1
  }
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index)
  for (let i = 1; i <= a.length; i++) {
    const current = [i]
    let rowMin = i
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost)
      rowMin = Math.min(rowMin, current[j])
    }
    if (rowMin > max) {
      return max + 1
    }
    previous = current
  }
  return previous[b.length]
}

const isPlural = (singular: string, plural: string) => plural === singular + "s" || plural === singular + "x"

// Tags proches : une lettre d'écart (deux au-delà de 8 lettres), ou un « s » / « x » final en plus
export const areSimilar = (a: string, b: string): boolean => {
  const keyA = normalizeTag(a)
  const keyB = normalizeTag(b)
  if (!keyA || !keyB || keyA === keyB) {
    return false
  }
  if (isPlural(keyA, keyB) || isPlural(keyB, keyA)) {
    return true
  }
  const max = Math.max(keyA.length, keyB.length) > 8 ? 2 : 1
  return levenshtein(keyA, keyB, max) <= max
}

export const getGroupId = (tags: string[]) => [...tags].sort((a, b) => a.localeCompare(b, "fr")).join("|")

// Groupes de tags proches (composantes connexes), chacun avec ses annonces. Les tags sans voisin n'y figurent pas.
export const findSimilarGroups = (products: TagsProduct[]): TagGroup[] => {
  const counts = new Map<string, number>()
  products.forEach(({ tags }) => tags.forEach((tag) => counts.set(tag, (counts.get(tag) ?? 0) + 1)))
  const tags = [...counts.keys()]

  const parent = tags.map((_, index) => index)
  const find = (index: number): number => {
    while (parent[index] !== index) {
      parent[index] = parent[parent[index]]
      index = parent[index]
    }
    return index
  }
  const linked = new Set<number>()
  for (let i = 0; i < tags.length; i++) {
    for (let j = i + 1; j < tags.length; j++) {
      if (areSimilar(tags[i], tags[j])) {
        parent[find(i)] = find(j)
        linked.add(i)
        linked.add(j)
      }
    }
  }

  const members = new Map<number, string[]>()
  linked.forEach((index) => {
    const root = find(index)
    members.set(root, [...(members.get(root) ?? []), tags[index]])
  })

  return [...members.values()]
    .map((group) => {
      const groupTags = group
        .map((tag) => ({ tag, count: counts.get(tag) ?? 0 }))
        .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag, "fr"))
      const inGroup = new Set(group)
      return {
        id: getGroupId(group),
        tags: groupTags,
        products: products
          .filter((product) => product.tags.some((tag) => inGroup.has(tag)))
          .map(({ objectID, title }) => ({ objectID, title }))
          .sort((a, b) => a.title.localeCompare(b.title, "fr")),
      }
    })
    .sort((a, b) => a.tags[0].tag.localeCompare(b.tags[0].tag, "fr"))
}

// Message d'erreur si une décision manque ou est invalide, null sinon
export const validateDecisions = (groups: TagGroup[], decisions: TagDecision[]): string | null => {
  const byGroup = new Map(decisions.map((decision) => [decision.groupId, decision]))
  for (const group of groups) {
    const decision = byGroup.get(group.id)
    if (!decision) {
      return "Un groupe de tags n'a pas encore été traité, ou la liste a changé : rechargez la page."
    }
    if (decision.kind === "keep" && !group.tags.some(({ tag }) => tag === decision.value)) {
      return `Le tag à garder n'appartient pas au groupe « ${group.tags.map(({ tag }) => tag).join(", ")} ».`
    }
    if (decision.kind === "rewrite") {
      const value = cleanTag(decision.value ?? "")
      if (!normalizeTag(value) || value.length > MAX_TAG_LENGTH || value.includes(",")) {
        return `L'orthographe saisie pour « ${group.tags.map(({ tag }) => tag).join(", ")} » n'est pas valide.`
      }
    }
  }
  return null
}

// Tag → remplacement, d'après les décisions prises sur les groupes
export const buildReplacements = (groups: TagGroup[], decisions: TagDecision[]): Map<string, string> => {
  const byGroup = new Map(decisions.map((decision) => [decision.groupId, decision]))
  const replacements = new Map<string, string>()
  groups.forEach((group) => {
    const decision = byGroup.get(group.id)
    if (!decision || decision.kind === "keepAll" || !decision.value) {
      return
    }
    const value = cleanTag(decision.value)
    group.tags.forEach(({ tag }) => replacements.set(tag, value))
  })
  return replacements
}

export const applyReplacements = (tags: string[], replacements: Map<string, string>) =>
  mergeTags(tags.map((tag) => replacements.get(tag) ?? tag))

export const sameTags = (a: string[] | null | undefined, b: string[] | null | undefined) => {
  const left = a ?? []
  const right = b ?? []
  return left.length === right.length && left.every((tag, index) => tag === right[index])
}

export const countTags = (lists: string[][]) => {
  const counts = new Map<string, number>()
  lists.forEach((list) => list.forEach((tag) => counts.set(tag, (counts.get(tag) ?? 0) + 1)))
  return counts
}
