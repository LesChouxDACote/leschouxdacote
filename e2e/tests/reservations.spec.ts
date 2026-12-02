import { expect, type Page, test } from "@playwright/test"

import { ACCOUNTS, hasAccounts, TEST_PRODUCT_TITLE } from "../helpers/config"
import { login, openUserMenu } from "../helpers/auth"
import {
  deleteTestProduct,
  findTestProductId,
  getSlotCard,
  getTestProductCard,
  gotoMyProducts,
  SLOT_1,
  SLOT_EARLY,
  slotHours,
  type TestSlot,
} from "../helpers/produit"

// Parcours de réservation : garde d'accès, réservation acheteur, erreurs de validation,
// modification/annulation côté acheteur, vue producteur. Sérialisé : dépend de l'annonce
// créée par le projet « publication » (id retrouvé ici via « Mes annonces ») et la supprime
// en fin de parcours.

let productId: string | null = null

// Adresse de l'acheteur sans compte, propre à cette exécution (une adresse par réservation et par annonce)
const GUEST_EMAIL = `e2e-sans-compte-${Date.now()}@example.com`

// « Samedi 8 novembre · 10h – 12h » : libellé des créneaux de la fiche annonce
const heading = (slot: TestSlot) => `${slot.start.replace(":", "h")} – ${slot.end.replace(":", "h")}`

// Ligne cliquable du créneau dans la liste (heures puis « Réservation possible »)
const getListSlot = (page: Page, slot: TestSlot) =>
  page.getByRole("button", { name: new RegExp(`${heading(slot)}.*Réservation possible`) })

// Bouton du créneau dans le formulaire de réservation (son libellé se termine par les heures)
const getFormSlot = (page: Page, slot: TestSlot) =>
  page.getByRole("button", { name: new RegExp(`${heading(slot)}$`) })

test.describe.serial("Réservations", () => {
  test.beforeEach(() => {
    test.skip(!hasAccounts(), "Comptes de test absents (TEST_BUYER_*/TEST_PRODUCER_* non renseignés)")
  })

  test("l'annonce de test est en ligne et réservable", async ({ page }) => {
    await login(page, "producer")
    await gotoMyProducts(page)
    productId = await findTestProductId(page)
    await page.goto(`/annonce/${productId}`)
    // La section de réservation n'apparaît qu'après hydratation (créneaux à venir).
    await expect(page.getByRole("button", { name: "Réserver" })).toBeVisible({ timeout: 20000 })
    // Créneau réservable : mention et quantité restante (stock de 10 kg, rien de réservé)
    await expect(getListSlot(page, SLOT_1)).toContainText("Réservation possible · Reste 10 kg")
    // Créneau sans réservation (SLOT_EARLY, demain) : affiché pour information, ni mention ni clic. Sa date est
    // calculée en UTC (addDays) : peu après minuit, il peut tomber aujourd'hui.
    const early = page.getByRole("listitem").filter({ hasText: heading(SLOT_EARLY) })
    await expect(early).toContainText(/Demain|Aujourd’hui/)
    await expect(early).not.toContainText("Réservation possible")
    await expect(early.getByRole("button")).toHaveCount(0)
  })

  test("un anonyme ouvre la réservation sans être renvoyé vers la connexion", async ({ page }) => {
    test.skip(!productId, "Annonce de test non trouvée")
    await page.goto(`/annonce/${productId}`)
    await page.getByRole("button", { name: "Réserver" }).click({ timeout: 20000 })
    await expect(page.getByRole("heading", { name: "Réservation" })).toBeVisible()
    // l'ancienne adresse renvoie vers l'adresse lisible : titre et ville, puis l'identifiant
    await expect(page).toHaveURL(new RegExp(`/annonce/[a-z0-9-]+-${productId}$`))
    // Sans compte : prénom et nom demandés, connexion proposée sans être imposée
    await expect(page.getByLabel("Prénom")).toBeVisible()
    await expect(page.getByLabel(/^Nom/)).toBeVisible()
    await expect(page.getByRole("link", { name: "Connectez-vous" })).toHaveAttribute(
      "href",
      new RegExp(`/connexion\\?next=.*/annonce/[a-z0-9-]+-${productId}`),
    )
    // Prénom et nom obligatoires
    await page.getByRole("button", { name: "Valider la réservation" }).click()
    await expect(page.getByText("Le prénom est obligatoire")).toBeVisible()
    await expect(page.getByText("Le nom est obligatoire")).toBeVisible()
  })

  test("un clic sur un créneau de la liste ouvre la réservation sur ce créneau", async ({ page }) => {
    test.skip(!productId, "Annonce de test non trouvée")
    await login(page, "buyer")
    await page.goto(`/annonce/${productId}`)
    await getListSlot(page, SLOT_1).click({ timeout: 20000 })
    await expect(page.getByRole("heading", { name: "Réservation" })).toBeVisible()
    await expect(getFormSlot(page, SLOT_1)).toHaveAttribute("aria-pressed", "true")
    await expect(page.getByText(new RegExp(`^Créneau choisi : .*${slotHours(SLOT_1)}$`))).toBeVisible()
  })

  test("l'acheteur réserve un créneau", async ({ page }) => {
    test.skip(!productId, "Annonce de test non trouvée")
    await login(page, "buyer")
    await page.goto(`/annonce/${productId}`)
    await page.getByRole("button", { name: "Réserver" }).click()
    await expect(page.getByRole("heading", { name: "Réservation" })).toBeVisible()
    // Aucun créneau choisi d'avance : le choix le met en avant et le rappelle sous la rangée
    await expect(getFormSlot(page, SLOT_1)).toHaveAttribute("aria-pressed", "false")
    await expect(page.getByText(/^Créneau choisi :/)).toHaveCount(0)
    await getFormSlot(page, SLOT_1).click()
    await expect(getFormSlot(page, SLOT_1)).toHaveAttribute("aria-pressed", "true")
    await expect(page.getByText(new RegExp(`^Créneau choisi : .*${slotHours(SLOT_1)}$`))).toBeVisible()
    await page.getByLabel("Quantité").fill("2")
    await page.getByLabel("Téléphone").fill("0612345678")
    await expect(page.getByLabel("E-mail")).toHaveValue(ACCOUNTS.buyer.email)
    await page.getByRole("button", { name: "Valider la réservation" }).click()
    await expect(page.getByText(/^Votre réservation a bien été validée\./)).toBeVisible()
    await expect(page.getByRole("button", { name: "Modifier ma réservation" })).toBeVisible()
    // Rappel de la réservation et quantité restante du créneau mise à jour
    await expect(page.getByText(new RegExp(`^Vous avez réservé : .*${slotHours(SLOT_1)} · 2 kg$`))).toBeVisible()
    await expect(getListSlot(page, SLOT_1)).toContainText("Reste 8 kg")
  })

  test("les erreurs de validation de la réservation s'affichent", async ({ page }) => {
    test.skip(!productId, "Annonce de test non trouvée")
    await login(page, "buyer")
    await page.goto(`/annonce/${productId}`)
    await page.getByRole("button", { name: "Modifier ma réservation" }).click()
    await expect(page.getByRole("heading", { name: "Réservation" })).toBeVisible()
    await page.getByLabel("Quantité").fill("0")
    await page.getByLabel("Téléphone").fill("abc")
    await page.getByRole("button", { name: "Valider la réservation" }).click()
    await expect(page.getByText("La quantité doit être supérieure à 0")).toBeVisible()
    await expect(page.getByText("Désolé, le numéro de téléphone est invalide")).toBeVisible()
    await page.locator('button[aria-label="Fermer"]').click()
    await expect(page.getByRole("heading", { name: "Réservation" })).toBeHidden()
  })

  test("l'acheteur modifie sa réservation depuis « Mes réservations »", async ({ page }) => {
    test.skip(!productId, "Annonce de test non trouvée")
    await login(page, "buyer")
    await openUserMenu(page)
    await page.getByRole("link", { name: "Mes réservations" }).click()
    await expect(page.getByRole("heading", { name: "Mes réservations" })).toBeVisible()
    const card = page.getByRole("link", { name: TEST_PRODUCT_TITLE }).locator("xpath=ancestor::section[1]")
    await card.waitFor({ timeout: 20000 })
    // Créneau à venir : rangé sous « À venir », son jour et ses heures en tête de carte, le restant dans l'unité
    await expect(page.getByRole("heading", { name: "À venir" })).toBeVisible()
    const hours = `${SLOT_1.start.replace(":", "h")} – ${SLOT_1.end.replace(":", "h")}`
    await expect(card.getByText(new RegExp(`^[A-Z][a-z]+ \\d+ \\S+ · ${hours}`))).toBeVisible()
    await expect(card.getByText("Producteur :", { exact: true })).toBeVisible()
    await expect(card.getByText("Consignes du producteur :", { exact: true })).toBeVisible()
    await expect(card.getByText(/^Encore \d+ kg disponibles$/)).toBeVisible()
    // 2 réservés, 2 au plus par personne (addSlotReservation) : on descend à 1
    await card.locator('input[aria-label="Quantité"]').fill("1")
    await card.getByRole("button", { name: "Modifier" }).click()
    await expect(card.getByText("Votre réservation a bien été modifiée.")).toBeVisible()
  })

  test("le producteur voit la réservation dans la gestion de son annonce", async ({ page }) => {
    test.skip(!productId, "Annonce de test non trouvée")
    await login(page, "producer")
    await page.goto(`/compte/producteur/annonce/${productId}`)
    // Les réservations s'affichent dans la carte du créneau, repliées
    const card = getSlotCard(page, SLOT_1)
    await expect(card.getByText("Réservation ouverte · 1 / 10 réservés")).toBeVisible({ timeout: 20000 })
    await card.getByRole("button", { name: "Voir les réservations" }).click()
    await expect(card.getByText("Total réservé : 1 / 10")).toBeVisible()
    // Fiche du client : son téléphone (saisi à la réservation) sous son nom
    await expect(card.getByText(/0612345678/)).toBeVisible()
    await card.getByRole("button", { name: "Masquer" }).click()
    await expect(card.getByText(/0612345678/)).toHaveCount(0)
  })

  test("le producteur modifie la quantité réservée par un client", async ({ page }) => {
    test.skip(!productId, "Annonce de test non trouvée")
    await login(page, "producer")
    await page.goto(`/compte/producteur/annonce/${productId}`)
    const card = getSlotCard(page, SLOT_1)
    await expect(card.getByText("Réservation ouverte · 1 / 10 réservés")).toBeVisible({ timeout: 20000 })
    await card.getByRole("button", { name: "Voir les réservations" }).click()
    const quantity = card.getByLabel("Quantité réservée")
    await expect(quantity).toHaveValue("1")
    // Saisie annulée : l'ancienne valeur revient, rien n'est enregistré
    await quantity.fill("2")
    await expect(card.getByRole("button", { name: "Enregistrer", exact: true })).toBeVisible()
    // Boutons juste sous la quantité, à l'écran sans faire défiler
    await expect(card.getByRole("button", { name: "Enregistrer", exact: true })).toBeInViewport()
    await card.getByRole("button", { name: "Annuler", exact: true }).click()
    await expect(quantity).toHaveValue("1")
    await expect(card.getByRole("button", { name: "Enregistrer", exact: true })).toHaveCount(0)
    // Au-delà de la limite par personne (2) : refusée
    await quantity.fill("3")
    await card.getByRole("button", { name: "Enregistrer", exact: true }).click()
    await expect(card.getByText(/La quantité ne peut pas dépasser 2/)).toBeVisible()
    // Enregistrée aussitôt, sans enregistrer l'annonce
    await quantity.fill("2")
    await card.getByRole("button", { name: "Enregistrer", exact: true }).click()
    await expect(card.getByText("Quantité enregistrée : l’acheteur en est prévenu par e-mail.")).toBeVisible()
    await expect(card.getByText("Réservation ouverte · 2 / 10 réservés")).toBeVisible()
    await expect(page.getByText("Modifications non enregistrées")).toHaveCount(0)
    await page.reload()
    await expect(getSlotCard(page, SLOT_1).getByText("Réservation ouverte · 2 / 10 réservés")).toBeVisible({
      timeout: 20000,
    })
  })

  test("supprimer un créneau réservé prévient le producteur", async ({ page }) => {
    test.skip(!productId, "Annonce de test non trouvée")
    await login(page, "producer")
    await page.goto(`/compte/producteur/annonce/${productId}`)
    const card = getSlotCard(page, SLOT_1)
    await expect(card.getByText("Réservation ouverte · 2 / 10 réservés")).toBeVisible({ timeout: 20000 })
    await card.getByRole("button", { name: "Supprimer le créneau" }).click()
    await expect(page.getByText("1 client a déjà réservé ce créneau.")).toBeVisible()
    await page.getByRole("button", { name: "Annuler", exact: true }).click()
    await expect(card).toBeVisible()
  })

  test("« Mes annonces » compte les réservations et les signale avant la suppression", async ({ page }) => {
    test.skip(!productId, "Annonce de test non trouvée")
    await login(page, "producer")
    await gotoMyProducts(page)
    const card = getTestProductCard(page)
    await card.waitFor({ timeout: 20000 })
    await expect(card.getByRole("listitem").filter({ hasText: slotHours(SLOT_1) })).toContainText("1 réservation", {
      timeout: 20000,
    })
    await card.getByRole("button", { name: "Supprimer l’annonce" }).click()
    await expect(page.getByText("Cette action est irréversible.")).toBeVisible()
    await expect(page.getByText("1 client a réservé un créneau à venir sur cette annonce.")).toBeVisible()
    // Fermée sans supprimer : la carte reste là
    await page.keyboard.press("Escape")
    await expect(card).toBeVisible()
  })

  test("l'acheteur annule sa réservation", async ({ page }) => {
    test.skip(!productId, "Annonce de test non trouvée")
    await login(page, "buyer")
    await page.goto("/compte/reservations")
    const card = page.getByRole("link", { name: TEST_PRODUCT_TITLE }).locator("xpath=ancestor::section[1]")
    await card.waitFor({ timeout: 20000 })
    await card.getByRole("button", { name: "Annuler" }).click()
    // Apostrophes typographiques dans la modale (’).
    await page.getByText("Confirmez-vous l’annulation de cette réservation ?").waitFor()
    await page.getByRole("button", { name: "Confirmer l’annulation" }).click()
    await expect(page.getByRole("link", { name: TEST_PRODUCT_TITLE })).toHaveCount(0)
  })

  // Réservations sans compte : après l'annulation de l'acheteur, le créneau est de nouveau à 10 kg.
  test("un anonyme réserve sans compte", async ({ page }) => {
    test.skip(!productId, "Annonce de test non trouvée")
    await page.goto(`/annonce/${productId}`)
    await page.getByRole("button", { name: "Réserver" }).click({ timeout: 20000 })
    await getFormSlot(page, SLOT_1).click()
    await page.getByLabel("Prénom").fill("Camille")
    await page.getByLabel(/^Nom/).fill("Invitée")
    await page.getByLabel("Quantité").fill("1")
    await page.getByLabel("Téléphone").fill("0698765432")
    await page.getByLabel("E-mail").fill(GUEST_EMAIL)
    await page.getByRole("button", { name: "Valider la réservation" }).click()
    await expect(
      page.getByText("Votre réservation a bien été validée. Un récapitulatif vous a été envoyé par e-mail."),
    ).toBeVisible()
    // Sans compte, rien à modifier ensuite : le bouton reste « Réserver »
    await expect(page.getByRole("button", { name: "Réserver" })).toBeVisible()
    await expect(page.getByRole("button", { name: "Modifier ma réservation" })).toHaveCount(0)
    await expect(getListSlot(page, SLOT_1)).toContainText("Reste 9 kg")
  })

  test("une adresse déjà utilisée sur l'annonce est refusée", async ({ page }) => {
    test.skip(!productId, "Annonce de test non trouvée")
    await page.goto(`/annonce/${productId}`)
    await page.getByRole("button", { name: "Réserver" }).click({ timeout: 20000 })
    await getFormSlot(page, SLOT_1).click()
    await page.getByLabel("Prénom").fill("Camille")
    await page.getByLabel(/^Nom/).fill("Invitée")
    await page.getByLabel("Quantité").fill("1")
    await page.getByLabel("Téléphone").fill("0698765432")
    // Même adresse, en majuscules : comparée sans tenir compte de la casse
    await page.getByLabel("E-mail").fill(GUEST_EMAIL.toUpperCase())
    await page.getByRole("button", { name: "Valider la réservation" }).click()
    await expect(page.getByText(/^Une réservation existe déjà avec cette adresse pour cette annonce\./)).toBeVisible()
    await page.locator('button[aria-label="Fermer"]').click()
    // Le stock n'a pas bougé
    await expect(getListSlot(page, SLOT_1)).toContainText("Reste 9 kg")
  })

  test("le producteur voit le client sans compte et change sa quantité", async ({ page }) => {
    test.skip(!productId, "Annonce de test non trouvée")
    await login(page, "producer")
    await page.goto(`/compte/producteur/annonce/${productId}`)
    const card = getSlotCard(page, SLOT_1)
    await expect(card.getByText("Réservation ouverte · 1 / 10 réservés")).toBeVisible({ timeout: 20000 })
    await card.getByRole("button", { name: "Voir les réservations" }).click()
    await expect(card.getByText("1. Camille Invitée (sans compte)")).toBeVisible()
    await expect(card.getByText(new RegExp(`0698765432 · ${GUEST_EMAIL.replace(/[.+]/g, "\\$&")}`))).toBeVisible()
    await card.getByLabel("Quantité réservée").fill("2")
    await card.getByRole("button", { name: "Enregistrer", exact: true }).click()
    await expect(card.getByText("Quantité enregistrée : l’acheteur en est prévenu par e-mail.")).toBeVisible()
    await expect(card.getByText("Réservation ouverte · 2 / 10 réservés")).toBeVisible()
  })

  test("suppression de l'annonce de test", async ({ page }) => {
    test.skip(!productId, "Annonce de test non trouvée")
    await login(page, "producer")
    await deleteTestProduct(page)
  })
})
