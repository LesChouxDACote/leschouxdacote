import { SEARCH_RADIUS } from "src/constants"
import { getDepartmentCenter, getProductDepartmentCode, normalizeDepartmentCode } from "src/constants/regions"
import type { ProductEncoded } from "src/models/Product"

// Annonces les plus vues de la page d'accueil : celles d'un département (producteur connecté) ou autour d'une
// position (acheteur qui accepte d'être localisé), complétées par les environs puis par toute la France.

export type PopularScope = "dpt" | "near" | "france"

// Annonce montrée au public : sans les coordonnées du producteur ni les créneaux
export type PopularProduct = Omit<ProductEncoded, "email" | "phone" | "slots">

export interface PopularResponse {
  scope: PopularScope
  products: PopularProduct[]
}

export interface PopularFilter {
  dpt?: string
  ll?: { lat: number; lng: number }
  excludedUids?: Set<string> // producteurs dont les annonces ne sont jamais retenues (comptes administrateurs)
}

const EARTH_RADIUS = 6_371_000 // meters

export const getDistance = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_RADIUS * Math.asin(Math.sqrt(h))
}

// "lat,lng" valide, sinon undefined
export const parseLatLng = (value?: string) => {
  if (!value) {
    return undefined
  }
  const [lat, lng] = value.split(",").map(Number)
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return undefined
  }
  return { lat, lng }
}

// Le département montré est celui retrouvé (champ `dpt` connu, sinon code postal de l'adresse) ; inconnu, le champ
// d'origine reste tel quel
const toPublic = ({ email, phone, slots, ...product }: ProductEncoded): PopularProduct => {
  void email
  void phone
  void slots
  const dpt = getProductDepartmentCode(product)
  return dpt ? { ...product, dpt } : product
}

const byViews = (a: ProductEncoded, b: ProductEncoded) => (b.views ?? 0) - (a.views ?? 0)

type LatLng = { lat: number; lng: number }

const isNear = (center: LatLng) => (product: ProductEncoded) =>
  Boolean(product._geoloc) && getDistance(center, product._geoloc) <= SEARCH_RADIUS.dpt

// Position moyenne d'annonces (centre d'un département absent de la liste des régions, ex. outre-mer)
const getBarycenter = (products: ProductEncoded[]): LatLng | null => {
  const located = products.filter((product) => product._geoloc)
  if (!located.length) {
    return null
  }
  return {
    lat: located.reduce((sum, { _geoloc }) => sum + _geoloc.lat, 0) / located.length,
    lng: located.reduce((sum, { _geoloc }) => sum + _geoloc.lng, 0) / located.length,
  }
}

// Paliers : le département (ou les environs d'une position), puis les environs du département,
// puis toute la France ; chacun trié par vues, sans doublon, jusqu'à `limit` annonces.
// Au plus `maxPerProducer` annonces par producteur (ses plus vues) : les places libérées vont aux suivantes.
// `scope` est le palier le plus large présent dans la sélection (celui de la dernière annonce retenue) :
// le titre "dans votre département" n'est affiché que si toutes les annonces en viennent.
// Les annonces des producteurs de `excludedUids` (comptes administrateurs) sont écartées avant tout palier.
export const getPopularProducts = (
  allProducts: ProductEncoded[],
  { dpt, ll, excludedUids }: PopularFilter,
  limit = 10,
  maxPerProducer = 2,
): PopularResponse => {
  const products = excludedUids?.size ? allProducts.filter((product) => !excludedUids.has(product.uid)) : allProducts
  const tiers: { scope: PopularScope; products: ProductEncoded[] }[] = []
  if (dpt) {
    // département de l'annonce d'après son champ `dpt`, ou le code postal de son adresse quand il manque
    const code = normalizeDepartmentCode(dpt) ?? dpt
    const local = products.filter((product) => getProductDepartmentCode(product) === code)
    tiers.push({ scope: "dpt", products: local })
    const center = getDepartmentCenter(dpt) || getBarycenter(local)
    if (center) {
      tiers.push({ scope: "near", products: products.filter(isNear(center)) })
    }
  } else if (ll) {
    tiers.push({ scope: "near", products: products.filter(isNear(ll)) })
  }
  tiers.push({ scope: "france", products })

  const seen = new Set<string>()
  const perProducer = new Map<string, number>()
  const selection: ProductEncoded[] = []
  let scope: PopularScope | null = null
  for (const tier of tiers) {
    for (const product of [...tier.products].sort(byViews)) {
      if (selection.length >= limit) {
        break
      }
      if (seen.has(product.objectID)) {
        continue
      }
      const count = perProducer.get(product.uid) ?? 0
      if (count >= maxPerProducer) {
        continue
      }
      seen.add(product.objectID)
      perProducer.set(product.uid, count + 1)
      selection.push(product)
      scope = tier.scope
    }
  }
  return {
    scope: scope || "france",
    products: selection.map(toPublic),
  }
}
