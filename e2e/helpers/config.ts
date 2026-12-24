// Constantes et comptes de test. Les identifiants transitent uniquement par les variables
// d'environnement (e2e/.env localement, secrets GitHub en CI) : jamais en clair dans le dépôt.

// Une annonce par run (E2E_RUN_ID, posé par playwright.config.ts) : un run de GitHub et un run de Kedalia lancés en même
// temps ont chacun la leur.
export const TEST_PRODUCT_TITLE = `[Test E2E ${process.env.E2E_RUN_ID}] Panier de légumes de saison`

// L'annonce d'un run dont le titre a plus de deux heures : il est fini ou tué, elle peut être supprimée.
export const isStaleTestTitle = (title: string, now = Date.now()) => {
  const minute = title.match(/^\[Test E2E (\d+)-[^\]]+\]/)?.[1]
  return minute !== undefined && now / 60_000 - Number(minute) > 120
}

export const TEST_PRODUCT_DESCRIPTION = "Panier de légumes de saison récolté du jour, réservable en ligne [test E2E]"
export const TEST_PRODUCT_PRICE = "25"

export type Role = "buyer" | "producer"

const buyer = { email: process.env.TEST_BUYER_EMAIL || "", password: process.env.TEST_BUYER_PASSWORD || "" }
const producer = { email: process.env.TEST_PRODUCER_EMAIL || "", password: process.env.TEST_PRODUCER_PASSWORD || "" }

export const ACCOUNTS: Record<Role, { email: string; password: string }> = { buyer, producer }

export function hasAccounts(): boolean {
  return Object.keys(ACCOUNTS).every((role) => {
    const account = ACCOUNTS[role as Role]
    return account.email !== "" && account.password !== ""
  })
}
