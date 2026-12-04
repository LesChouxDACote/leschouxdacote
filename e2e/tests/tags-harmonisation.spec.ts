import { expect, test } from "@playwright/test"

import { hasAccounts } from "../helpers/config"
import { login, openUserMenu } from "../helpers/auth"

// Harmonisation des tags : la page temporaire des administrateurs a été retirée une fois l'alignement fait.
// Son adresse, sa route et son entrée de menu n'existent plus.

test.describe("Harmonisation des tags (retirée)", () => {
  test("l'ancienne page répond 404 « Page introuvable »", async ({ page }) => {
    const response = await page.goto("/harmonisation-tags")
    expect(response?.status()).toBe(404)
    await expect(page.getByText("Page introuvable")).toBeVisible()
  })

  test("la lecture et l'alignement n'existent plus", async ({ request }) => {
    expect((await request.get("/api/tags-harmonisation")).status()).toBe(404)
    expect((await request.post("/api/tags-harmonisation", { data: { decisions: [] } })).status()).toBe(404)
  })

  test("le menu du compte ne propose plus l'harmonisation", async ({ page }) => {
    test.skip(!hasAccounts(), "Comptes de test absents (TEST_BUYER_*/TEST_PRODUCER_* non renseignés)")
    await login(page, "producer")
    await openUserMenu(page)
    await expect(page.getByRole("link", { name: "Mon profil" }).first()).toBeVisible()
    await expect(page.getByRole("link", { name: "Harmonisation des tags" })).toHaveCount(0)
  })
})
