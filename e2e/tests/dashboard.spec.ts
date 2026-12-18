import { expect, type Page, test } from "@playwright/test"

import { hasAccounts } from "../helpers/config"
import { login, openUserMenu } from "../helpers/auth"

// Tableau de bord des administrateurs : un compte non administrateur n'y a pas accès (pas d'entrée de
// menu, redirection vers l'accueil, chiffres refusés). Pas de compte administrateur de test : les chiffres
// eux-mêmes se vérifient dans l'Aperçu.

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

test.describe("Tableau de bord", () => {
  test.beforeEach(() => {
    test.skip(!hasAccounts(), "Comptes de test absents (TEST_BUYER_*/TEST_PRODUCER_* non renseignés)")
  })

  test("un compte non administrateur n'a pas accès au tableau de bord", async ({ page }) => {
    await login(page, "buyer")
    await openUserMenu(page)
    await expect(page.getByRole("link", { name: "Tableau de bord" })).toHaveCount(0)
    await page.goto("/tableau-de-bord")
    await expect(page).toHaveURL(/\/$/)
  })

  test("les chiffres du tableau de bord sont refusés à un compte non administrateur", async ({ page, request }) => {
    const anonymous = await request.get("/api/dashboard")
    expect(anonymous.status()).toBe(403)
    await login(page, "buyer")
    const token = await getIdToken(page)
    const response = await request.get("/api/dashboard", { headers: { "X-Token": token } })
    expect(response.status()).toBe(403)
  })

  test("le raccourcissement des annonces de plus de 1000 jours est refusé à un compte non administrateur", async ({
    page,
    request,
  }) => {
    const anonymous = await request.post("/api/shorten-publications", { data: {} })
    expect(anonymous.status()).toBe(403)
    await login(page, "buyer")
    const token = await getIdToken(page)
    const response = await request.post("/api/shorten-publications", { headers: { "X-Token": token }, data: {} })
    expect(response.status()).toBe(403)
  })

  test("les exemples d'e-mails de relance sont refusés à un compte non administrateur", async ({ page, request }) => {
    await login(page, "producer")
    const token = await getIdToken(page)
    const response = await request.post("/api/relaunch-sample", {
      headers: { "X-Token": token },
      data: { type: "report" },
    })
    expect(response.status()).toBe(403)
  })
})
