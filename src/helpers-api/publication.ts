import { addDays } from "date-fns"
import { Effect as T, pipe } from "effect"
import { productsIndex } from "src/helpers-api/algolia"
import { firestore, toMillis } from "src/helpers-api/firebase"
import { getMaxAdditionalDays, getShortenedExpires } from "src/helpers/date"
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

// Annonces à raccourcir parmi `docs`, avec leur nouvelle fin (ms). La fin enregistrée peut être un Timestamp, un
// nombre en ms (anciennes annonces) ou un objet { seconds } : toutes sont lues via toMillis.
export const getProductsToShorten = (
  docs: { id: string; expires: unknown }[],
  now: Date,
): { objectID: string; expires: number }[] =>
  docs.flatMap(({ id, expires }) => {
    const shortened = getShortenedExpires(toMillis(expires), now)
    return shortened ? [{ objectID: id, expires: shortened }] : []
  })

// Ramène à SHORTENED_PUBLICATION_DAYS jours les annonces publiées pour plus de LONG_PUBLICATION_DAYS jours (anciennes
// annonces d'avant la limite de MAX_PUBLICATION_DAYS), dans Firestore et Algolia, sans prévenir le producteur.
// Toute la collection est lue : un filtre Firestore sur `expires` ne compare qu'un seul type et manquerait les
// anciennes annonces dont la fin n'est pas un Timestamp. La fin réécrite redevient un Timestamp.
// Renvoie le nombre d'annonces raccourcies.
export const shortenLongPublications = async (now = new Date()): Promise<number> => {
  const snapshot = await firestore.collection("products").select("expires").get()
  const updates = getProductsToShorten(
    snapshot.docs.map((doc) => ({ id: doc.id, expires: doc.get("expires") })),
    now,
  )

  await Promise.all(
    updates.map(({ objectID, expires }) =>
      Promise.all([
        firestore
          .collection("products")
          .doc(objectID)
          .update({ updated: now, expires: new Date(expires) }),
        productsIndex.partialUpdateObject({ objectID, expires, updated: now.getTime() }),
      ]),
    ),
  )

  return updates.length
}
