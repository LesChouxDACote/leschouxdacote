// Client IA de l'application : chat completions au format OpenAI sur AI_BASE_URL, avec AI_API_KEY et le modèle
// AI_MODEL. Kedalia renseigne les trois quand un administrateur de l'organisation active l'IA de l'application ;
// sans elles, l'IA est « désactivée » (jamais d'adresse de fournisseur ni de nom de modèle en dur).

// Contenu multimodal au format OpenAI : du texte et, pour un modèle qui lit les images, une image (URL ou data URL)
export type ContentPart = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } }

export interface ChatMessage {
  role: "system" | "user" | "assistant"
  content: string | ContentPart[]
}

export type AiFailure = "disabled" | "quota" | "unavailable" | "refused" | "error"

export type AiResult =
  { ok: true; content: string } | { ok: false; reason: AiFailure; message?: string; imageRejected?: boolean }

interface ChatOptions {
  temperature?: number
  json?: boolean
}

const getConfig = () => {
  const baseUrl = process.env.AI_BASE_URL
  const apiKey = process.env.AI_API_KEY
  const model = process.env.AI_MODEL
  if (!baseUrl || !apiKey || !model) {
    return null
  }
  return { baseUrl: baseUrl.replace(/\/+$/, ""), apiKey, model }
}

// Classe une erreur d'après ce qu'elle dit, pas seulement d'après son code HTTP : un plafond mensuel atteint, un
// modèle indisponible et une requête refusée appellent des réponses différentes.
export const classifyError = (status: number, body: string): AiFailure => {
  const text = body.toLowerCase()
  if (/budget|quota|cap\b|limit.*(reach|exceed)|exceed|insufficient|billing|credit/.test(text)) {
    return "quota"
  }
  if (/model.*(not found|unavailable|not available|does not exist)|no such model|unknown model/.test(text)) {
    return "unavailable"
  }
  if (/content.?(policy|filter)|safety|moderation|refus|flagged/.test(text)) {
    return "refused"
  }
  if (status === 401 || status === 403) {
    return text ? "refused" : "disabled"
  }
  if (status === 402 || status === 429) {
    return "quota"
  }
  if (status === 404 || status === 503) {
    return "unavailable"
  }
  if (status === 400 || status === 422) {
    return "refused"
  }
  return "error"
}

// Le modèle refuse l'image elle-même (il ne lit pas les images, format non pris en charge) : ce n'est ni un plafond
// atteint ni un refus de contenu, l'appelant peut relancer sans l'image.
export const isImageRejection = (status: number, body: string): boolean => {
  if (status !== 400 && status !== 415 && status !== 422 && status !== 500) {
    return false
  }
  const text = body.toLowerCase()
  if (/budget|quota|insufficient|billing|credit|content.?(policy|filter)|safety|moderation|flagged/.test(text)) {
    return false
  }
  return /image|vision|multimodal|multi-modal|image_url|modalit/.test(text)
}

export const chatCompletion = async (messages: ChatMessage[], options: ChatOptions = {}): Promise<AiResult> => {
  const config = getConfig()
  if (!config) {
    return { ok: false, reason: "disabled" }
  }

  let response: Response
  try {
    response = await fetch(`${config.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: config.model,
        messages,
        temperature: options.temperature ?? 0.4,
        ...(options.json ? { response_format: { type: "json_object" } } : {}),
      }),
    })
  } catch (error) {
    return { ok: false, reason: "error", message: error instanceof Error ? error.message : String(error) }
  }

  const body = await response.text()
  if (!response.ok) {
    console.error(`IA : réponse ${response.status}`, body.slice(0, 500))
    return {
      ok: false,
      reason: classifyError(response.status, body),
      message: body.slice(0, 500),
      imageRejected: isImageRejection(response.status, body),
    }
  }

  try {
    const data = JSON.parse(body)
    const choice = data?.choices?.[0]
    if (choice?.finish_reason === "content_filter") {
      return { ok: false, reason: "refused" }
    }
    const content = choice?.message?.content
    if (typeof content !== "string" || !content.trim()) {
      return { ok: false, reason: "error", message: "Réponse vide" }
    }
    return { ok: true, content }
  } catch {
    return { ok: false, reason: "error", message: "Réponse illisible" }
  }
}
