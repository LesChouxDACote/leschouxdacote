import { randomBytes } from "crypto"
import { existsSync, readFileSync } from "fs"
import { join } from "path"
import type { PlaywrightTestConfig } from "@playwright/test"

// Chargement manuel de e2e/.env (pas de dépendance dotenv dans ce paquet isolé).
// Les variables déjà présentes dans l'environnement ne sont pas écrasées.
const envPath = join(__dirname, ".env")
if (existsSync(envPath)) {
  const content = readFileSync(envPath, "utf8")
  for (const line of content.split("\n")) {
    const match = line.match(/^([A-Za-z0-9_]+)=(.*)$/)
    if (match && !process.env[match[1]]) {
      process.env[match[1]] = match[2]
    }
  }
}

const baseURL = process.env.E2E_BASE_URL || "http://localhost:3000"

// Le navigateur de l'image de Kedalia (scripts/e2e.sh), qui n'a pas celui que « playwright install » télécharge
const kedaliaChromium = process.env.E2E_CHROMIUM

// Ce run, dans le titre de son annonce de test : minute de départ (depuis 1970) et identifiant. Posé une seule fois :
// les workers héritent de l'environnement, et une reprise après échec retrouve la même annonce.
const startMinute = Math.floor(Date.now() / 60_000)
process.env.E2E_RUN_ID ||= `${startMinute}-${process.env.GITHUB_RUN_ID || randomBytes(4).toString("hex")}`

const config: PlaywrightTestConfig = {
  testDir: "./tests",
  timeout: 60000,
  expect: { timeout: 10000 },
  // Exécution séquentielle et ordonnée : les projets sont lancés dans l'ordre de la liste
  // (consultation → authentification → publication → compte → reservations → nettoyage). La publication
  // crée l'annonce de test, les réservations la consomment puis la suppriment : les lancer seules
  // lance d'abord la publication. Le nettoyage passe après elles, réussies ou non.
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 1,
  reporter: [["list"], ["html", { outputFolder: "playwright-report", open: "never" }]],
  use: {
    baseURL,
    locale: "fr-FR",
    timezoneId: "Europe/Paris",
    actionTimeout: 15000,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    // la vidéo demande le ffmpeg de « playwright install »
    video: kedaliaChromium ? "off" : "retain-on-failure",
    ...(kedaliaChromium ? { launchOptions: { executablePath: kedaliaChromium } } : {}),
  },
  projects: [
    { name: "consultation", testMatch: /consultation\.spec\.ts/ },
    { name: "authentification", testMatch: /authentification\.spec\.ts/ },
    { name: "publication", testMatch: /publication\.spec\.ts/, teardown: "nettoyage" },
    { name: "reservations", testMatch: /reservations\.spec\.ts/, dependencies: ["publication"] },
    { name: "compte", testMatch: /compte\.spec\.ts/ },
    { name: "nettoyage", testMatch: /nettoyage\.spec\.ts/ },
  ],
  // Contre un serveur distant (dev), pas de webServer local : la variable E2E_BASE_URL
  // l'active et le build local n'est pas nécessaire.
  ...(process.env.E2E_BASE_URL
    ? {}
    : {
        webServer: {
          command: "yarn serve",
          cwd: "..",
          url: baseURL,
          reuseExistingServer: true,
          timeout: 120000,
          env: {
            ...(Object.fromEntries(
              Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined),
            ) as Record<string, string>),
            E2E_DISABLE_REAL_MAIL: "1",
          },
        },
      }),
}

export default config
