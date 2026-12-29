import { APIRequestContext, expect, Page, test } from "@playwright/test"

import { atCity, splitAddress } from "../../src/helpers/text"

// Parcours de consultation (anonyme) : accueil, recherche, fiche annonce, fiche producteur.
// La recherche passe par l'URL (paramètre ll) pour ne pas dépendre de Google Places.

const SEARCH_URL = "/recherche?ll=43.6047,1.4442"

// le premier producteur du plan du site : il a au moins une annonce en ligne
const getActiveProducer = async (request: APIRequestContext) => {
  const xml = await (await request.get("/sitemap.xml")).text()
  const path = xml.match(/<loc>[^<]*(\/producteur\/[^<]+)<\/loc>/)?.[1]
  expect(path).toBeTruthy()
  return { path: path as string, xml }
}

// ce que la page reçoit du producteur, lisible dans son code source
const getPageProducer = async (page: Page): Promise<Record<string, string>> =>
  JSON.parse((await page.locator("#__NEXT_DATA__").textContent()) as string).props.pageProps.producer

// adresses des annonces d'une section de la fiche producteur (chaque carte a plusieurs liens vers son annonce)
const getSectionAds = async (page: Page, heading: RegExp) => {
  const links = page.locator("h2", { hasText: heading }).locator("xpath=following-sibling::*[1]")
  const hrefs = await links
    .locator("a[href^='/annonce/']")
    .evaluateAll((items) => items.map((item) => item.getAttribute("href") as string))
  return [...new Set(hrefs)]
}

test.describe("Consultation", () => {
  test("l'accueil affiche le titre, et la barre de recherche et le filtre bio dans le header", async ({ page }) => {
    await page.goto("/")
    await expect(
      page.getByRole("heading", { name: "Vente directe : Le circuit plus court des produits alimentaires" }),
    ).toBeVisible()
    // Sur grand écran, la recherche de l'accueil est celle du header (celle de la page est masquée).
    const header = page.getByRole("banner")
    await expect(header.getByPlaceholder("Que recherchez-vous ?")).toBeVisible()
    await expect(header.getByPlaceholder("Où ?")).toBeVisible()
    await expect(header.getByText("Bio & raisonnée")).toBeVisible()
  })

  test("le menu des régions de l'accueil ouvre la page d'un département", async ({ page }) => {
    await page.goto("/")
    const regions = page.getByRole("navigation", { name: "Régions" })
    // Chaque région a son produit typique (nom au survol), et les 14 régions tiennent sur deux lignes de 7
    const buttons = regions.getByRole("button")
    await expect(buttons).toHaveCount(14)
    for (const button of await buttons.all()) {
      await expect(button.locator("span[title]")).toHaveText(/\S/u)
    }
    const tops = await buttons.evaluateAll((items) => items.map((item) => item.getBoundingClientRect().top))
    expect(new Set(tops.slice(0, 7)).size).toBe(1)
    expect(new Set(tops.slice(7)).size).toBe(1)
    expect(tops[7]).toBeGreaterThan(tops[0])
    await regions.getByRole("button", { name: "Occitanie" }).click()
    await regions.getByRole("link", { name: /Haute-Garonne/ }).click()
    await expect(page).toHaveURL(/\/producteurs-locaux\/haute-garonne-31$/)
    await expect(page.getByRole("heading", { level: 1, name: "Producteurs locaux en Haute-Garonne (31)" })).toBeVisible()
    const canonical = await page.locator("link[rel='canonical']").getAttribute("href")
    expect(new URL(canonical as string).pathname).toBe("/producteurs-locaux/haute-garonne-31")
    const jsonLd = JSON.parse((await page.locator("script[type='application/ld+json']").textContent()) as string)
    expect(jsonLd["@type"]).toBe("BreadcrumbList")

    // « Voir sur la carte » : la recherche centrée sur le département, comme le faisait le menu
    await page.getByRole("link", { name: "Voir sur la carte" }).click()
    await expect(page).toHaveURL(/\/recherche\?/)
    const url = new URL(page.url())
    expect(url.searchParams.get("where")).toBe("Haute-Garonne")
    expect(url.searchParams.get("type")).toBe("dpt")
    expect(url.searchParams.get("ll")).toMatch(/^43\.\d+,1\.\d+$/)
    await expect(page.getByRole("heading", { name: "Les producteurs près de chez vous" })).toBeVisible()
  })

  test("la page d'un département inconnu répond 404", async ({ page }) => {
    const response = await page.goto("/producteurs-locaux/test-e2e-inexistant-999")
    expect(response?.status()).toBe(404)
  })

  test("les départements qui ont des annonces sont dans le plan du site et indexables", async ({ page, request }) => {
    const sitemap = await (await request.get("/sitemap.xml")).text()
    const locs = [...sitemap.matchAll(/<loc>([^<]*\/producteurs-locaux\/[^<]+)<\/loc>/g)].map(([, loc]) => loc)
    expect(locs.length).toBeGreaterThan(0)

    // une page du plan a des annonces en ligne, et n'est donc pas cachée aux moteurs de recherche
    await page.goto(new URL(locs[0]).pathname)
    await expect(page.getByRole("heading", { level: 2, name: /annonces? en ligne/ })).toBeVisible()
    await expect(page.locator("meta[name='robots']")).toHaveCount(0)
    await expect(page.locator("a[href^='/annonce/']").first()).toBeVisible()
  })

  test("un département sans annonce propose ses voisins, sans être indexé", async ({ page, request }) => {
    // un département absent du plan du site n'a aucune annonce en ligne
    const sitemap = await (await request.get("/sitemap.xml")).text()
    const candidates = ["mayotte-976", "guyane-973", "territoire-de-belfort-90", "lozere-48", "creuse-23"]
    const slug = candidates.find((item) => !sitemap.includes(`/producteurs-locaux/${item}<`))
    test.skip(!slug, "tous les départements de la liste ont des annonces")
    await page.goto(`/producteurs-locaux/${slug}`)
    await expect(page.getByText("Pas encore d'annonce dans ce département.")).toBeVisible()
    await expect(page.locator("meta[name='robots']")).toHaveAttribute("content", /noindex/)
    await expect(page.getByRole("heading", { name: /^Autres départements/ })).toBeVisible()
    await expect(page.locator("a[href='/inscription']").filter({ hasText: "Publiez gratuitement" })).toBeVisible()
  })

  test("une annonce en ligne a son département, même sans numéro enregistré, et figure sur sa page", async ({
    page,
    request,
  }) => {
    // D'anciennes annonces n'ont pas de numéro de département (absent ou « undefined ») : il est retrouvé d'après
    // le code postal de leur adresse
    const { products } = (await (await request.get("/api/popular")).json()) as {
      products: { objectID: string; address?: string; dpt?: unknown }[]
    }
    const located = products.filter((product) => /\b\d{5}\b/.test(product.address ?? ""))
    test.skip(located.length === 0, "aucune annonce en ligne avec un code postal")
    for (const product of located) {
      expect(String(product.dpt), product.address).toMatch(/^(\d{2}|2[AB]|97\d)$/)
    }

    // la page de son département (dans le plan du site, puisqu'elle a une annonce en ligne) la montre
    const [product] = located
    const sitemap = await (await request.get("/sitemap.xml")).text()
    const suffix = `-${String(product.dpt).toLowerCase()}`
    const loc = [...sitemap.matchAll(/<loc>([^<]*\/producteurs-locaux\/[^<]+)<\/loc>/g)]
      .map(([, value]) => value)
      .find((value) => value.endsWith(suffix))
    expect(loc, `page du département ${product.dpt} dans le plan du site`).toBeTruthy()
    await page.goto(new URL(loc as string).pathname)
    // l'adresse d'une annonce finit par son identifiant (« /annonce/titre-ville-identifiant »)
    await expect(page.locator(`a[href^='/annonce/'][href$='-${product.objectID}']`).first()).toBeVisible()
  })

  test("une annonce enregistrée figure sur la page de son département, même sans code postal", async ({
    page,
    request,
  }) => {
    test.setTimeout(180_000)
    // Depuis le 15/12/2026, le département d'une annonce est trouvé d'après sa position à chaque enregistrement (une
    // adresse Google n'a pas toujours de code postal, ex. « Rue de la Pique, Najac, France ») : toute annonce en ligne
    // enregistrée depuis figure sur la page de son département. Les plus anciennes sont rattrapées chaque heure en
    // production seulement.
    const since = Date.parse("2026-12-15T00:00:00Z")
    const sitemap = await (await request.get("/sitemap.xml")).text()
    const entries = [...sitemap.matchAll(/<url>([\s\S]*?)<\/url>/g)].map(([, block]) => ({
      loc: block.match(/<loc>([^<]+)<\/loc>/)?.[1] ?? "",
      lastmod: Date.parse(block.match(/<lastmod>([^<]+)<\/lastmod>/)?.[1] ?? ""),
    }))
    // l'adresse d'une annonce finit par son identifiant (« /annonce/titre-ville-identifiant »)
    const getId = (path: string) => path.split("-").pop() as string
    const recent = entries.filter(({ loc, lastmod }) => loc.includes("/annonce/") && lastmod >= since)
    test.skip(recent.length === 0, "aucune annonce en ligne enregistrée depuis le 15/12/2026")

    const shown = new Set<string>()
    for (const { loc } of entries.filter((entry) => entry.loc.includes("/producteurs-locaux/"))) {
      await page.goto(new URL(loc).pathname)
      const hrefs = await page
        .locator("a[href^='/annonce/']")
        .evaluateAll((links) => links.map((link) => link.getAttribute("href") ?? ""))
      hrefs.forEach((href) => shown.add(getId(href)))
    }
    for (const { loc } of recent) {
      expect(shown.has(getId(new URL(loc).pathname)), `${loc} sur la page de son département`).toBe(true)
    }
  })

  test("les annonces les plus vues sont triées par vues, sans coordonnées du producteur", async ({ request }) => {
    // Au plus 2 annonces par producteur dans le carrousel
    const expectAtMostTwoPerProducer = (products: { uid: string }[]) => {
      const counts = new Map<string, number>()
      for (const { uid } of products) {
        counts.set(uid, (counts.get(uid) ?? 0) + 1)
      }
      expect(Math.max(0, ...counts.values())).toBeLessThanOrEqual(2)
    }

    const all = await request.get("/api/popular")
    expect(all.ok()).toBe(true)
    const france = await all.json()
    expect(france.scope).toBe("france")
    expect(france.products.length).toBeLessThanOrEqual(10)
    expectAtMostTwoPerProducer(france.products)
    const views = france.products.map((product: { views?: number | null }) => product.views ?? 0)
    expect(views).toEqual([...views].sort((a: number, b: number) => b - a))
    for (const product of france.products) {
      expect(product).not.toHaveProperty("email")
      expect(product).not.toHaveProperty("phone")
      expect(product).not.toHaveProperty("slots")
    }

    // Un département ou une position : toujours complété (environs, puis France) jusqu'à 10 annonces,
    // sans doublon ; les annonces du département viennent en tête. Le palier (et donc le titre du carrousel)
    // est le plus large présent : "dpt" seulement si toutes les annonces sont du département.
    const expected = Math.min(10, france.products.length)
    for (const dpt of ["57", "31"]) {
      const local = await (await request.get(`/api/popular?dpt=${dpt}`)).json()
      expect(["dpt", "near", "france"]).toContain(local.scope)
      expect(local.products).toHaveLength(expected)
      expectAtMostTwoPerProducer(local.products)
      const ids = local.products.map((product: { objectID: string }) => product.objectID)
      expect(new Set(ids).size).toBe(ids.length)
      const inDpt = local.products.map((product: { dpt?: unknown }) => String(product.dpt) === dpt)
      const firstOther = inDpt.indexOf(false)
      if (firstOther !== -1) {
        expect(inDpt.slice(firstOther)).not.toContain(true)
      }
      if (local.scope === "dpt") {
        expect(inDpt).not.toContain(false)
      }
    }

    // Une position : "near" seulement si toutes les annonces sont dans le rayon d'un département (120 km).
    const position = { lat: 49.12, lng: 6.17 }
    const toRad = (deg: number) => (deg * Math.PI) / 180
    const distance = (point: { lat: number; lng: number }) => {
      const dLat = toRad(point.lat - position.lat)
      const dLng = toRad(point.lng - position.lng)
      const h =
        Math.sin(dLat / 2) ** 2 + Math.cos(toRad(position.lat)) * Math.cos(toRad(point.lat)) * Math.sin(dLng / 2) ** 2
      return 2 * 6_371_000 * Math.asin(Math.sqrt(h))
    }
    const near = await (await request.get(`/api/popular?ll=${position.lat},${position.lng}`)).json()
    expect(["near", "france"]).toContain(near.scope)
    expect(near.products).toHaveLength(expected)
    expectAtMostTwoPerProducer(near.products)
    if (near.scope === "near") {
      for (const product of near.products as { _geoloc?: { lat: number; lng: number } }[]) {
        expect(product._geoloc).toBeTruthy()
        expect(distance(product._geoloc!)).toBeLessThanOrEqual(120_000)
      }
    }

    // Une position illisible est ignorée : toute la France.
    const invalid = await (await request.get("/api/popular?ll=abc")).json()
    expect(invalid.scope).toBe("france")
  })

  test("les annonces des comptes administrateurs ne sont pas dans le carrousel", async ({ request }) => {
    // Pas de compte administrateur de test : l'identifiant d'un administrateur qui a des annonces en ligne
    // est fourni, s'il y a lieu, par TEST_ADMIN_UID.
    const adminUid = process.env.TEST_ADMIN_UID || ""
    test.skip(!adminUid, "aucun identifiant d'administrateur fourni (TEST_ADMIN_UID)")
    for (const query of ["", "?dpt=31", "?dpt=57", "?ll=49.12,6.17"]) {
      const response = await (await request.get(`/api/popular${query}`)).json()
      const uids = response.products.map((product: { uid: string }) => product.uid)
      expect(uids).not.toContain(adminUid)
    }
  })

  test("la recherche de mots-clés propose des suggestions", async ({ page }) => {
    await page.goto("/")
    const what = page.getByRole("banner").getByPlaceholder("Que recherchez-vous ?")
    await what.click()
    await what.fill("légume")
    // Suggestions de tags (mêmes classes CSS que Google Places).
    const suggestion = page.locator(".pac-container .pac-item").first()
    await suggestion.waitFor({ timeout: 10000 })
    const tag = await suggestion.innerText()
    await suggestion.click()
    await expect(what).toHaveValue(tag.trim())
  })

  test("la page de recherche affiche les annonces autour d'un lieu", async ({ page }) => {
    await page.goto(SEARCH_URL)
    await expect(page.getByRole("heading", { name: "Les producteurs près de chez vous" })).toBeVisible()
  })

  test("la recherche sans mot-clé n'affiche pas d'erreur quand une annonce n'a pas de position", async ({ page }) => {
    await page.route("**/1/indexes/*/queries*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          results: [
            {
              hits: [
                {
                  objectID: "avec-geoloc",
                  created: 1700000000000,
                  uid: "prod-1",
                  title: "Pommes du verger",
                  price: 500,
                  address: "1 Place du Capitole, 31000 Toulouse",
                  _geoloc: { lat: 43.6047, lng: 1.4442 },
                  placeId: "place-1",
                  city: "Toulouse",
                  dpt: "31",
                  description: "Pommes croquantes",
                  photo: "/logo.svg",
                  producer: "Verger du Sud",
                },
                {
                  objectID: "sans-geoloc",
                  created: 1700000000000,
                  uid: "prod-2",
                  title: "Miel de montagne",
                  price: 800,
                  address: "Place de la Mairie",
                  placeId: "place-2",
                  city: "Foix",
                  dpt: "09",
                  description: "Miel toutes fleurs",
                  photo: "/logo.svg",
                  producer: "Rucher d'Ariège",
                },
              ],
            },
          ],
        }),
      })
    })
    const markerLoaded = page.waitForResponse((res) => res.url().endsWith("/marker.png"))
    await page.goto("/recherche?what=")
    await expect(page.getByRole("heading", { name: "Les producteurs près de chez vous" })).toBeVisible()
    await expect(page.getByRole("heading", { name: "Pommes du verger" })).toBeVisible()
    await expect(page.getByRole("heading", { name: "Miel de montagne" })).toBeVisible()
    await markerLoaded
    await expect(page.getByRole("heading", { name: "Les producteurs près de chez vous" })).toBeVisible()
    await expect(page.getByRole("heading", { name: /Une erreur est survenue/ })).toHaveCount(0)
  })

  test("la recherche n'affiche pas d'erreur quand une annonce n'a pas de ville ou pas de titre", async ({ page }) => {
    const hit = {
      created: 1700000000000,
      price: 500,
      address: "1 Place du Capitole, 31000 Toulouse",
      _geoloc: { lat: 43.6047, lng: 1.4442 },
      dpt: "31",
      description: "Annonce ancienne",
      photo: "/logo.svg",
      producer: "Ferme ancienne",
    }
    await page.route("**/1/indexes/*/queries*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          results: [
            {
              hits: [
                { ...hit, objectID: "sansville", uid: "prod-1", title: "Courges d'automne", placeId: "place-1" },
                { ...hit, objectID: "sanstitre", uid: "prod-2", city: "Toulouse", placeId: "place-2" },
              ],
            },
          ],
        }),
      })
    })
    await page.goto("/recherche?what=")
    await expect(page.getByRole("heading", { name: "Les producteurs près de chez vous" })).toBeVisible()
    await expect(page.getByRole("heading", { name: "Courges d'automne" })).toBeVisible()
    // l'adresse se fait sans le morceau qui manque
    await expect(page.locator("a[href='/annonce/courges-d-automne-sansville']").first()).toBeVisible()
    await expect(page.locator("a[href='/annonce/toulouse-sanstitre']").first()).toBeVisible()
    await expect(page.getByRole("heading", { name: /Une erreur est survenue/ })).toHaveCount(0)
  })

  test("le filtre bio n'affiche que des annonces bio", async ({ page }) => {
    await page.goto(`${SEARCH_URL}&bio=1`)
    await expect(page.getByRole("heading", { name: "Les producteurs près de chez vous" })).toBeVisible()
    // S'il y a des résultats, tous doivent porter le tag « Bio / raisonnée ».
    const cards = page.locator("a[href^='/annonce/']")
    const count = await cards.count()
    for (let index = 0; index < Math.min(count, 10); index += 1) {
      const card = cards.nth(index).locator("xpath=ancestor::div[3]")
      await expect(card.getByText("Bio / raisonnée").first()).toBeVisible()
    }
  })

  test("la fiche annonce affiche titre, description et producteur", async ({ page }) => {
    await page.goto(SEARCH_URL)
    // le premier lien d'une carte peut être son badge « Bio / raisonnée » : on prend celui qui porte le titre
    const firstCard = page.locator("a[href^='/annonce/']").filter({ has: page.getByRole("heading") }).first()
    await firstCard.waitFor({ timeout: 10000 })
    const title = await firstCard.getByRole("heading").innerText()
    await firstCard.click()
    await expect(page.getByRole("heading", { name: title, exact: true }).first()).toBeVisible()
    await expect(page.getByRole("heading", { name: "Description" })).toBeVisible()
  })

  test("la fiche annonce a une adresse lisible, vers laquelle l'ancienne adresse renvoie", async ({ page, baseURL }) => {
    await page.goto(SEARCH_URL)
    const firstCard = page.locator("a[href^='/annonce/']").filter({ has: page.getByRole("heading") }).first()
    await firstCard.waitFor({ timeout: 10000 })
    const href = (await firstCard.getAttribute("href")) as string
    // titre et ville en minuscules sans accents, puis l'identifiant de l'annonce
    expect(href).toMatch(/^\/annonce\/[a-z0-9-]+-[A-Za-z0-9]+$/)
    const id = href.split("-").pop() as string

    const response = await page.goto(`/annonce/${id}`)
    expect(response?.ok()).toBe(true)
    await expect(page).toHaveURL(new RegExp(`${href}$`))

    const canonical = await page.locator("link[rel='canonical']").getAttribute("href")
    // une seule barre oblique entre l'adresse du site et le chemin, même si l'adresse du site se termine par « / »
    expect(canonical).not.toContain("//annonce")
    expect(new URL(canonical as string).pathname).toBe(new URL(href, baseURL).pathname)

    const jsonLd = JSON.parse((await page.locator("script[type='application/ld+json']").textContent()) as string)
    expect(jsonLd["@type"]).toBe("Product")
    expect(jsonLd.offers.priceCurrency).toBe("EUR")
    expect(Number(jsonLd.offers.price)).toBeGreaterThan(0)
    await expect(page.locator("meta[property='twitter:card']")).toHaveAttribute("content", "summary_large_image")
  })

  test("la fiche producteur affiche ses annonces en ligne", async ({ page }) => {
    await page.goto(SEARCH_URL)
    const firstCard = page.locator("a[href^='/annonce/']").first()
    await firstCard.waitFor({ timeout: 10000 })
    await firstCard.click()
    const producerLink = page.locator("a[href^='/producteur/']").first()
    await producerLink.waitFor({ timeout: 10000 })
    const producerName = await producerLink.innerText()
    await producerLink.click()
    // Le h1 de la fiche producteur contient aussi l'adresse : correspondance partielle.
    await expect(page.getByRole("heading", { name: producerName }).first()).toBeVisible()
    await expect(page.getByRole("heading", { level: 2, name: /annonces? en ligne/ })).toBeVisible()
  })

  test("la fiche producteur a une adresse de référence et se présente comme un commerce local", async ({ page }) => {
    await page.goto(SEARCH_URL)
    const firstCard = page.locator("a[href^='/annonce/']").first()
    await firstCard.waitFor({ timeout: 10000 })
    await firstCard.click()
    const producerLink = page.locator("a[href^='/producteur/']").first()
    await producerLink.waitFor({ timeout: 10000 })
    const href = (await producerLink.getAttribute("href")) as string
    const producerName = (await producerLink.innerText()).trim()
    await producerLink.click()
    await expect(page).toHaveURL(new RegExp(`${href}$`))

    const canonical = await page.locator("link[rel='canonical']").getAttribute("href")
    expect(canonical).not.toContain("//producteur")
    expect(new URL(canonical as string).pathname).toBe(href)
    await expect(page.locator("meta[property='og:url']")).toHaveAttribute("content", canonical as string)

    const jsonLd = JSON.parse((await page.locator("script[type='application/ld+json']").textContent()) as string)
    const business = jsonLd["@graph"].find((item: { "@type": string }) => item["@type"] === "LocalBusiness")
    expect(business.name).toBe(producerName)
    expect(business.url).toBe(canonical)
    const description = await page.locator("meta[name='description']").getAttribute("content")
    expect((description as string).length).toBeLessThanOrEqual(155)
  })

  test("les pages producteur et annonce ne transmettent que les informations affichées du producteur", async ({
    page,
    request,
  }) => {
    const publicFields = ["address", "description", "email", "name", "objectID", "phone"]
    const { path } = await getActiveProducer(request)
    await page.goto(path)
    expect(Object.keys(await getPageProducer(page)).sort()).toEqual(publicFields)

    const [ad] = await getSectionAds(page, /en ligne/)
    await page.goto(ad)
    expect(Object.keys(await getPageProducer(page)).sort()).toEqual(publicFields)
  })

  test("l'ancienne adresse d'un producteur renvoie vers son adresse avec nom et ville", async ({ page, request }) => {
    const { path } = await getActiveProducer(request)
    expect(path).toMatch(/^\/producteur\/[a-z0-9-]+-[A-Za-z0-9]+$/)
    const id = path.split("-").pop() as string

    for (const old of [id, `ancien-nom-${id}`]) {
      const response = await page.goto(`/producteur/${old}`)
      expect(response?.ok()).toBe(true)
      await expect(page).toHaveURL(new RegExp(`${path}$`))
    }
    for (const unknown of ["test-e2e-inexistant", "test-e2e-"]) {
      expect((await page.goto(`/producteur/${unknown}`))?.status()).toBe(404)
    }
  })

  test("la fiche producteur a son titre, sa photo, son chemin et ses annonces en ligne à part", async ({
    page,
    request,
  }) => {
    const { path, xml } = await getActiveProducer(request)
    await page.goto(path)
    const { name, address } = await getPageProducer(page)
    await expect(page).toHaveTitle(/– producteur local/)
    await expect(page.locator("meta[name='robots']")).toHaveCount(0)

    // le nombre annoncé est celui des annonces de la section, toutes en ligne (donc dans le plan du site)
    const online = await getSectionAds(page, /en ligne/)
    const heading = await page.getByRole("heading", { level: 2, name: /annonces? en ligne/ }).innerText()
    expect(Number.parseInt(heading, 10)).toBe(online.length)
    for (const ad of online) {
      expect(xml).toContain(`${ad}</loc>`)
    }
    for (const ad of await getSectionAds(page, /Anciennes annonces/)) {
      expect(xml).not.toContain(`${ad}</loc>`)
    }

    const photo = await page.locator(`a[href='${online[0]}'] img`).first().getAttribute("src")
    await expect(page.locator("meta[property='og:image']")).toHaveAttribute("content", photo as string)

    const { postalCode, city } = splitAddress(address)
    if (postalCode && city) {
      await expect(page).toHaveTitle(/– producteur local (à|au|aux) .+ \((\d{2}|2[AB]|97\d)\) \|/)
      const breadcrumb = page.getByRole("navigation", { name: "Fil d'Ariane" })
      await expect(breadcrumb.locator("[aria-current='page']")).toHaveText(name)
      await expect(breadcrumb.getByRole("link", { name: "Accueil" })).toHaveAttribute("href", "/")
      await expect(breadcrumb.locator("a[href^='/producteurs-locaux/']")).toBeVisible()
      const jsonLd = JSON.parse((await page.locator("script[type='application/ld+json']").textContent()) as string)
      expect(jsonLd["@graph"].map((item: { "@type": string }) => item["@type"])).toContain("BreadcrumbList")
    }
  })

  test("un producteur sans annonce en ligne garde sa page, sans être indexé", async ({ page, request }) => {
    const sitemap = await (await request.get("/sitemap.xml")).text()
    const departments = [...sitemap.matchAll(/<loc>[^<]*(\/producteurs-locaux\/[^<]+)<\/loc>/g)].map(([, loc]) => loc)
    // le plan du site ne liste que les producteurs ayant une annonce en ligne : on cherche, parmi ceux des pages de
    // département, un absent du plan
    let path: string | undefined
    for (const department of departments) {
      await page.goto(department)
      const hrefs = await page
        .locator("li a[href^='/producteur/']")
        .evaluateAll((links) => links.map((link) => link.getAttribute("href") as string))
      path = hrefs.find((href) => !sitemap.includes(`${href}</loc>`))
      if (path) {
        break
      }
    }
    test.skip(!path, "tous les producteurs listés ont une annonce en ligne")

    await page.goto(path!)
    await expect(page.getByRole("heading", { level: 2, name: "Aucune annonce en ligne" })).toBeVisible()
    await expect(page.locator("meta[name='robots']")).toHaveAttribute("content", /noindex/)
    await expect(page.locator("meta[property='og:image']")).toHaveAttribute("content", /opengraph\.jpg$/)
  })

  test("la rue et la ville sont lues dans l'adresse d'un producteur", () => {
    expect(splitAddress("12 rue des Lilas, 33000 Bordeaux, France")).toEqual({
      street: "12 rue des Lilas",
      postalCode: "33000",
      city: "Bordeaux",
    })
    expect(splitAddress("Rue de la Pique, Najac, France")).toEqual({ street: "Rue de la Pique", city: "Najac" })
    expect(splitAddress("33000 Bordeaux Cedex")).toEqual({ postalCode: "33000", city: "Bordeaux" })
    expect(splitAddress("La Ferme\n33000 Bordeaux")).toEqual({
      street: "La Ferme",
      postalCode: "33000",
      city: "Bordeaux",
    })
    // sans code postal ni « France », ou avec un numéro à la place de la ville : pas de ville
    expect(splitAddress("derrière l'église")).toEqual({})
    expect(splitAddress("12 chemin des Prés, France")).toEqual({})
    expect(atCity("Le Havre")).toBe("au Havre")
    expect(atCity("Les Herbiers")).toBe("aux Herbiers")
    expect(atCity("La Rochelle")).toBe("à La Rochelle")
  })

  test("les pages de connexion, d'inscription et de mot de passe oublié ne sont pas indexées", async ({ page }) => {
    for (const path of ["/connexion", "/inscription", "/mot-de-passe-oublie"]) {
      await page.goto(path)
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/)
    }
  })

  test("toutes les recherches ont la même adresse de référence", async ({ page }) => {
    await page.goto(`${SEARCH_URL}&what=legumes`)
    const canonical = await page.locator("link[rel='canonical']").getAttribute("href")
    const url = new URL(canonical as string)
    expect(url.pathname).toBe("/recherche")
    expect(url.search).toBe("")
  })

  test("le plan du site ne propose que des producteurs ayant une annonce en ligne", async ({ page, request }) => {
    const response = await request.get("/sitemap.xml")
    expect(response.ok()).toBe(true)
    const xml = await response.text()
    expect(xml).not.toContain("/connexion</loc>")
    expect(xml).not.toContain("/inscription</loc>")

    const producerPath = xml.match(/<loc>[^<]*(\/producteur\/[^<]+)<\/loc>/)?.[1]
    expect(producerPath).toBeTruthy()
    // le plan ne liste que les annonces en ligne : une des annonces du producteur doit y figurer
    await page.goto(producerPath as string)
    const ads = page.locator("a[href^='/annonce/']")
    await ads.first().waitFor({ timeout: 10000 })
    const hrefs = await ads.evaluateAll((links) => links.map((link) => link.getAttribute("href")))
    expect(hrefs.some((ad) => ad && xml.includes(`${ad}</loc>`))).toBe(true)
  })

  test("le lien « Notre charte » du pied de page ouvre la charte du site", async ({ page }) => {
    await page.goto("/")
    // le bandeau cookies recouvre le pied de page tant qu'aucun choix n'est fait
    await page.getByRole("button", { name: "Refuser" }).click()
    await page.getByRole("link", { name: "Notre charte" }).click()
    await expect(page).toHaveURL(/\/charte$/)
    await expect(
      page.getByRole("heading", { name: "Charte de respect de la vie privée – leschouxdacote.fr" }),
    ).toBeVisible()
    await expect(page.getByRole("cell", { name: "Vercel", exact: true })).toBeVisible()
    await expect(page.getByRole("link", { name: "contact@leschouxdacote.fr" }).first()).toHaveAttribute(
      "href",
      "mailto:contact@leschouxdacote.fr",
    )
  })

  test("le lien « Assistance » du pied de page ouvre l'aide du site, dont la recherche filtre les sujets", async ({
    page,
  }) => {
    await page.goto("/")
    await page.getByRole("button", { name: "Refuser" }).click()
    await page.getByRole("link", { name: "Assistance" }).click()
    await expect(page).toHaveURL(/\/aide$/)
    await expect(page.getByRole("heading", { name: "Aide en ligne" })).toBeVisible()
    // exact : « Modifier ou republier une annonce » contient aussi « publier une annonce »
    await expect(page.getByRole("link", { name: "Publier une annonce", exact: true })).toBeVisible()

    // sans accent : « creneau » trouve « Créer des créneaux de retrait »
    await page.getByRole("searchbox", { name: "Rechercher un sujet" }).fill("creneau")
    await expect(page.getByRole("link", { name: "Créer des créneaux de retrait" })).toBeVisible()
    await expect(page.getByRole("link", { name: "Gérer ses favoris et ses alertes" })).toHaveCount(0)

    await page.getByRole("link", { name: "Créer des créneaux de retrait" }).click()
    await expect(page).toHaveURL(/\/aide\/creneaux$/)
    await page.getByRole("link", { name: "← Retour à l'aide" }).click()
    await expect(page).toHaveURL(/\/aide$/)
  })

  test("la FAQ de l'aide renvoie aux CGU pour la publication", async ({ page }) => {
    await page.goto("/aide/faq")
    await expect(page.getByText("La consultation est gratuite.")).toBeVisible()
    await expect(page.getByRole("link", { name: "CGU", exact: true }).first()).toHaveAttribute("href", "/cgu")
    await expect(page.getByText(/3 (premiers )?mois/)).toHaveCount(0)
  })

  test("l'inscription propose un lien « Besoin d'aide ? » vers sa page d'aide", async ({ page }) => {
    await page.goto("/inscription")
    await expect(page.getByRole("link", { name: "Besoin d'aide ?" })).toHaveAttribute("href", "/aide/creer-son-compte")
  })

  test("le bandeau cookies retient le refus et revient via « Modifier mon choix »", async ({ page }) => {
    await page.goto("/")
    const banner = page.getByRole("region", { name: "Cookies" })
    await expect(banner).toBeVisible()
    await expect(banner.getByRole("button", { name: "Accepter" })).toBeVisible()
    await banner.getByRole("button", { name: "Refuser" }).click()
    await expect(banner).toBeHidden()
    expect((await page.context().cookies()).filter((cookie) => cookie.name.startsWith("_ga"))).toHaveLength(0)

    await page.reload()
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
    await expect(banner).toBeHidden()

    await page.goto("/charte")
    await page.getByRole("button", { name: "Modifier mon choix" }).click()
    await expect(banner).toBeVisible()
  })

  test("une annonce inexistante répond 404 « Page introuvable »", async ({ page }) => {
    const response = await page.goto("/annonce/test-e2e-inexistant")
    expect(response?.status()).toBe(404)
    await expect(page.getByText("Page introuvable")).toBeVisible()
  })

  test("en mobile, la recherche bascule entre liste et carte", async ({ page }) => {
    await page.setViewportSize({ width: 400, height: 800 })
    await page.goto(SEARCH_URL)
    await expect(page.getByRole("button", { name: "Carte" })).toBeVisible()
    await page.getByRole("button", { name: "Carte" }).click()
    await expect(page.locator(".mapboxgl-canvas").first()).toBeVisible({ timeout: 20000 })
    await expect(page.getByRole("button", { name: "Liste" })).toBeVisible()
  })

  test("la page Actualité met en avant l'article sur la réservation et permet de le lire", async ({ page }) => {
    await page.goto("/actualite")
    const firstArticle = page.locator("a[href^='/actualite/']").first()
    await expect(firstArticle).toHaveAttribute("href", "/actualite/reservation-et-nouveautes-2026")
    await firstArticle.click()
    await expect(page).toHaveURL(/\/actualite\/reservation-et-nouveautes-2026$/)
    await expect(
      page.getByRole("heading", {
        name: "Nouveau : réservez vos produits locaux sur créneaux, et découvrez toutes les nouveautés !",
      }),
    ).toBeVisible()
    await expect(page.getByText(/commission/i)).toHaveCount(0)
    await expect(page.getByRole("link", { name: /créer des créneaux/i })).toHaveAttribute("href", "/aide/creneaux")
  })

  test("la page plan de communication est réservée aux administrateurs", async ({ page }) => {
    await page.goto("/plan-de-communication")
    // Visiteur anonyme : renvoyé vers la connexion, le contenu du plan n'est jamais affiché.
    await expect(page).toHaveURL(/\/connexion\?next=\/plan-de-communication/)
    await expect(page.getByRole("heading", { name: /Modèle de newsletter/ })).toHaveCount(0)
  })

  test("les pages d'administration ne livrent pas leur contenu avant la vérification du compte", async ({
    request,
  }) => {
    // La page envoyée au navigateur ne contient que le chargement : rien n'apparaît le temps de la redirection.
    const plan = await (await request.get("/plan-de-communication")).text()
    expect(plan).not.toContain("Modèle de newsletter")
    expect(plan).not.toContain("Calendrier de publication")
    const csv = await (await request.get("/csv-export")).text()
    expect(csv).not.toContain("Export des CSVs</h1>")
  })

  test("l'envoi de la newsletter aux utilisateurs est refusé sans compte administrateur", async ({ request }) => {
    const summary = await request.get("/api/newsletter-send?audience=all")
    expect(summary.status()).toBe(403)

    // Plusieurs destinataires d'un coup : toujours refusé sans administrateur, et rien n'est envoyé.
    const send = await request.post("/api/newsletter-send", { data: { uids: ["exemple-1", "exemple-2"] } })
    expect(send.status()).toBe(403)
    expect(await send.json()).not.toHaveProperty("sent")
  })

  test("la page des newsletters est réservée aux administrateurs", async ({ page }) => {
    await page.goto("/newsletters")
    await expect(page).toHaveURL(/\/connexion\?next=\/newsletters/)
    await expect(page.getByRole("heading", { name: "Newsletters" })).toHaveCount(0)

    await page.goto("/newsletters/annonces-en-chiffres-2026-12")
    await expect(page).toHaveURL(/\/connexion\?next=\/newsletters\/annonces-en-chiffres-2026-12/)
    await expect(page.getByRole("heading", { name: /Vos annonces en chiffres/ })).toHaveCount(0)
  })

  test("les pages des newsletters ne livrent pas leur contenu avant la vérification du compte", async ({ request }) => {
    const list = await (await request.get("/newsletters")).text()
    expect(list).not.toContain("Toutes les newsletters")
    expect(list).not.toContain("Ouvrir</a>")
    for (const id of ["reservation-2026", "annonces-en-chiffres-2026-12"]) {
      const detail = await (await request.get(`/newsletters/${id}`)).text()
      expect(detail).not.toContain("Relire l&#x27;e-mail")
      expect(detail).not.toContain("Envoyer la newsletter")
    }
  })

  test("l'aperçu et l'envoi du bilan des vues aux producteurs sont refusés sans compte administrateur", async ({
    request,
  }) => {
    const campaign = "annonces-en-chiffres-2026-12"
    const summary = await request.get(`/api/newsletter-send?campaign=${campaign}`)
    expect(summary.status()).toBe(403)

    const send = await request.post("/api/newsletter-send", { data: { campaign, uids: ["exemple-1"] } })
    expect(send.status()).toBe(403)
    expect(await send.json()).not.toHaveProperty("sent")

    const preview = await request.get(`/api/newsletter-preview?campaign=${campaign}&uid=exemple-1`)
    expect(preview.status()).toBe(403)
    expect(await preview.json()).not.toHaveProperty("html")

    const test = await request.post("/api/newsletter-preview", {
      data: { campaign, uid: "exemple-1", email: "exemple@example.com" },
    })
    expect(test.status()).toBe(403)
  })

  test("la page de désinscription newsletter s'affiche sans indexation", async ({ page }) => {
    await page.goto("/desinscription-newsletter?uid=exemple&token=jeton")
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/)
    await expect(page.getByRole("heading", { name: "Désinscription des actualités" })).toBeVisible()
    await expect(page.getByRole("button", { name: "Confirmer ma désinscription" })).toBeVisible()
  })

  test("la remise en ligne refuse un lien invalide, sans prolonger l'annonce", async ({ page, request }) => {
    const refused = await request.post("/api/relaunch", { data: { e: "exemple", p: "exemple", d: 30, t: "jeton" } })
    expect(refused.status()).toBe(200)
    expect(await refused.json()).toEqual({ status: "invalid" })

    await page.goto("/remise-en-ligne?e=exemple&p=exemple&d=30&t=jeton")
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/)
    await expect(page.getByRole("heading", { name: "Remettre mon annonce en ligne" })).toBeVisible()
    await expect(page.getByText("Ce lien est invalide, ou l'annonce n'existe plus.")).toBeVisible()
  })

  test("l'exemple d'e-mail de relance est refusé sans compte administrateur", async ({ request }) => {
    const response = await request.post("/api/relaunch-sample", { data: { type: "reminder" } })
    expect(response.status()).toBe(403)
  })
})
