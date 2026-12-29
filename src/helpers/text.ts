import type { ProductEncoded } from "src/models/Product"
import type { Unit } from "src/types/model"

interface FormattedUnit {
  singular: string
  plural: string
}

const UNITS: Partial<Record<Unit, FormattedUnit>> = {
  u: {
    singular: "pièce",
    plural: "pièces",
  },
  l: {
    singular: "litre",
    plural: "litres",
  },
}

const getUnit = (unit: Unit, quantity = 1) => {
  const fUnit = UNITS[unit]
  if (fUnit) {
    return quantity > 1 ? fUnit.plural : fUnit.singular
  }
  return unit
}

export const formatAmount = (cents?: number) => {
  if (cents == null) {
    return ""
  }
  return (cents / 100).toFixed(2).replace(/(\d{1,3})\.(\d+)/g, "$1,$2 €")
}

export const formatPricePerUnit = ({ price, quantity, unit }: Pick<ProductEncoded, "price" | "quantity" | "unit">) => {
  if (price == null || !quantity) {
    return ""
  }
  if (unit === "g") {
    price = price * 1000
  }
  return `${formatAmount(price / quantity)} / ${unit === "g" ? "kg" : getUnit(unit || "u")}`
}

export const formatQuantity = ({ unit, quantity }: ProductEncoded) => {
  if (!quantity) {
    return ""
  }
  return `${String(quantity).replace(".", ",")} ${getUnit(unit || "u", quantity)}`
}

export const formatPrice = ({ price }: ProductEncoded) => formatAmount(price)

export const formatPhone = (num?: string) => {
  if (!num) {
    return "N/C"
  }
  return num.replace(/^\+33(\d)(\d{2})(\d{2})(\d{2})(\d{2})$/, "0$1 $2 $3 $4 $5") // French numbers
}

export const getMapsLink = ({ address }: { address?: string }) =>
  `https://www.google.com/maps/search/${encodeURIComponent(address ?? "")}`

interface AddressParts {
  street?: string
  postalCode?: string
  city?: string
}

// « 12 rue des Lilas, 33000 Bordeaux, France » ou « Rue de la Pique, Najac, France » : rue, code postal et ville.
// Sans code postal, la ville n'est reconnue que devant « France » : une saisie libre n'en donne pas.
export const splitAddress = (address?: string | null): AddressParts => {
  const parts = (address ?? "")
    .split(",")
    // une saisie libre peut contenir des retours à la ligne
    .map((part) => part.replace(/\s+/g, " ").trim())
    .filter(Boolean)
  const french = parts[parts.length - 1]?.toLowerCase() === "france"
  if (french) {
    parts.pop()
  }

  const index = parts.findIndex((part) => /\b\d{5}\b/.test(part))
  if (index !== -1) {
    const [, before, postalCode, after] = parts[index].match(/^(.*?)\b(\d{5})\b(.*)$/) as RegExpMatchArray
    const street = [...parts.slice(0, index), before.trim()].filter(Boolean).join(", ")
    const city = after.replace(/\bcedex\b.*$/i, "").trim()
    return { street: street || undefined, postalCode, city: city || undefined }
  }

  const last = parts[parts.length - 1]
  if (!french || !last || /\d/.test(last)) {
    return {}
  }
  return { street: parts.slice(0, -1).join(", ") || undefined, city: last }
}

export const getCityFromAddress = (address?: string | null) => splitAddress(address).city

// « à Bordeaux », « au Havre », « aux Sables-d'Olonne »
export const atCity = (city: string) => {
  if (/^le /i.test(city)) {
    return `au ${city.slice(3)}`
  }
  if (/^les /i.test(city)) {
    return `aux ${city.slice(4)}`
  }
  return `à ${city}`
}

export const getAbsoluteUrl = (path: string) => `${location.protocol}//${location.host}/${path}`

export const ellipsis = (text?: string, max = 20) => {
  if (!text) {
    return ""
  }
  if (text.length > max) {
    return text.substr(0, max - 3) + "…"
  }
  return text
}

export const s = (num: number) => (num > 1 ? "s" : "")

const DESCRIPTION_MAX_LENGTH = 155

// Résumé pour les moteurs de recherche : l'accroche, puis le début de la description, coupé sur une fin de mot
export const getMetaDescription = (intro: string, text?: string | null) => {
  const full = `${intro}. ${(text ?? "").replace(/\s+/g, " ").trim()}`.trim()
  if (full.length <= DESCRIPTION_MAX_LENGTH) {
    return full
  }
  const cut = full.slice(0, DESCRIPTION_MAX_LENGTH - 1)
  const lastSpace = cut.lastIndexOf(" ")
  return `${(lastSpace > intro.length ? cut.slice(0, lastSpace) : cut).replace(/[\s,.;:!?-]+$/, "")}…`
}
