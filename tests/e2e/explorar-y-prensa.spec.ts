import { readFile } from "node:fs/promises"
import { test, expect, type Page } from "@playwright/test"
import AxeBuilder from "@axe-core/playwright"
import { aislarRedExterna, PERFIL_FIXTURE } from "./fixtures/seed"

const SUSPENDIDO = "suspendido_prueba"
const RELEASE = "grabacion-de-prueba"

test.beforeEach(async ({ page }) => {
  await aislarRedExterna(page)
})

/** El aviso tapa el pie de la página hasta que la persona responde. */
async function cerrarAviso(page: Page) {
  await page.getByRole("button", { name: "Solo lo necesario", exact: true }).click()
}

async function sinViolaciones(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .include("main")
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze()
  expect(violations).toEqual([])
}

async function sinDesborde(page: Page) {
  const sobra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(sobra).toBeLessThanOrEqual(0)
}

test.describe("directorio", () => {
  test("desde la portada se llega, se busca y los filtros quedan en la URL", async ({ page }) => {
    await page.goto("/")
    await cerrarAviso(page)
    await page.getByRole("link", { name: "Buscar música y músicos" }).click()
    await expect(page).toHaveURL(/\/musica$/)
    await page.getByRole("navigation", { name: "Explorar" }).getByRole("link", { name: "Músicos" }).click()
    await expect(page).toHaveURL(/\/explorar$/)
    await expect(page.getByRole("heading", { level: 1, name: "Encuentra músicos y servicios" })).toBeVisible()

    await page.getByLabel("Ciudad o región").fill("lima")
    await page.getByRole("combobox", { name: "Servicio", exact: true }).selectOption("clases")
    await page.getByRole("combobox", { name: "Modalidad", exact: true }).selectOption("online")
    await page.getByRole("combobox", { name: "Modalidad", exact: true }).press("Tab")
    await page.getByRole("button", { name: "Buscar" }).click()

    await expect(page).toHaveURL(/ciudad=lima/)
    await expect(page).toHaveURL(/servicio=clases/)
    const resultados = page.getByRole("region", { name: "Resultados" })
    await expect(resultados.getByRole("status")).toHaveText("1 perfil")
    await resultados.getByRole("link", { name: /Ver los servicios de/ }).click()
    await expect(page).toHaveURL(new RegExp(`/${PERFIL_FIXTURE.username}/tienda$`))
  })

  test("sin coincidencias explica qué hacer y permite quitar los filtros", async ({ page }) => {
    await page.goto("/explorar?q=zzzzzz")
    await expect(page.getByRole("heading", { name: "No hay coincidencias" })).toBeVisible()
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/)
    await page.getByRole("link", { name: "Quitar filtros" }).click()
    await expect(page.getByRole("heading", { name: "Perfiles para descubrir" })).toBeVisible()
    await expect(page.getByRole("searchbox")).toHaveValue("")
  })

  test("no muestra perfiles suspendidos y un filtro inventado no rompe la página", async ({ page }) => {
    await page.goto("/explorar?rol=inventado&servicio=%3Cscript%3E")
    await expect(page.getByRole("link", { name: new RegExp(`Ver el perfil de ${PERFIL_FIXTURE.display_name}`) })).toBeVisible()
    expect(await page.content()).not.toContain(SUSPENDIDO)
  })

  test("pasa axe y no desborda en un teléfono angosto", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 })
    await page.goto("/explorar")
    await expect(page.getByRole("region", { name: "Perfiles para descubrir" })).toBeVisible()
    await sinDesborde(page)
    await sinViolaciones(page)
  })
})

test.describe("kit de prensa y lanzamiento", () => {
  test("el perfil enlaza al kit, y el kit descarga los créditos con su ISRC", async ({ page }) => {
    await page.goto(`/${PERFIL_FIXTURE.username}`)
    await expect(page.getByRole("button", { name: "Escuchar lanzamiento" })).toBeVisible()
    await page.getByRole("link", { name: "Kit de prensa" }).click()
    await expect(page).toHaveURL(new RegExp(`/${PERFIL_FIXTURE.username}/prensa$`))
    await expect(page.getByRole("heading", { level: 1, name: PERFIL_FIXTURE.display_name })).toBeVisible()

    await cerrarAviso(page)
    const descarga = page.waitForEvent("download")
    await page.getByRole("button", { name: "Créditos en CSV" }).click()
    const archivo = await descarga
    expect(archivo.suggestedFilename()).toBe(`creditos-${PERFIL_FIXTURE.username}.csv`)
    const csv = await readFile(await archivo.path(), "utf8")
    expect(csv).toContain("PEA1B2600001")
    expect(csv).toContain(RELEASE)
  })

  test("la ficha muestra sólo enlaces seguros y datos estructurados válidos", async ({ page }) => {
    await page.goto(`/${PERFIL_FIXTURE.username}/lanzamiento/${RELEASE}`)
    const plataformas = page.getByRole("navigation", { name: "Plataformas" }).getByRole("link")
    await expect(plataformas).toHaveCount(1)
    await expect(plataformas).toHaveAttribute("href", "https://open.spotify.com/track/prueba")
    const datos = JSON.parse(await page.locator('script[type="application/ld+json"]').innerText())
    expect(datos).toMatchObject({ "@type": "MusicRecording", isrcCode: "PEA1B2600001" })
  })

  test("el perfil publica sus datos estructurados", async ({ request }) => {
    const html = await (await request.get(`/${PERFIL_FIXTURE.username}`)).text()
    const json = /<script type="application\/ld\+json">([^<]+)<\/script>/.exec(html)?.[1]
    expect(JSON.parse(json ?? "null")).toMatchObject({
      "@type": "ProfilePage", mainEntity: { "@type": "Person", name: PERFIL_FIXTURE.display_name } })
  })

  test("lo suspendido o inexistente responde 404", async ({ request }) => {
    for (const ruta of [`/${SUSPENDIDO}/prensa`, `/${SUSPENDIDO}/lanzamiento/single`,
      `/${PERFIL_FIXTURE.username}/lanzamiento/no-existe`, "/no_existe_prueba/prensa"]) {
      expect((await request.get(ruta)).status(), ruta).toBe(404)
    }
  })

  for (const [nombre, ruta] of [
    ["kit de prensa", `/${PERFIL_FIXTURE.username}/prensa`],
    ["ficha de lanzamiento", `/${PERFIL_FIXTURE.username}/lanzamiento/${RELEASE}`],
  ]) {
    test(`${nombre}: pasa axe y no desborda en un teléfono angosto`, async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 640 })
      await page.goto(ruta)
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
      await sinDesborde(page)
      await sinViolaciones(page)
    })
  }
})

test("las métricas se pueden permitir y retirar desde la política de cookies", async ({ page }) => {
  await page.goto("/legal/cookies")
  await expect(page.getByText("Cloudflare Web Analytics")).toBeVisible()
  expect(await page.content()).not.toContain("Vercel Analytics")

  await page.getByRole("button", { name: "Permitir métricas", exact: true }).click()
  await expect(page.getByText("aceptaste las métricas de uso")).toBeVisible()
  const recarga = page.waitForEvent("load")
  await page.getByRole("button", { name: "No permitir métricas" }).click()
  await recarga
  await expect(page.getByText("solo lo necesario, sin métricas")).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem("vibe:consentimiento-analitica"))).toBe("rechazado")
})
