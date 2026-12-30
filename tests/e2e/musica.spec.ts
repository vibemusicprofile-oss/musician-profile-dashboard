import { test, expect, type Page } from "@playwright/test"
import AxeBuilder from "@axe-core/playwright"
import { aislarRedExterna, PISTA_FIXTURE, PISTA_SUSPENDIDA } from "./fixtures/seed"

const CANCION = "/cancion/00000000-0000-0000-0000-000000000040"
const LISTA = "/lista/00000000-0000-0000-0000-0000000000f1"

/** Silencio en WAV: el navegador lo reproduce de verdad, sin red ni códecs. */
function silencio(segundos: number): Buffer {
  const frecuencia = 8000, datos = Buffer.alloc(segundos * frecuencia, 128), cabecera = Buffer.alloc(44)
  cabecera.write("RIFF", 0); cabecera.writeUInt32LE(36 + datos.length, 4); cabecera.write("WAVEfmt ", 8)
  cabecera.writeUInt32LE(16, 16); cabecera.writeUInt16LE(1, 20); cabecera.writeUInt16LE(1, 22)
  cabecera.writeUInt32LE(frecuencia, 24); cabecera.writeUInt32LE(frecuencia, 28); cabecera.writeUInt16LE(1, 32); cabecera.writeUInt16LE(8, 34)
  cabecera.write("data", 36); cabecera.writeUInt32LE(datos.length, 40)
  return Buffer.concat([cabecera, datos])
}
async function conAudio(page: Page, segundos = 4) {
  await aislarRedExterna(page)
  await page.route("**/audio/*.mp3", ruta => ruta.fulfill({ status: 200, contentType: "audio/wav", body: silencio(segundos) }))
}
const reproductor = (page: Page) => page.getByRole("region", { name: "Reproductor" })
async function sinViolaciones(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).disableRules(["color-contrast", "link-in-text-block"]).analyze()
  expect(violations.filter(v => v.impact === "serious" || v.impact === "critical").map(v => v.id)).toEqual([])
}

test.beforeEach(async ({ page }) => conAudio(page))

test("el buscador sirve las canciones desde el servidor y nunca las suspendidas", async ({ page, request }) => {
  const html = await (await request.get("/musica")).text()
  expect(html).toContain(PISTA_FIXTURE.title)
  expect(html).not.toContain(PISTA_SUSPENDIDA.title)
  await page.goto("/musica?q=nada-de-esto")
  await expect(page.getByText("No encontramos esa canción")).toBeVisible()
  await page.goto("/musica")
  await sinViolaciones(page)
})

test("la canción tiene página propia con datos para compartir", async ({ page }) => {
  await page.goto(CANCION)
  await expect(page.getByRole("heading", { level: 1, name: PISTA_FIXTURE.title })).toBeVisible()
  await expect(page.getByText("Segundo verso")).toBeVisible()
  await expect(page.locator('meta[property="og:type"]')).toHaveAttribute("content", "music.song")
  expect(await page.locator('script[type="application/ld+json"]').first().textContent()).toContain("MusicRecording")
  await sinViolaciones(page)
  expect((await page.goto("/cancion/00000000-0000-0000-0000-0000000000ff"))?.status()).toBe(404)
})

test("la música sigue al cambiar de página y pasa a la siguiente canción", async ({ page }) => {
  await page.goto("/musica")
  await page.getByRole("button", { name: `Reproducir ${PISTA_FIXTURE.title}` }).click()
  await expect(reproductor(page)).toContainText(PISTA_FIXTURE.title)
  await sinViolaciones(page)
  await page.getByRole("link", { name: "Convocatorias" }).click()
  await expect(page).toHaveURL(/convocatorias/)
  await expect(reproductor(page)).toContainText("Segunda Pista de Prueba", { timeout: 15_000 })
  await expect(reproductor(page).getByRole("button", { name: /Pausar/ })).toBeVisible()
  await reproductor(page).getByRole("button", { name: "Cerrar reproductor" }).click()
  await expect(reproductor(page)).toHaveCount(0)
})

test("al salir del feed la canción continúa en la barra inferior", async ({ page }) => {
  await conAudio(page, 90)
  await page.goto("/")
  // El HTML llega antes que el código: un clic muy temprano todavía no hace nada.
  await expect(async () => {
    await page.getByRole("button", { name: "Reproducir", exact: true }).first().click({ timeout: 1000 }).catch(() => {})
    await expect(page.getByRole("button", { name: "Pausar", exact: true }).first()).toBeVisible({ timeout: 1500 })
  }).toPass()
  await expect(reproductor(page)).toHaveCount(0)
  await page.getByRole("link", { name: "Buscar música y músicos" }).click()
  await expect(page).toHaveURL(/musica/)
  await expect(reproductor(page)).toBeVisible()
})

test("oír la canción registra una escucha, una sola vez", async ({ page }) => {
  const enviadas: string[] = []
  page.on("request", r => { if (r.url().endsWith("/api/metrica")) enviadas.push(r.postData() ?? "") })
  await page.goto(CANCION)
  await page.getByRole("button", { name: "Escuchar" }).click()
  await expect.poll(() => enviadas.length, { timeout: 10_000 }).toBe(1)
  expect(JSON.parse(enviadas[0]).tipo).toBe("escucha")
})

test("una lista pública se escucha sin cuenta; una privada no se revela", async ({ page }) => {
  await page.goto(LISTA)
  await expect(page.getByRole("heading", { level: 1, name: "Lista de Prueba" })).toBeVisible()
  await expect(page.getByRole("button", { name: "Editar" })).toHaveCount(0)
  await sinViolaciones(page)
  await page.goto("/lista/00000000-0000-0000-0000-0000000000f2")
  await expect(page.getByText("Esta lista no está disponible")).toBeVisible()
})

test("la agenda pública carga vacía sin errores", async ({ page }) => {
  await page.goto("/eventos")
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
  await sinViolaciones(page)
})
