import { expect, type Page, test } from "@playwright/test"

import { hasAccounts } from "../helpers/config"
import { login, openUserMenu } from "../helpers/auth"

// Harmonisation des tags (page temporaire des administrateurs) : un compte non administrateur n'y a pas
// accès (pas d'entrée de menu, redirection vers l'accueil, lecture et alignement refusés). Pas de compte
// administrateur de test : la relecture et l'alignement se vérifient dans l'Aperçu.

// Jeton d'identification Firebase de l'utilisateur connecté, lu dans la persistance IndexedDB du SDK
const getIdToken = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<string>((resolve, reject) => {
        const open = indexedDB.open("firebaseLocalStorageDb")
        open.onerror = () => reject(open.error)
        open.onsuccess = () => {
          const request = open.result.transaction("firebaseLocalStorage").objectStore("firebaseLocalStorage").getAll()
          request.onerror = () => reject(request.error)
          request.onsuccess = () => {
            const entry = request.result.find(
              (item: { value?: { stsTokenManager?: { accessToken?: string } } }) =>
                item.value?.stsTokenManager?.accessToken,
            )
            return entry
              ? resolve(entry.value.stsTokenManager.accessToken)
              : reject(new Error("Jeton Firebase introuvable"))
          }
        }
      }),
  )

test.describe("Harmonisation des tags", () => {
  test.beforeEach(() => {
    test.skip(!hasAccounts(), "Comptes de test absents (TEST_BUYER_*/TEST_PRODUCER_* non renseignés)")
  })

  test("un compte non administrateur n'a pas accès à la page", async ({ page }) => {
    await login(page, "buyer")
    await openUserMenu(page)
    await expect(page.getByRole("link", { name: "Harmonisation des tags" })).toHaveCount(0)
    await page.goto("/harmonisation-tags")
    await expect(page).toHaveURL(/\/$/)
  })

  test("la lecture et l'alignement sont refusés à un non administrateur", async ({ page, request }) => {
    expect((await request.get("/api/tags-harmonisation")).status()).toBe(403)
    expect((await request.post("/api/tags-harmonisation", { data: { decisions: [] } })).status()).toBe(403)
    await login(page, "producer")
    const token = await getIdToken(page)
    const headers = { "X-Token": token }
    expect((await request.get("/api/tags-harmonisation", { headers })).status()).toBe(403)
    const post = await request.post("/api/tags-harmonisation", { headers, data: { decisions: [] } })
    expect(post.status()).toBe(403)
  })
})
