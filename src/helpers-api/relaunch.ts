import { createHmac, timingSafeEqual } from "crypto"
import { getSigningSecret } from "src/helpers-api/newsletter"
import { getSiteUrl } from "src/helpers/url"

// Lien de remise en ligne d'une annonce, depuis un e-mail aux producteurs : signé sur l'envoi (e) et l'annonce (p),
// il prolonge l'annonce sans connexion, de l'une des durées proposées (d).

export const createRelaunchToken = (emailId: string, productId: string) =>
  createHmac("sha256", getSigningSecret()).update(`relaunch:${emailId}:${productId}`).digest("hex").slice(0, 32)

export const verifyRelaunchToken = (emailId: string, productId: string, token: string) => {
  if (!emailId || !productId || !token) {
    return false
  }
  const expected = Buffer.from(createRelaunchToken(emailId, productId), "utf8")
  const provided = Buffer.from(token, "utf8")
  if (expected.length !== provided.length) {
    return false
  }
  return timingSafeEqual(expected, provided)
}

export const getRelaunchUrl = (emailId: string, productId: string, days?: number) => {
  const params = new URLSearchParams({ e: emailId, p: productId })
  if (days) {
    params.set("d", String(days))
  }
  params.set("t", createRelaunchToken(emailId, productId))
  return `${getSiteUrl()}/remise-en-ligne?${params.toString()}`
}
