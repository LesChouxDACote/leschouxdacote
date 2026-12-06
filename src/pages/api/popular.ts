import type { NextApiRequest, NextApiResponse } from "next"
import { badRequest } from "src/helpers-api"
import { firestore, getObject } from "src/helpers-api/firebase"
import { getPopularProducts, parseLatLng, type PopularResponse } from "src/helpers-api/popular"
import type { ProductEncoded } from "src/models/Product"

// GET /api/popular?dpt=31 ou ?ll=lat,lng : les 10 annonces en ligne les plus vues (page d'accueil),
// au plus 2 par producteur ; les annonces des comptes administrateurs sont exclues.
// Public : aucune donnée de contact n'est renvoyée.
const handler = async (req: NextApiRequest, res: NextApiResponse<PopularResponse | ApiResponse<never>>) => {
  if (req.method !== "GET") {
    return badRequest(res)
  }
  const { dpt, ll } = req.query
  const [snapshot, adminsSnapshot] = await Promise.all([
    firestore.collection("products").where("expires", ">", new Date()).get(),
    firestore.collection("users").where("isAdmin", "==", true).get(),
  ])
  const products = snapshot.docs.map((doc) => getObject(doc) as ProductEncoded)
  const excludedUids = new Set(adminsSnapshot.docs.map((doc) => doc.id))

  res.setHeader("Cache-Control", "s-maxage=300, stale-while-revalidate=3600")
  res.status(200).json(
    getPopularProducts(products, {
      dpt: typeof dpt === "string" && dpt ? dpt : undefined,
      ll: typeof ll === "string" ? parseLatLng(ll) : undefined,
      excludedUids,
    }),
  )
}

export default handler
