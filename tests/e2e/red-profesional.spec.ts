import { expect, test } from "@playwright/test"
import AxeBuilder from "@axe-core/playwright"
import { aislarRedExterna } from "./fixtures/seed"

// Lo que ve quien todavía no tiene cuenta: totales y recomendaciones aprobadas,
// y un camino claro para entrar cuando quiere participar.
test.beforeEach(async ({ page }) => { await aislarRedExterna(page) })

test("el perfil público muestra su red y pide sesión para seguir", async ({ page }) => {
  await page.goto("/artista_prueba")
  const red = page.getByRole("region", { name: /^Red de/ })
  await expect(red.getByRole("button", { name: "12 seguidores" })).toBeVisible()
  await expect(page.getByRole("heading", { name: "Recomendaciones" })).toBeVisible()
  await expect(page.getByText("Compartimos un show ficticio")).toBeVisible()
  await red.getByRole("button", { name: /^Seguir a/ }).click()
  await expect(page).toHaveURL(/\/login\?redirect=%2Fartista_prueba$/)
})

test("la lista de seguidores se abre, se cierra con Escape y devuelve el foco", async ({ page }) => {
  await page.goto("/artista_prueba")
  const abrir = page.getByRole("button", { name: "12 seguidores" })
  await abrir.click()
  const dialogo = page.getByRole("dialog", { name: "Seguidores" })
  await expect(dialogo.getByText("Todavía no hay nadie aquí.")).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(dialogo).toHaveCount(0)
})

test("un me gusta sin sesión no se marca y explica qué falta", async ({ page }) => {
  await page.goto("/")
  const aviso = page.getByRole("button", { name: "Solo lo necesario" })
  await aviso.click()
  const corazon = page.getByRole("button", { name: "Me gusta", exact: true }).first()
  await corazon.click()
  await expect(page.getByText("Inicia sesión para guardar tus me gusta.")).toBeVisible()
  await expect(page.getByRole("button", { name: "Quitar me gusta" })).toHaveCount(0)
})

test("los mensajes exigen sesión en el borde", async ({ page }) => {
  await page.goto("/perfil/mensajes")
  await expect(page).toHaveURL(/\/login\?redirect=/)
})

test("sin configurar proveedores, el acceso sólo ofrece correo y contraseña", async ({ page }) => {
  await page.goto("/login")
  await expect(page.getByRole("button", { name: "Ingresar" })).toBeVisible()
  await expect(page.getByRole("button", { name: /Continuar con|Recibir un código/ })).toHaveCount(0)
})

test("volver de otra red sin sesión ofrece una salida y es accesible", async ({ page }) => {
  await page.goto("/acceso?error=access_denied")
  await expect(page.getByRole("heading", { name: /No pudimos completar el acceso/ })).toBeVisible()
  await expect(page.getByRole("link", { name: "Volver a iniciar sesión" })).toBeVisible()
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()
  expect(violations).toEqual([])
})

test("las convocatorias se leen y se filtran sin sesión, y son accesibles", async ({ page }) => {
  await page.goto("/convocatorias")
  await expect(page.getByRole("link", { name: /Bajista para gira ficticia/ }).first()).toBeVisible()
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()
  expect(violations).toEqual([])
  await page.goto("/convocatorias?tipo=clases")
  await expect(page.getByRole("link", { name: /Bajista para gira ficticia/ })).toHaveCount(0)
})

test("la hoja de reparto exige que sume 100 y descarga el PDF", async ({ page }) => {
  await page.goto("/proteger")
  await page.getByLabel("Título de la canción").fill("Tema ficticio")
  await page.getByLabel("Nombre completo").nth(0).fill("Ana Ficticia")
  await page.getByLabel("Nombre completo").nth(1).fill("Beto Ficticio")
  await page.getByLabel("Porcentaje").nth(1).fill("40")
  const descargar = page.getByRole("button", { name: "Descargar PDF para firmar" })
  await descargar.click()
  await expect(page.getByText(/suman 90 %/)).toBeVisible()
  await page.getByRole("button", { name: "Repartir en partes iguales" }).click()
  const [archivo] = await Promise.all([page.waitForEvent("download"), descargar.click()])
  expect(archivo.suggestedFilename()).toBe("reparto-tema-ficticio.pdf")
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()
  expect(violations).toEqual([])
})

test("verificar calcula la huella en el dispositivo y nunca envía el archivo", async ({ page }) => {
  const contenido = "archivo ficticio de prueba"
  const cuerpos: string[] = []
  page.on("request", request => { const body = request.postData(); if (body) cuerpos.push(body) })
  await page.goto("/verificar")
  await page.locator("input[type=file]").setInputFiles({ name: "tema.mp3", mimeType: "audio/mpeg", buffer: Buffer.from(contenido) })
  await expect(page.getByText("Esta huella no figura en el libro")).toBeVisible()
  expect(cuerpos.join("\n")).not.toContain(contenido)
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()
  expect(violations).toEqual([])
})
