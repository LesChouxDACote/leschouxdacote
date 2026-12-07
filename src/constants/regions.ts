// Régions et départements de France (menu des régions de la page d'accueil, pages « Producteurs locaux en … »).
// Coordonnées : préfecture de chaque département, pour une recherche « Où ? » centrée sur le département,
// comme quand Google Places renvoie un département (cf. SearchBar).

import { slugify } from "src/helpers/url"

export interface Department {
  code: string
  name: string
  lat: number
  lng: number
  // segment d'adresse de la page du département : nom sans accents puis code (« gironde-33 », « corse-du-sud-2a »)
  slug: string
}

// Produit alimentaire typique de la région, affiché devant son nom (emoji, nom du produit au survol)
export interface RegionProduct {
  emoji: string
  label: string
}

export interface Region {
  name: string
  product: RegionProduct
  departments: Department[]
}

const PRODUCTS: Record<string, RegionProduct> = {
  "Auvergne-Rhône-Alpes": { emoji: "🧀", label: "Fromages (saint-nectaire, reblochon)" },
  "Bourgogne-Franche-Comté": { emoji: "🐌", label: "Escargots de Bourgogne" },
  Bretagne: { emoji: "🥞", label: "Crêpes" },
  "Centre-Val de Loire": { emoji: "🥧", label: "Tarte Tatin" },
  Corse: { emoji: "🍊", label: "Clémentine de Corse" },
  "Grand Est": { emoji: "🥨", label: "Bretzel" },
  "Hauts-de-France": { emoji: "🍟", label: "Frites" },
  "Île-de-France": { emoji: "🥖", label: "Baguette" },
  Normandie: { emoji: "🍎", label: "Pommes" },
  "Nouvelle-Aquitaine": { emoji: "🦪", label: "Huîtres" },
  Occitanie: { emoji: "🍒", label: "Cerises de Céret" },
  "Pays de la Loire": { emoji: "🧂", label: "Sel de Guérande" },
  "Provence-Alpes-Côte d'Azur": { emoji: "🍋", label: "Citron de Menton" },
  "Outre-mer": { emoji: "🍍", label: "Ananas" },
}

const dpt = (code: string, name: string, lat: number, lng: number): Department => ({
  code,
  name,
  lat,
  lng,
  slug: slugify(`${name} ${code}`),
})

const REGION_LIST: Omit<Region, "product">[] = [
  {
    name: "Auvergne-Rhône-Alpes",
    departments: [
      dpt("01", "Ain", 46.205, 5.226),
      dpt("03", "Allier", 46.566, 3.333),
      dpt("07", "Ardèche", 44.735, 4.599),
      dpt("15", "Cantal", 44.926, 2.44),
      dpt("26", "Drôme", 44.933, 4.892),
      dpt("38", "Isère", 45.188, 5.724),
      dpt("42", "Loire", 45.44, 4.387),
      dpt("43", "Haute-Loire", 45.043, 3.885),
      dpt("63", "Puy-de-Dôme", 45.778, 3.087),
      dpt("69", "Rhône", 45.764, 4.836),
      dpt("73", "Savoie", 45.564, 5.918),
      dpt("74", "Haute-Savoie", 45.899, 6.129),
    ],
  },
  {
    name: "Bourgogne-Franche-Comté",
    departments: [
      dpt("21", "Côte-d'Or", 47.322, 5.041),
      dpt("25", "Doubs", 47.238, 6.024),
      dpt("39", "Jura", 46.674, 5.555),
      dpt("58", "Nièvre", 46.99, 3.159),
      dpt("70", "Haute-Saône", 47.62, 6.155),
      dpt("71", "Saône-et-Loire", 46.307, 4.828),
      dpt("89", "Yonne", 47.798, 3.567),
      dpt("90", "Territoire de Belfort", 47.638, 6.863),
    ],
  },
  {
    name: "Bretagne",
    departments: [
      dpt("22", "Côtes-d'Armor", 48.514, -2.765),
      dpt("29", "Finistère", 47.996, -4.102),
      dpt("35", "Ille-et-Vilaine", 48.117, -1.678),
      dpt("56", "Morbihan", 47.658, -2.76),
    ],
  },
  {
    name: "Centre-Val de Loire",
    departments: [
      dpt("18", "Cher", 47.081, 2.399),
      dpt("28", "Eure-et-Loir", 48.446, 1.489),
      dpt("36", "Indre", 46.811, 1.691),
      dpt("37", "Indre-et-Loire", 47.394, 0.685),
      dpt("41", "Loir-et-Cher", 47.586, 1.336),
      dpt("45", "Loiret", 47.903, 1.909),
    ],
  },
  {
    name: "Corse",
    departments: [dpt("2A", "Corse-du-Sud", 41.919, 8.739), dpt("2B", "Haute-Corse", 42.697, 9.451)],
  },
  {
    name: "Grand Est",
    departments: [
      dpt("08", "Ardennes", 49.773, 4.72),
      dpt("10", "Aube", 48.297, 4.074),
      dpt("51", "Marne", 48.957, 4.363),
      dpt("52", "Haute-Marne", 48.111, 5.139),
      dpt("54", "Meurthe-et-Moselle", 48.692, 6.184),
      dpt("55", "Meuse", 48.773, 5.161),
      dpt("57", "Moselle", 49.12, 6.176),
      dpt("67", "Bas-Rhin", 48.573, 7.752),
      dpt("68", "Haut-Rhin", 48.079, 7.358),
      dpt("88", "Vosges", 48.173, 6.45),
    ],
  },
  {
    name: "Hauts-de-France",
    departments: [
      dpt("02", "Aisne", 49.564, 3.62),
      dpt("59", "Nord", 50.629, 3.057),
      dpt("60", "Oise", 49.43, 2.081),
      dpt("62", "Pas-de-Calais", 50.291, 2.777),
      dpt("80", "Somme", 49.894, 2.296),
    ],
  },
  {
    name: "Île-de-France",
    departments: [
      dpt("75", "Paris", 48.857, 2.352),
      dpt("77", "Seine-et-Marne", 48.54, 2.659),
      dpt("78", "Yvelines", 48.804, 2.13),
      dpt("91", "Essonne", 48.629, 2.441),
      dpt("92", "Hauts-de-Seine", 48.892, 2.207),
      dpt("93", "Seine-Saint-Denis", 48.908, 2.44),
      dpt("94", "Val-de-Marne", 48.79, 2.455),
      dpt("95", "Val-d'Oise", 49.036, 2.076),
    ],
  },
  {
    name: "Normandie",
    departments: [
      dpt("14", "Calvados", 49.183, -0.371),
      dpt("27", "Eure", 49.027, 1.151),
      dpt("50", "Manche", 49.116, -1.091),
      dpt("61", "Orne", 48.432, 0.091),
      dpt("76", "Seine-Maritime", 49.443, 1.099),
    ],
  },
  {
    name: "Nouvelle-Aquitaine",
    departments: [
      dpt("16", "Charente", 45.649, 0.156),
      dpt("17", "Charente-Maritime", 46.16, -1.151),
      dpt("19", "Corrèze", 45.267, 1.772),
      dpt("23", "Creuse", 46.171, 1.871),
      dpt("24", "Dordogne", 45.184, 0.721),
      dpt("33", "Gironde", 44.838, -0.579),
      dpt("40", "Landes", 43.89, -0.5),
      dpt("47", "Lot-et-Garonne", 44.203, 0.616),
      dpt("64", "Pyrénées-Atlantiques", 43.296, -0.37),
      dpt("79", "Deux-Sèvres", 46.324, -0.459),
      dpt("86", "Vienne", 46.58, 0.34),
      dpt("87", "Haute-Vienne", 45.834, 1.262),
    ],
  },
  {
    name: "Occitanie",
    departments: [
      dpt("09", "Ariège", 42.965, 1.607),
      dpt("11", "Aude", 43.213, 2.353),
      dpt("12", "Aveyron", 44.35, 2.575),
      dpt("30", "Gard", 43.837, 4.36),
      dpt("31", "Haute-Garonne", 43.605, 1.444),
      dpt("32", "Gers", 43.646, 0.586),
      dpt("34", "Hérault", 43.611, 3.877),
      dpt("46", "Lot", 44.448, 1.441),
      dpt("48", "Lozère", 44.518, 3.5),
      dpt("65", "Hautes-Pyrénées", 43.233, 0.078),
      dpt("66", "Pyrénées-Orientales", 42.699, 2.895),
      dpt("81", "Tarn", 43.929, 2.148),
      dpt("82", "Tarn-et-Garonne", 44.018, 1.355),
    ],
  },
  {
    name: "Pays de la Loire",
    departments: [
      dpt("44", "Loire-Atlantique", 47.218, -1.554),
      dpt("49", "Maine-et-Loire", 47.478, -0.563),
      dpt("53", "Mayenne", 48.073, -0.77),
      dpt("72", "Sarthe", 48.006, 0.199),
      dpt("85", "Vendée", 46.67, -1.426),
    ],
  },
  {
    name: "Provence-Alpes-Côte d'Azur",
    departments: [
      dpt("04", "Alpes-de-Haute-Provence", 44.092, 6.236),
      dpt("05", "Hautes-Alpes", 44.559, 6.079),
      dpt("06", "Alpes-Maritimes", 43.71, 7.262),
      dpt("13", "Bouches-du-Rhône", 43.296, 5.37),
      dpt("83", "Var", 43.124, 5.928),
      dpt("84", "Vaucluse", 43.949, 4.806),
    ],
  },
  {
    name: "Outre-mer",
    departments: [
      dpt("971", "Guadeloupe", 15.998, -61.726),
      dpt("972", "Martinique", 14.616, -61.059),
      dpt("973", "Guyane", 4.922, -52.313),
      dpt("974", "La Réunion", -20.882, 55.45),
      dpt("976", "Mayotte", -12.781, 45.228),
    ],
  },
]

export const REGIONS: Region[] = REGION_LIST.map((region) => ({ ...region, product: PRODUCTS[region.name] }))

// Centre (préfecture) d'un département. « 20 » (code postal corse, cf. getDptFromAddress) renvoie à Ajaccio ;
// un code inconnu (ex. « 97 », outre-mer réduit à deux chiffres) renvoie null.
export const getDepartmentCenter = (code: string): { lat: number; lng: number } | null => {
  const wanted = code === "20" ? "2A" : code
  for (const { departments } of REGIONS) {
    const department = departments.find((item) => item.code === wanted)
    if (department) {
      return { lat: department.lat, lng: department.lng }
    }
  }
  return null
}

export const DEPARTMENTS: Department[] = REGIONS.flatMap(({ departments }) => departments)

export const getDepartmentBySlug = (slug: string) => DEPARTMENTS.find((department) => department.slug === slug) ?? null

export const getDepartmentByCode = (code: string) => DEPARTMENTS.find((department) => department.code === code) ?? null

export const getDepartmentRegion = (code: string) =>
  REGIONS.find(({ departments }) => departments.some((department) => department.code === code)) ?? null

// Page « Producteurs locaux en … » d'un département
export const getDepartmentPath = ({ slug }: Pick<Department, "slug">) => `/producteurs-locaux/${slug}`

// Département d'une annonce : son champ `dpt`, enregistré en texte (« 01 », « 2A », « 974 ») ou, sur d'anciennes
// annonces, en nombre (1 pour l'Ain). Null si absent ou inconnu.
export const normalizeDepartmentCode = (value: string | number | null | undefined): string | null => {
  if (value == null) {
    return null
  }
  const text = String(value).trim().toUpperCase()
  const code = /^\d$/.test(text) ? `0${text}` : text
  return getDepartmentByCode(code) ? code : null
}

// Département d'une adresse française d'après son code postal : trois chiffres outre-mer (« 97400 » → « 974 »),
// 200xx-201xx en Corse-du-Sud, 202xx-206xx en Haute-Corse, sinon les deux premiers chiffres. Null si inconnu.
export const getDepartmentCodeFromAddress = (address?: string | null): string | null => {
  const postCode = address?.match(/\b\d{5}\b/)?.[0]
  if (!postCode) {
    return null
  }
  if (postCode.startsWith("97")) {
    return normalizeDepartmentCode(postCode.slice(0, 3))
  }
  if (postCode.startsWith("20")) {
    return Number(postCode.slice(0, 3)) <= 201 ? "2A" : "2B"
  }
  return normalizeDepartmentCode(postCode.slice(0, 2))
}

// Département d'une annonce : son champ `dpt` s'il est connu, sinon le code postal de son adresse (d'anciennes
// annonces ont un `dpt` absent ou « undefined », et les deux premiers chiffres ne disent ni la Corse ni l'outre-mer).
// Null si aucun des deux ne donne un département connu.
export const getProductDepartmentCode = ({
  dpt,
  address,
}: {
  dpt?: string | number | null
  address?: string | null
}): string | null => normalizeDepartmentCode(dpt) ?? getDepartmentCodeFromAddress(address)

// Recherche d'un département : même requête que SearchBar quand Google Places renvoie un département
// (type « dpt », rayon SEARCH_RADIUS.dpt appliqué par la page de recherche)
export const getDepartmentSearchQuery = ({ name, lat, lng }: Department): SearchQuery => ({
  where: name,
  type: "dpt",
  ll: `${lat},${lng}`,
  z: "8",
})
