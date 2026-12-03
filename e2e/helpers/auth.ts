import { expect, Page } from "@playwright/test"

import { ACCOUNTS, Role } from "./config"

export async function login(page: Page, role: Role) {
  await page.goto("/connexion")
  await page.locator('input[name="email"]').fill(ACCOUNTS[role].email)
  await page.locator('input[name="password"]').fill(ACCOUNTS[role].password)
  await page.getByRole("button", { name: "Se connecter" }).click()
  // Redirection selon le rôle : producteur → /compte/producteur/annonces, acheteur → /
  await expect(page).not.toHaveURL(/\/connexion/)
  await expect(page.getByRole("link", { name: "Se connecter" })).toBeHidden()
}

export async function openUserMenu(page: Page) {
  // Le header de l'accueil contient aussi la recherche (bouton loupe) et le menu des régions : le menu
  // utilisateur est visé par son nom accessible. « Mon profil » est attendu dans le header, le tiroir
  // mobile (caché sur desktop) en ayant une copie.
  await page.goto("/")
  const header = page.locator("header")
  const menuButton = header.getByRole("button", { name: "Mon compte" })
  await expect(menuButton).toBeVisible()
  await menuButton.click()
  await header.getByText("Mon profil").first().waitFor()
}

export async function logout(page: Page) {
  // « Se déconnecter » est un <a> sans href dans le menu : pas de rôle accessible « link ».
  await page.getByText("Se déconnecter").first().click()
  await expect(page.getByRole("link", { name: "Se connecter" })).toBeVisible()
}
