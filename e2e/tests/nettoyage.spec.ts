import { test } from "@playwright/test"

import { login } from "../helpers/auth"
import { deleteTestProducts } from "../helpers/produit"

// Lancé après « publication » et « reservations », même en échec ou lancées seules : aucune annonce de test ne reste
// en ligne dans les données de dev.

test("aucune annonce de test ne reste en ligne", async ({ page }) => {
  test.skip(!process.env.TEST_PRODUCER_EMAIL, "Compte producteur de test absent")
  await login(page, "producer")
  await deleteTestProducts(page)
})
