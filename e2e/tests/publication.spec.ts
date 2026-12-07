import { expect, test, type Page } from "@playwright/test"

import { TEST_PRODUCT_TITLE } from "../helpers/config"
import { login } from "../helpers/auth"
import { acceptDialogs, expectAlertOnce } from "../helpers/dialogs"
import {
  addSlot,
  addSlotReservation,
  deleteTestProduct,
  fillProductForm,
  findTestProductId,
  getSlotCard,
  getTestProductCard,
  getTestProductViews,
  gotoMyProducts,
  openProductForm,
  SLOT_1,
  SLOT_2,
  SLOT_EARLY,
  SLOT_LATE,
  slotHours,
  submitProductForm,
  viewProduct,
} from "../helpers/produit"

// Parcours de publication (producteur) : création d'annonce avec créneau et réservation,
// modification, créneaux, garde de sortie, désactivation/réactivation. Les tests sont
// sérialisés : l'annonce de test créée ici est utilisée puis supprimée par « reservations ».

let productId: string | null = null

// L'annonce de test (adresse à Toulouse) figure sur la page de la Haute-Garonne. La page est régénérée au plus
// toutes les 60 s : on la recharge jusqu'à ce que l'annonce y soit.
const expectOnDepartmentPage = async (page: Page, id: string) => {
  await expect(async () => {
    await page.goto("/producteurs-locaux/haute-garonne-31")
    // l'adresse d'une annonce finit par son identifiant (« /annonce/titre-ville-identifiant »)
    await expect(page.locator(`a[href^='/annonce/'][href$='-${id}']`).first()).toBeVisible({ timeout: 2000 })
  }).toPass({ timeout: 180_000, intervals: [5_000, 15_000, 30_000] })
}

test.describe.serial("Publication d'annonce", () => {
  test.beforeEach(() => {
    test.skip(!process.env.TEST_PRODUCER_EMAIL, "Compte producteur de test absent")
  })

  test("nettoyage d'une éventuelle annonce de test précédente", async ({ page }) => {
    await login(page, "producer")
    await gotoMyProducts(page)
    // Auto-réparation : si une exécution précédente a échoué avant la suppression, l'annonce
    // de test est encore là — on la supprime pour repartir d'un état propre.
    const existing = getTestProductCard(page)
    await existing.waitFor({ timeout: 10000 }).catch(() => undefined)
    if ((await existing.count()) > 0) {
      await deleteTestProduct(page)
    }
  })

  test("création d'une annonce avec créneau et réservation", async ({ page }) => {
    const messages = acceptDialogs(page)
    await login(page, "producer")
    await openProductForm(page)
    await fillProductForm(page)
    await addSlot(page, SLOT_1)
    await addSlotReservation(page, SLOT_1, {
      totalQuantity: "10",
      maxQuantityPerPerson: "2",
      instructions: "Merci de venir avec un sac de récupération.",
    })
    await submitProductForm(page)
    expectAlertOnce(messages, "Votre annonce a bien été créée")
    await gotoMyProducts(page)
    const card = getTestProductCard(page)
    await card.waitFor()
    await expect(card.getByText("Annonce en ligne")).toBeVisible()
    await expect(card.getByText(slotHours(SLOT_1), { exact: false })).toBeVisible()
    productId = await findTestProductId(page)
  })

  test("l'annonce créée est visible publiquement", async ({ page }) => {
    test.skip(!productId, "Annonce de test non créée")
    await page.goto(`/annonce/${productId}`)
    await expect(page.getByRole("heading", { name: TEST_PRODUCT_TITLE, exact: true })).toBeVisible()
    // Les créneaux n'apparaissent qu'après hydratation (créneaux à venir).
    await expect(page.getByRole("heading", { name: "Créneaux de retrait" })).toBeVisible({ timeout: 20000 })
    await expect(page.getByText(`${SLOT_1.start.replace(":", "h")} – ${SLOT_1.end.replace(":", "h")}`)).toBeVisible()
    // La section de réservation n'apparaît qu'après hydratation (créneaux à venir).
    await expect(page.getByRole("button", { name: "Réserver" })).toBeVisible({ timeout: 20000 })
  })

  test("l'annonce créée est sur la page de son département", async ({ page }) => {
    test.skip(!productId, "Annonce de test non créée")
    test.setTimeout(240_000)
    await expectOnDepartmentPage(page, productId as string)
  })

  test("une visite anonyme compte une vue, pas celle du producteur", async ({ page, browser }) => {
    test.skip(!productId, "Annonce de test non créée")
    const id = productId as string
    await login(page, "producer")
    await gotoMyProducts(page)
    const before = await getTestProductViews(page)
    // Visiteur anonyme arrivé par un lien direct : sa vue est comptée
    const visitor = await browser.newPage()
    await viewProduct(visitor, id)
    await visitor.close()
    await gotoMyProducts(page)
    expect(await getTestProductViews(page)).toBe(before + 1)
    // Le producteur connecté sur sa propre annonce : le chiffre ne bouge pas
    await viewProduct(page, id)
    await gotoMyProducts(page)
    expect(await getTestProductViews(page)).toBe(before + 1)
  })

  test("modification de l'annonce", async ({ page }) => {
    test.skip(!productId, "Annonce de test non créée")
    const messages = acceptDialogs(page)
    await login(page, "producer")
    await page.goto(`/compte/producteur/annonce/${productId}`)
    await expect(page.locator('input[name="title"]')).toHaveValue(TEST_PRODUCT_TITLE)
    await page.locator('input[name="price"]').fill("26")
    await submitProductForm(page)
    expectAlertOnce(messages, "Votre annonce a bien été modifiée")
    await expect(page).toHaveURL(/\/compte\/producteur\/annonces/)
  })

  test("l'annonce modifiée reste sur la page de son département", async ({ page }) => {
    test.skip(!productId, "Annonce de test non créée")
    test.setTimeout(240_000)
    await expectOnDepartmentPage(page, productId as string)
  })

  test("ajout puis suppression d'un créneau", async ({ page }) => {
    test.skip(!productId, "Annonce de test non créée")
    const messages = acceptDialogs(page)
    await login(page, "producer")
    await page.goto(`/compte/producteur/annonce/${productId}`)
    await addSlot(page, SLOT_2)
    await getSlotCard(page, SLOT_2).getByRole("button", { name: "Supprimer le créneau" }).click()
    await page.getByText(/Supprimer le créneau du/).waitFor()
    // Créneau sans client : pas d'avertissement
    await expect(page.getByText(/déjà réservé ce créneau/)).toHaveCount(0)
    await page.getByRole("button", { name: "Supprimer", exact: true }).click()
    await expect(getSlotCard(page, SLOT_2)).toHaveCount(0)
    // On enregistre pour ne pas déclencher la garde de sortie au test suivant.
    await submitProductForm(page)
    expectAlertOnce(messages, "Votre annonce a bien été modifiée")
  })

  test("les créneaux se rangent par date et un créneau incohérent est refusé", async ({ page }) => {
    test.skip(!productId, "Annonce de test non créée")
    await login(page, "producer")
    await page.goto(`/compte/producteur/annonce/${productId}`)
    await addSlot(page, SLOT_EARLY)
    // Ajouté après SLOT_1, SLOT_EARLY (plus proche) s'affiche avant lui
    const cards = page
      .locator("main .MuiPaper-root")
      .filter({ has: page.getByRole("button", { name: "Supprimer le créneau" }) })
    await expect(cards.first()).toContainText(slotHours(SLOT_EARLY))
    await expect(cards.nth(1)).toContainText(slotHours(SLOT_1))
    // Doublon et heure de fin avant l'heure de début : l'erreur s'affiche dans l'encadré, qui reste ouvert
    await page.getByRole("button", { name: "Ajouter un créneau" }).click()
    await page.getByLabel("Date *").fill(SLOT_1.date)
    await page.getByLabel("Heure début *").fill(SLOT_1.start)
    await page.getByLabel("Heure fin *").fill(SLOT_1.end)
    await page.getByRole("button", { name: "Ajouter", exact: true }).click()
    await expect(page.getByText("Ce créneau existe déjà.")).toBeVisible()
    await page.getByLabel("Heure fin *").fill("09:00")
    await page.getByRole("button", { name: "Ajouter", exact: true }).click()
    await expect(page.getByText("L'heure de début doit être avant l'heure de fin.")).toBeVisible()
    await expect(page.getByLabel("Date *")).toBeVisible()
  })

  test("un stock à 0 est signalé dans la carte et bloque l'enregistrement", async ({ page }) => {
    test.skip(!productId, "Annonce de test non créée")
    const messages = acceptDialogs(page)
    await login(page, "producer")
    await page.goto(`/compte/producteur/annonce/${productId}`)
    const card = getSlotCard(page, SLOT_1)
    await card.getByRole("button", { name: "Modifier le créneau" }).click()
    await card.getByLabel("Stock disponible *").fill("0")
    await expect(card.getByText("Indiquez un stock supérieur à 0.")).toBeVisible()
    await expect(card.getByText("Réglages à corriger")).toBeVisible()
    await submitProductForm(page)
    await expect(page.getByText(/Un créneau contient une réservation incomplète/)).toBeVisible()
    expect(messages).toHaveLength(0)
    // Stock corrigé : l'annonce s'enregistre et garde le stock d'origine
    await card.getByLabel("Stock disponible *").fill("10")
    await expect(card.getByText("Réservation ouverte · 0 / 10 réservés")).toBeVisible()
    await submitProductForm(page)
    expectAlertOnce(messages, "Votre annonce a bien été modifiée")
  })

  test("la garde empêche de quitter avec des modifications non enregistrées", async ({ page }) => {
    test.skip(!productId, "Annonce de test non créée")
    await login(page, "producer")
    await page.goto(`/compte/producteur/annonce/${productId}`)
    await page.locator('input[name="price"]').fill("27")
    await expect(page.getByText("Modifications non enregistrées")).toBeVisible()
    // Le bouton d'envoi reste à l'écran sans faire défiler la page, même en haut de celle-ci
    await page.evaluate(() => window.scrollTo(0, 0))
    await expect(page.getByRole("button", { name: "Enregistrer l'annonce" })).toBeInViewport()
    // Navigation par le logo du header : la modale de garde doit s'afficher.
    await page.locator("header a[href='/']").first().click()
    await expect(page.getByRole("heading", { name: "Modifications non enregistrées" })).toBeVisible()
    await page.getByRole("button", { name: "Quitter sans enregistrer" }).click()
    await expect(page).toHaveURL("/")
  })

  test("désactivation puis réactivation de l'annonce", async ({ page }) => {
    test.skip(!productId, "Annonce de test non créée")
    await login(page, "producer")
    await gotoMyProducts(page)
    const card = getTestProductCard(page)
    await card.waitFor()
    // Apostrophe typographique dans l'UI (’ et non ').
    await card.getByRole("button", { name: "Désactiver l’annonce" }).click()
    await page.getByText("Désactiver l’annonce ?", { exact: true }).waitFor()
    await page.getByRole("button", { name: "Valider" }).first().click()
    await expect(card.getByText("Annonce désactivée")).toBeVisible({ timeout: 20000 })
    // Le 1er du mois s'écrit « 1er novembre », les autres jours « 6 novembre »
    await expect(card.getByText(/^La publication a été désactivée le \d+(er)? \S+ \d{4} à \d{2}:\d{2}$/)).toBeVisible()
    await card.getByRole("button", { name: "Publier l’annonce" }).click()
    await page.getByText(/jour\(s\) supplémentaires/).waitFor()
    await page.locator('input[name="days"]').fill("1")
    await page.getByRole("button", { name: "Valider" }).first().click()
    await expect(card.getByText("Annonce en ligne")).toBeVisible({ timeout: 20000 })
    // Publiée pour 1 jour : « demain », et non « dans 1 jours »
    await expect(card.getByText(/La publication se termine le .* \(demain\)/)).toBeVisible()
  })

  test("ajout de jours de publication", async ({ page }) => {
    test.skip(!productId, "Annonce de test non créée")
    await login(page, "producer")
    await gotoMyProducts(page)
    const card = getTestProductCard(page)
    await card.waitFor()
    await card.getByRole("button", { name: "Ajouter des jours" }).click()
    await page.getByText(/jour\(s\) supplémentaires/).waitFor()
    const daysInput = page.locator('input[name="days"]')
    // Déjà publiée pour 1 jour : on ne peut ajouter au maximum que 364 jours (365 au total)
    await expect(daysInput).toHaveAttribute("max", "364")
    await daysInput.fill("364")
    await page.getByRole("button", { name: "Valider" }).first().click()
    await expect(card.getByText(/La publication se termine le .* \(dans 365 jours\)/)).toBeVisible({ timeout: 20000 })
    // À 365 jours : la modale indique que le plafond est atteint et grise « Valider »
    await card.getByRole("button", { name: "Ajouter des jours" }).click()
    await expect(page.getByText(/durée maximale de publication de 365 jours/)).toBeVisible()
    await expect(page.getByRole("button", { name: "Valider" }).first()).toBeDisabled()
  })

  test("« Mes annonces » : 3 prochains créneaux, carte cliquable et bouton Modifier", async ({ page }) => {
    test.skip(!productId, "Annonce de test non créée")
    const messages = acceptDialogs(page)
    await login(page, "producer")
    await page.goto(`/compte/producteur/annonce/${productId}`)
    // Ajoutés dans le désordre : la carte les range par date
    await addSlot(page, SLOT_LATE)
    await addSlot(page, SLOT_EARLY)
    await addSlot(page, SLOT_2)
    await submitProductForm(page)
    expectAlertOnce(messages, "Votre annonce a bien été modifiée")
    await gotoMyProducts(page)
    const card = getTestProductCard(page)
    await card.waitFor()
    await expect(card.getByText(/^Annonce créée le \d+(er)? \S+ \d{4}/)).toBeVisible()
    const slots = card.getByRole("listitem")
    await expect(slots).toHaveCount(3)
    await expect(slots.nth(0)).toContainText(slotHours(SLOT_EARLY))
    await expect(slots.nth(1)).toContainText(slotHours(SLOT_1))
    await expect(slots.nth(2)).toContainText(slotHours(SLOT_2))
    // Créneau réservable : son nombre de réservations
    await expect(slots.nth(1)).toContainText("0 réservation")
    // Le 4e créneau n'apparaît qu'avec « Voir tous les créneaux », sans quitter la page
    await card.getByRole("button", { name: "Voir tous les créneaux (4)" }).click()
    await expect(slots).toHaveCount(4)
    await expect(slots.nth(3)).toContainText(slotHours(SLOT_LATE))
    await expect(page).toHaveURL(/\/compte\/producteur\/annonces/)
    await card.getByRole("button", { name: "Voir moins" }).click()
    await expect(slots).toHaveCount(3)
    // « Modifier » ouvre la gestion de l'annonce, un clic ailleurs sur la carte sa fiche publique
    await card.getByRole("link", { name: "Modifier" }).click()
    await expect(page).toHaveURL(new RegExp(`/compte/producteur/annonce/${productId}$`))
    await gotoMyProducts(page)
    // Coin de la carte, hors titre et hors boutons
    await getTestProductCard(page).click({ position: { x: 8, y: 8 } })
    // adresse lisible : titre et ville, puis l'identifiant
    await expect(page).toHaveURL(new RegExp(`/annonce/[a-z0-9-]+-${productId}$`))
  })
})

// Aide de l'IA sur la description : la réponse du serveur est simulée, le test n'appelle jamais l'IA.
test.describe("Aide de l'IA pour la description", () => {
  test.beforeEach(() => {
    test.skip(!process.env.TEST_PRODUCER_EMAIL, "Compte producteur de test absent")
  })

  test("la proposition remplace la description seulement si le producteur la garde", async ({ page }) => {
    const proposal = "Des légumes de saison, récoltés le jour même."
    let body: Record<string, unknown> | null = null
    await page.route("**/api/description", async (route) => {
      body = route.request().postDataJSON()
      await route.fulfill({
        json: { ok: true, description: proposal, suggestions: ["Précisez le mode de culture."] },
      })
    })
    await login(page, "producer")
    await openProductForm(page)
    const description = page.locator('textarea[name="description"]')
    const improve = page.getByRole("button", { name: "Améliorer avec l'IA" })
    await expect(improve).toBeDisabled()
    await page.locator('input[name="title"]').fill("Panier de légumes")
    await description.fill("legumes de saison recolté du jour")
    await improve.click()
    await expect(page.getByText(proposal)).toBeVisible()
    await expect(page.getByText("Précisez le mode de culture.")).toBeVisible()
    expect(body).toMatchObject({ title: "Panier de légumes", description: "legumes de saison recolté du jour" })
    // Création sans photo choisie : aucune photo n'est confiée à l'IA
    expect(body).not.toHaveProperty("photo")
    expect(body).not.toHaveProperty("productId")
    // « Conserver mon texte » : rien ne change
    await page.getByRole("button", { name: "Conserver mon texte" }).click()
    await expect(page.getByText(proposal)).toHaveCount(0)
    await expect(description).toHaveValue("legumes de saison recolté du jour")
    // « Garder cette version » : la description est remplacée
    await improve.click()
    await page.getByRole("button", { name: "Garder cette version" }).click()
    await expect(description).toHaveValue(proposal)
    await expect(page.getByText("Modifications non enregistrées")).toBeVisible()
  })

  test("la description est sous la photo, et la photo choisie est confiée à l'IA", async ({ page }) => {
    let body: Record<string, unknown> | null = null
    await page.route("**/api/description", async (route) => {
      body = route.request().postDataJSON()
      await route.fulfill({
        json: {
          ok: true,
          description: "Des pommes rouges.",
          suggestions: [
            "La photo semble montrer des pommes alors que la description parle de poires : vérifiez qu'il s'agit de la bonne photo.",
          ],
        },
      })
    })
    await login(page, "producer")
    await openProductForm(page)
    const photoInput = page.locator('input[name="photo"]')
    const description = page.locator('textarea[name="description"]')
    const photoBox = await photoInput.boundingBox()
    const descriptionBox = await description.boundingBox()
    expect(photoBox).not.toBeNull()
    expect(descriptionBox).not.toBeNull()
    expect((descriptionBox as { y: number }).y).toBeGreaterThan((photoBox as { y: number }).y)
    await photoInput.setInputFiles(`${__dirname}/../fixtures/photo.jpg`)
    await description.fill("poires du verger")
    await page.getByRole("button", { name: "Améliorer avec l'IA" }).click()
    await expect(page.getByText(/^La photo semble montrer des pommes/)).toBeVisible()
    expect(body).not.toBeNull()
    expect(String((body as unknown as Record<string, unknown>).photo)).toMatch(/^data:image\/jpeg;base64,/)
  })

  test("sans IA activée, un message le dit et la description reste inchangée", async ({ page }) => {
    await page.route("**/api/description", (route) => route.fulfill({ json: { ok: false, reason: "disabled" } }))
    await login(page, "producer")
    await openProductForm(page)
    const description = page.locator('textarea[name="description"]')
    await description.fill("legumes de saison")
    await page.getByRole("button", { name: "Améliorer avec l'IA" }).click()
    await expect(page.getByText("Un administrateur doit activer l'IA de l'application dans Kedalia.")).toBeVisible()
    await expect(description).toHaveValue("legumes de saison")
  })
})
