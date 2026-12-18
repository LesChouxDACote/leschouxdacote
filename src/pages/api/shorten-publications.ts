import type { NextApiRequest, NextApiResponse } from "next"
import { badRequest } from "src/helpers-api"
import { firestore, getObject, getToken } from "src/helpers-api/firebase"
import { shortenLongPublications } from "src/helpers-api/publication"
import type { ShortenPublicationsResponse } from "src/models/Dashboard"
import type { User } from "src/types/model"

// Bouton du tableau de bord (administrateurs) : ramène à SHORTENED_PUBLICATION_DAYS jours les annonces publiées pour
// plus de LONG_PUBLICATION_DAYS jours, dans Firestore et Algolia, sans prévenir les producteurs.
const handler = async (req: NextApiRequest, res: NextApiResponse<ShortenPublicationsResponse>) => {
  if (req.method !== "POST") {
    return badRequest(res)
  }
  const token = await (getToken(req) || Promise.resolve(null)).catch(() => null)
  if (!token) {
    return badRequest(res, 403)
  }
  const currentUser = getObject<User>(await firestore.collection("users").doc(token.uid).get())
  if (!currentUser?.isAdmin) {
    return badRequest(res, 403)
  }

  try {
    const shortened = await shortenLongPublications()
    return res.status(200).json({ ok: true, shortened })
  } catch (error) {
    console.error("shorten-publications: échec", error)
    return res.status(500).json({ ok: false })
  }
}

export default handler
