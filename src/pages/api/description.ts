import { Option, Schema as Sc } from "effect"
import type { NextApiRequest, NextApiResponse } from "next"
import { UNIT_LABELS, USER_ROLE } from "src/constants"
import { badRequest } from "src/helpers-api"
import { AiFailure, chatCompletion, ChatMessage } from "src/helpers-api/ai"
import { firestore, getObject, getToken } from "src/helpers-api/firebase"
import type { Producer, Product, Unit } from "src/types/model"

export const MAX_DESCRIPTION_LENGTH = 4000
export const MAX_SUGGESTIONS = 3
// Photo confiée à l'IA (data URL) : au-delà, elle est ignorée et la proposition se fait sur le texte seul
const MAX_PHOTO_BYTES = 3 * 1024 * 1024
const PHOTO_DATA_URL = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/

// La photo choisie (réduite dans le navigateur) arrive en data URL : le corps dépasse la limite par défaut (1 Mo)
export const config = { api: { bodyParser: { sizeLimit: "4mb" } } }

export interface DescriptionPayload {
  title?: string
  description: string
  quantity?: string | number
  unit?: string
  price?: string | number
  tags?: string[]
  // photo choisie dans le formulaire, en data URL
  photo?: string
  // annonce modifiée : sa photo enregistrée, faute de nouvelle photo
  productId?: string
}

// Seules ces informations du profil sont confiées à l'IA : ni téléphone, ni e-mail, ni SIRET
export type ProducerProfile = Pick<Producer, "name" | "address" | "description">

export type DescriptionResponse =
  { ok: true; description: string; suggestions: string[] } | { ok: false; reason: AiFailure | "empty" }

const AiOutput = Sc.Struct({
  description: Sc.String,
  suggestions: Sc.optional(Sc.Array(Sc.String)),
})

const SYSTEM_PROMPT = `Tu aides des producteurs locaux à rédiger la description de leurs petites annonces alimentaires.
On te donne la description écrite par le producteur, les autres informations de l'annonce, la présentation du producteur et parfois la photo de l'annonce.
1. Corrige l'orthographe, la grammaire et la ponctuation, et rends le texte plus clair, chaleureux et attrayant pour des acheteurs, en français, dans un ton simple et sincère.
2. N'invente AUCUNE information : n'ajoute ni qualité, ni mode de culture, ni label, ni provenance, ni date, ni horaire, ni prix, ni quantité qui ne figure pas dans les informations fournies. Tu peux reprendre le titre, la quantité, le prix, les mots-clés et ce que dit le producteur de lui-même dans sa présentation, quand cela concerne ce produit.
3. Photo : elle sert avant tout à inspirer la description, pour faire voir le produit à l'acheteur (couleur, aspect, emballage, présentation). Ne reprends jamais ce qui est écrit sur la photo (étiquette, nom de domaine, mention, logo ou label) : seul le texte du producteur fait foi. N'en déduis jamais une qualité, une origine, une fraîcheur, un mode de culture ni un label. Le nombre d'objets visibles, leur taille et la mise en scène ne disent rien de la quantité vendue.
4. N'écris dans la description aucune coordonnée : ni numéro de téléphone, ni adresse e-mail, ni numéro SIRET ; elles s'affichent déjà à part sur l'annonce.
5. Garde le sens et les informations pratiques du producteur. Pas d'emoji, pas de markdown, pas de majuscules à outrance. ${MAX_DESCRIPTION_LENGTH} caractères au plus.
6. Propose au plus ${MAX_SUGGESTIONS} idées courtes d'informations que le producteur pourrait ajouter lui-même s'il le souhaite, seulement celles qui manquent et que seule la description peut donner (par exemple le goût, l'usage, la conservation, une idée de recette, l'histoire du produit). Ne conseille jamais d'ajouter ce que l'annonce affiche déjà ailleurs : les autres produits du producteur (montrés sous l'annonce), le téléphone, l'e-mail, l'adresse de vente, le prix, la quantité, les créneaux ou horaires de retrait, les mots-clés, la mention « Bio ou agriculture raisonnée ». Seulement si la photo montre clairement un autre produit que celui de l'annonce (par exemple des poires pour des pommes, du jus pour du cidre), la première idée le signale avec prudence, sans le mot « Attention », par exemple : « La photo semble montrer des poires alors que la description parle de pommes : vérifiez qu'il s'agit de la bonne photo. » Jamais de remarque sur le nombre d'objets, la taille, la variété ou la mise en scène.
Réponds uniquement avec un objet JSON de la forme {"description": "...", "suggestions": ["...", "..."]}.`

const toText = (value: unknown) => (value === undefined || value === null ? "" : String(value).trim())

export const buildUserMessage = (payload: DescriptionPayload, producer?: ProducerProfile | null) => {
  const lines: string[] = []
  const profile = producer
    ? [
        ["Nom de la ferme ou de l'entreprise", toText(producer.name)],
        ["Adresse", toText(producer.address)],
        ["Présentation", toText(producer.description)],
      ].filter(([, value]) => value)
    : []
  if (profile.length) {
    lines.push("Producteur :", ...profile.map(([label, value]) => `${label} : ${value}`), "", "Annonce :")
  }
  const title = toText(payload.title)
  if (title) {
    lines.push(`Titre : ${title}`)
  }
  const quantity = toText(payload.quantity)
  if (quantity) {
    const unit = toText(payload.unit)
    lines.push(`Quantité : ${quantity}${unit in UNIT_LABELS ? " " + UNIT_LABELS[unit as Unit] : ""}`)
  }
  const price = toText(payload.price)
  if (price) {
    lines.push(`Prix total : ${price} euros`)
  }
  const tags = Array.isArray(payload.tags) ? payload.tags.map(toText).filter(Boolean) : []
  if (tags.length) {
    lines.push(`Mots-clés : ${tags.join(", ")}`)
  }
  lines.push("", "Description du producteur :", toText(payload.description))
  return lines.join("\n")
}

// Lit la réponse de l'IA : un objet JSON, éventuellement entouré de texte ou d'un bloc de code
export const parseAiOutput = (content: string): { description: string; suggestions: string[] } | null => {
  const start = content.indexOf("{")
  const end = content.lastIndexOf("}")
  if (start < 0 || end <= start) {
    return null
  }
  let json: unknown
  try {
    json = JSON.parse(content.slice(start, end + 1))
  } catch {
    return null
  }
  const decoded = Sc.decodeUnknownOption(AiOutput)(json)
  if (Option.isNone(decoded)) {
    return null
  }
  const description = decoded.value.description.trim().slice(0, MAX_DESCRIPTION_LENGTH)
  if (!description) {
    return null
  }
  const suggestions = (decoded.value.suggestions || [])
    .map((suggestion) => suggestion.trim())
    .filter(Boolean)
    .slice(0, MAX_SUGGESTIONS)
  return { description, suggestions }
}

export const buildMessages = (text: string, photo: string | null): ChatMessage[] => [
  { role: "system", content: SYSTEM_PROMPT },
  {
    role: "user",
    content: photo
      ? [
          { type: "text", text: text + "\n\nLa photo de l'annonce est jointe." },
          { type: "image_url", image_url: { url: photo } },
        ]
      : text,
  },
]

export const isPhotoDataUrl = (value: unknown): value is string =>
  typeof value === "string" && value.length <= (MAX_PHOTO_BYTES * 4) / 3 + 64 && PHOTO_DATA_URL.test(value)

// Photo enregistrée d'une annonce du producteur connecté, en data URL ; null si l'annonce n'est pas la sienne, si
// elle n'a pas de photo ou si celle-ci ne se télécharge pas
const getProductPhoto = async (productId: unknown, uid: string): Promise<string | null> => {
  if (typeof productId !== "string" || !productId || productId.includes("/")) {
    return null
  }
  try {
    const product = getObject<Product>(await firestore.collection("products").doc(productId).get())
    if (!product || product.uid !== uid || !product.photo) {
      return null
    }
    const response = await fetch(product.photo)
    const type = (response.headers.get("content-type") || "image/jpeg").split(";")[0].trim()
    if (!response.ok || !["image/jpeg", "image/png", "image/webp"].includes(type)) {
      return null
    }
    const buffer = Buffer.from(await response.arrayBuffer())
    if (buffer.length > MAX_PHOTO_BYTES) {
      return null
    }
    return `data:${type};base64,${buffer.toString("base64")}`
  } catch (error) {
    console.error("IA : photo de l'annonce illisible", error)
    return null
  }
}

const handler = async (req: NextApiRequest, res: NextApiResponse<DescriptionResponse | ApiResponse<any>>) => {
  if (req.method !== "POST") {
    return badRequest(res, 405)
  }

  const token = await getToken(req)
  if (!token) {
    return badRequest(res, 403)
  }
  const producer = getObject<Producer>(await firestore.collection("users").doc(token.uid).get())
  if (!producer || producer.role !== USER_ROLE.PRODUCER) {
    return badRequest(res, 403)
  }

  const payload = (req.body || {}) as DescriptionPayload
  const description = toText(payload.description)
  if (!description) {
    return res.status(200).json({ ok: false, reason: "empty" })
  }

  const text = buildUserMessage(
    { ...payload, description: description.slice(0, 2 * MAX_DESCRIPTION_LENGTH) },
    { name: producer.name, address: producer.address, description: producer.description },
  )
  const photo = isPhotoDataUrl(payload.photo) ? payload.photo : await getProductPhoto(payload.productId, token.uid)

  const ask = (image: string | null) => chatCompletion(buildMessages(text, image), { json: true })
  let result = await ask(photo)
  // IA qui ne lit pas les images : la proposition se fait sur le texte seul, sans rien dire au producteur
  if (!result.ok && photo && result.imageRejected) {
    result = await ask(null)
  }
  if (!result.ok) {
    return res.status(200).json({ ok: false, reason: result.reason })
  }

  const output = parseAiOutput(result.content)
  if (!output) {
    return res.status(200).json({ ok: false, reason: "error" })
  }
  return res.status(200).json({ ok: true, ...output })
}

export default handler
