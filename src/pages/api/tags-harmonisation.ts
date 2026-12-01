import type { NextApiRequest, NextApiResponse } from "next"
import { badRequest } from "src/helpers-api"
import { productsIndex, tagsIndex } from "src/helpers-api/algolia"
import { firestore, getToken } from "src/helpers-api/firebase"
import {
  applyReplacements,
  buildCanonicalMap,
  buildReplacements,
  canonicalize,
  countTags,
  findSimilarGroups,
  mergeTags,
  sameTags,
  type TagsProduct,
  validateDecisions,
} from "src/helpers/tagsHarmonisation"
import type { TagDecision, TagsHarmonisationReport, TagsHarmonisationResponse } from "src/models/TagsHarmonisation"
import type { User } from "src/types/model"

// Harmonisation ponctuelle des tags (page « Harmonisation des tags », réservée aux administrateurs) :
// GET réunit pour chaque annonce les tags de Firestore et ceux d'Algolia et renvoie les groupes de tags
// proches ; POST applique les décisions de l'administrateur, écrit la liste finale dans Firestore et dans
// Algolia, puis recompte l'index des tags (et y retire ceux qui ne servent plus).

const FIRESTORE_BATCH = 500

interface MergedProduct extends TagsProduct {
  firestoreTags: string[] | null
  algoliaTags: string[] | null // null : annonce absente de l'index (hors ligne)
}

const toTags = (value: unknown): string[] | null =>
  Array.isArray(value) ? value.filter((tag): tag is string => typeof tag === "string") : null

// Lecture des deux sources et fusion par annonce (les objets Algolia sans annonce Firestore sont ignorés)
const loadMergedProducts = async (): Promise<MergedProduct[]> => {
  const [snapshot, hits] = await Promise.all([
    firestore.collection("products").get(),
    productsIndex.browseObjects<{ _tags?: string[] | null }>({ attributesToRetrieve: ["objectID", "_tags"] }),
  ])
  const algolia = new Map(hits.map((hit) => [hit.objectID, toTags(hit._tags) ?? []]))

  const products = snapshot.docs.map((doc) => {
    const data = doc.data()
    const firestoreTags = toTags(data._tags)
    const algoliaTags = algolia.has(doc.id) ? (algolia.get(doc.id) as string[]) : null
    return {
      objectID: doc.id,
      title: typeof data.title === "string" ? data.title : doc.id,
      firestoreTags,
      algoliaTags,
      tags: mergeTags(firestoreTags, algoliaTags),
    }
  })

  // Une seule forme par tag sur l'ensemble des annonces (la plus utilisée)
  const canonical = buildCanonicalMap(products.map(({ tags }) => tags))
  return products.map((product) => ({ ...product, tags: canonicalize(product.tags, canonical) }))
}

const isValidDecision = (value: unknown): value is TagDecision => {
  if (!value || typeof value !== "object") {
    return false
  }
  const { groupId, kind, value: tag } = value as Record<string, unknown>
  return (
    typeof groupId === "string" &&
    (kind === "keep" || kind === "keepAll" || kind === "rewrite") &&
    (tag === undefined || typeof tag === "string")
  )
}

const align = async (decisions: TagDecision[], res: NextApiResponse) => {
  const products = await loadMergedProducts()
  const groups = findSimilarGroups(products)
  const error = validateDecisions(groups, decisions)
  if (error) {
    // convention des formulaires : l'erreur revient dans `errors` (levée côté client en ValidationError)
    return res.status(200).json({ errors: { decisions: error } })
  }
  const replacements = buildReplacements(groups, decisions)
  const final = products.map((product) => ({ ...product, tags: applyReplacements(product.tags, replacements) }))

  // Firestore : _tags (null si vide), sans toucher à `updated` (ce n'est pas une modification du producteur)
  const firestoreChanges = final.filter((product) => !sameTags(product.firestoreTags, product.tags))
  for (let index = 0; index < firestoreChanges.length; index += FIRESTORE_BATCH) {
    const batch = firestore.batch()
    firestoreChanges.slice(index, index + FIRESTORE_BATCH).forEach((product) => {
      batch.update(firestore.collection("products").doc(product.objectID), {
        _tags: product.tags.length ? product.tags : null,
      })
    })
    await batch.commit()
  }

  // Algolia : uniquement les annonces présentes dans l'index (une annonce hors ligne n'y revient pas)
  const algoliaChanges = final.filter(
    (product) => product.algoliaTags !== null && !sameTags(product.algoliaTags, product.tags),
  )
  if (algoliaChanges.length) {
    await productsIndex.partialUpdateObjects(
      algoliaChanges.map((product) => ({
        objectID: product.objectID,
        _tags: product.tags.length ? product.tags : null,
      })),
    )
  }

  // Index des tags : recompte sur toutes les annonces (comme src/scripts/tags.ts), et retrait des tags inutilisés
  const counts = countTags(final.map(({ tags }) => tags))
  const existing = await tagsIndex.browseObjects<{ tag?: string }>({ attributesToRetrieve: ["objectID"] })
  const existingIds = new Set(existing.map((hit) => hit.objectID))
  const obsolete = [...existingIds].filter((id) => !counts.has(id))
  const added = [...counts.keys()].filter((tag) => !existingIds.has(tag))
  if (counts.size) {
    await tagsIndex.saveObjects([...counts.entries()].map(([tag, num]) => ({ objectID: tag, tag, num })))
  }
  if (obsolete.length) {
    await tagsIndex.deleteObjects(obsolete)
  }

  const report: TagsHarmonisationReport = {
    ok: true,
    firestoreUpdated: firestoreChanges.length,
    algoliaUpdated: algoliaChanges.length,
    tagsTotal: counts.size,
    tagsAdded: added.length,
    tagsRemoved: obsolete.length,
  }
  return res.status(200).json(report)
}

const handler = async (
  req: NextApiRequest,
  res: NextApiResponse<TagsHarmonisationResponse | TagsHarmonisationReport | ApiResponse<never>>,
) => {
  if (req.method !== "GET" && req.method !== "POST") {
    return badRequest(res)
  }
  const token = await (getToken(req) || Promise.resolve(null)).catch(() => null)
  if (!token) {
    return badRequest(res, 403)
  }
  const userDoc = await firestore.collection("users").doc(token.uid).get()
  if (!(userDoc.data() as User | undefined)?.isAdmin) {
    return badRequest(res, 403)
  }

  if (req.method === "GET") {
    const products = await loadMergedProducts()
    const response: TagsHarmonisationResponse = {
      products: products.length,
      tags: countTags(products.map(({ tags }) => tags)).size,
      groups: findSimilarGroups(products),
    }
    return res.status(200).json(response)
  }

  const decisions: unknown = req.body?.decisions
  if (!Array.isArray(decisions) || !decisions.every(isValidDecision)) {
    return badRequest(res)
  }
  return align(decisions, res)
}

export default handler
