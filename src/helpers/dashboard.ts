// Listes du tableau de bord : seuls les producteurs actifs sont listés, les premiers d'abord ; les annonces se
// filtrent par statut et se trient sur chaque colonne.
import type { DashboardProduct, DashboardProductStatus, DashboardRelaunchProducer } from "src/models/Dashboard"

export type RelaunchSortColumn = "name" | "received" | "clicked" | "republished" | "lastRepublished"

// Tri des producteurs relancés ; à égalité, l'ordre reçu (les moins réactifs d'abord) est conservé. Sans remise en
// ligne, la date reste en fin de liste, quel que soit le sens.
export const sortRelaunchProducers = (
  producers: DashboardRelaunchProducer[],
  column: RelaunchSortColumn,
  direction: SortDirection,
): DashboardRelaunchProducer[] => {
  const sign = direction === "asc" ? 1 : -1
  return [...producers].sort((a, b) => {
    if (column === "name") {
      return sign * a.name.localeCompare(b.name, "fr")
    }
    const left = a[column]
    const right = b[column]
    if (left == null || right == null) {
      return left == null ? (right == null ? 0 : 1) : -1
    }
    return sign * (left - right)
  })
}

// Part des annonces proposées qui ont été remises en ligne, en pourcentage entier
export const formatRate = (part: number, total: number) => (total ? `${Math.round((part / total) * 100)} %` : "–")

export const DASHBOARD_LIST_SIZE = 10
export const DASHBOARD_PRODUCTS_SIZE = 20

// Sépare les éléments actifs (ordre reçu conservé) et compte les autres
export const splitActive = <T>(items: T[], isActive: (item: T) => boolean): { active: T[]; inactive: number } => {
  const active = items.filter(isActive)
  return { active, inactive: items.length - active.length }
}

export type ProductStatusFilter = DashboardProductStatus | "all"

export const filterProducts = (products: DashboardProduct[], status: ProductStatusFilter) =>
  status === "all" ? products : products.filter((product) => product.status === status)

export const countByStatus = (products: DashboardProduct[]): Record<ProductStatusFilter, number> => {
  const counts: Record<ProductStatusFilter, number> = { all: products.length, online: 0, expired: 0, disabled: 0 }
  for (const product of products) {
    counts[product.status] += 1
  }
  return counts
}

export type ProductSortColumn =
  "title" | "producer" | "status" | "created" | "updated" | "disabled" | "published" | "expires" | "remaining" | "views"
export type SortDirection = "asc" | "desc"

const STATUS_ORDER: Record<DashboardProductStatus, number> = { online: 0, expired: 1, disabled: 2 }

// Valeur triée d'une colonne de dates (dont la fin de publication, quel que soit le statut) ; pour les jours
// restants, la fin de publication des seules annonces en ligne
const getSortDate = (
  product: DashboardProduct,
  column: "updated" | "disabled" | "published" | "expires" | "remaining",
) => (column === "remaining" ? (product.status === "online" ? product.expires : null) : product[column])

// Tri stable sur une colonne ; les dates absentes (et les annonces hors ligne pour les jours restants) restent en
// fin de liste, quel que soit le sens
export const sortProducts = (
  products: DashboardProduct[],
  column: ProductSortColumn,
  direction: SortDirection,
): DashboardProduct[] => {
  const sign = direction === "asc" ? 1 : -1
  return [...products].sort((a, b) => {
    switch (column) {
      case "title":
      case "producer":
        return sign * a[column].localeCompare(b[column], "fr")
      case "status":
        return sign * (STATUS_ORDER[a.status] - STATUS_ORDER[b.status])
      case "views":
      case "created":
        return sign * (a[column] - b[column])
      default: {
        const left = getSortDate(a, column)
        const right = getSortDate(b, column)
        if (left == null || right == null) {
          return left == null ? (right == null ? 0 : 1) : -1
        }
        return sign * (left - right)
      }
    }
  })
}
