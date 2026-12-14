import { getProductDepartmentCode, normalizeDepartmentCode } from "src/constants/regions"
import { productsIndex } from "src/helpers-api/algolia"
import { firestore, getObject } from "src/helpers-api/firebase"
import type { Product } from "src/types/model"

// Département d'une annonce d'après sa position sur la carte : la commune qui contient le point, selon l'API Géo de
// l'État (https://geo.api.gouv.fr, gratuite, sans clé). Null hors de France, ou si le service ne répond pas à temps :
// l'enregistrement d'une annonce ne doit jamais échouer à cause de lui.

const GEO_API_URL = "https://geo.api.gouv.fr/communes"
const GEO_API_TIMEOUT = 5000 // ms

type LatLng = { lat: number; lng: number }

export const getDepartmentFromPosition = async (position?: LatLng | null): Promise<string | null> => {
  if (!position || !Number.isFinite(position.lat) || !Number.isFinite(position.lng)) {
    return null
  }
  const url = `${GEO_API_URL}?lat=${position.lat}&lon=${position.lng}&fields=codeDepartement&format=json`
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(GEO_API_TIMEOUT) })
    if (!response.ok) {
      return null
    }
    const communes = (await response.json()) as { codeDepartement?: string }[]
    return normalizeDepartmentCode(Array.isArray(communes) ? communes[0]?.codeDepartement : null)
  } catch {
    return null
  }
}

// Rattrapage des annonces en ligne sans département connu (ni champ `dpt`, ni code postal dans l'adresse) : il est
// cherché d'après leur position puis enregistré, dans Firestore et dans l'index de recherche. Une annonce à la fois,
// pour ménager le service. Renvoie le nombre d'annonces complétées.
export const fillMissingDepartments = async (): Promise<number> => {
  const snapshot = await firestore.collection("products").where("expires", ">", new Date()).get()
  let filled = 0
  for (const doc of snapshot.docs) {
    const product = getObject<Product>(doc)
    if (!product || getProductDepartmentCode(product)) {
      continue
    }
    const dpt = await getDepartmentFromPosition(product._geoloc)
    if (!dpt) {
      continue
    }
    await Promise.all([doc.ref.update({ dpt }), productsIndex.partialUpdateObject({ objectID: doc.id, dpt })])
    filled++
  }
  return filled
}
