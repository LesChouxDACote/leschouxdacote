import { addDays } from "date-fns"
import { Effect as T, pipe } from "effect"
import { productsIndex } from "src/helpers-api/algolia"
import { firestore } from "src/helpers-api/firebase"
import { getMaxAdditionalDays } from "src/helpers/date"
import type { Product } from "src/types/model"

const getDate = (ts?: number | null) => (ts ? new Date(ts) : null)

// Ajoute `days` jours à la publication d'une annonce (à partir de sa fin si elle est en ligne, de maintenant sinon),
// dans Firestore et Algolia. Renvoie la nouvelle fin (ms), ou null quand la durée est invalide ou dépasse le
// maximum de publication. `product` est mis à jour en place.
export const extendProduct = async (
  product: Product,
  days: number | undefined,
  now = new Date(),
): Promise<number | null> => {
  const maxAdditionalDays = getMaxAdditionalDays(product.expires, now.getTime())
  if (!days || !Number.isInteger(days) || days < 1 || days > maxAdditionalDays) {
    return null
  }
  const online = product.expires != null && product.expires > now.getTime()
  const expires = addDays(product.expires && online ? product.expires : now, days)
  const published = online ? getDate(product.published) : now
  product.updated = now.getTime()
  product.published = published && published.getTime()
  product.expires = expires.getTime()

  await pipe(
    T.tryPromise({
      try: () =>
        Promise.all([
          firestore.collection("products").doc(product.objectID).update({
            updated: now,
            published,
            expires,
            disabled: null,
          }),
          productsIndex.saveObject(product),
        ]),
      catch: (error) => (error instanceof Error ? error.message : String(error)),
    }),
    T.tapError(T.logError),
    T.runPromise,
  )

  return product.expires
}
