import { expect, test, type Page } from "@playwright/test"
import AxeBuilder from "@axe-core/playwright"
import { aislarRedExterna } from "./fixtures/seed"
import { CLAVE_CONSENTIMIENTO } from "../../lib/consentimiento-cookies"
import { iniciarSesionFicticia, USUARIO_FICTICIO } from "./fixtures/sesion-ficticia"

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" }
const lista = (page: Page) => page.getByRole("region", { name: "Haz que te encuentren" })
const instalar = (page: Page) => page.getByRole("complementary", { name: "Instalar la app" })

/** Sustituye la respuesta de Supabase que recibe el navegador para esa ruta. */
async function responder(page: Page, ruta: RegExp, cuerpo: unknown) {
  await page.route(ruta, route => route.request().method() === "OPTIONS" ? route.fallback()
    : route.fulfill({ status: 200, headers: CORS, contentType: "application/json", body: JSON.stringify(cuerpo) }))
}

async function abrirEditor(page: Page) {
  await page.goto("/dashboard")
  await expect(page.locator('[data-bloque-de-lienzo="hero"]')).toBeVisible({ timeout: 30_000 })
}

const accesible = async (page: Page, selector: string) => {
  const { violations } = await new AxeBuilder({ page }).include(selector).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze()
  expect(violations).toEqual([])
}

test.beforeEach(async ({ page, context, baseURL }) => {
  test.slow()
  await aislarRedExterna(page)
  await context.addInitScript(clave => localStorage.setItem(clave, "rechazado"), CLAVE_CONSENTIMIENTO)
  await iniciarSesionFicticia(context, baseURL!)
})

test("muestra lo que falta según los datos y lleva a cada paso", async ({ page }) => {
  await responder(page, /\/rpc\/my_followed_profiles/, ["00000000-0000-0000-0000-000000000003"])
  await abrirEditor(page)
  await expect(lista(page).getByRole("listitem")).toHaveCount(6)
  // El perfil de prueba tiene rol, ciudad y canción; sigue a uno y no registró huellas.
  await expect(lista(page).getByText("Elige tu rol: listo")).toBeVisible()
  await expect(lista(page).getByText("Indica tu ciudad: listo")).toBeVisible()
  await expect(lista(page).getByText("Sube tu primera canción: listo")).toBeVisible()
  await expect(lista(page).getByText("Llevas 1 de 3.")).toBeVisible()
  await expect(lista(page).getByRole("link", { name: /^Registra una huella/ })).toHaveAttribute("href", "/perfil/legal")
  await accesible(page, "section[aria-labelledby=bienvenida-titulo]")
  await page.screenshot({ path: test.info().outputPath("bienvenida.png") })
  await lista(page).getByRole("link", { name: /^Sigue a tres músicos/ }).click()
  await expect(page).toHaveURL(/\/explorar$/)
})

test("quien aún no publica ve primero la guía, y después lo que sigue", async ({ page }) => {
  await responder(page, /\/rest\/v1\/profile_blocks/, [])
  await abrirEditor(page)
  await expect(page.getByRole("region", { name: "Prepara tu primera publicación" })).toBeVisible()
  await expect(lista(page)).toHaveCount(0)
  await page.getByRole("button", { name: "Ocultar guía" }).click()
  await expect(lista(page).getByText("1 de 6 listos")).toBeVisible()
  await page.screenshot({ path: test.info().outputPath("bienvenida-nueva.png") })
  await lista(page).getByRole("button", { name: /^Indica tu ciudad/ }).click()
  await expect(page.getByRole("textbox", { name: "Nombre del artista" })).toBeVisible()
})

test("al ocultarla no reaparece, tampoco en otro navegador", async ({ page }) => {
  let metadatos: Record<string, unknown> = {}
  await page.route(/\/auth\/v1\/user/, async route => {
    if (route.request().method() === "OPTIONS") return route.fallback()
    if (route.request().method() === "PUT") metadatos = { ...metadatos, ...route.request().postDataJSON().data }
    await route.fulfill({ status: 200, headers: CORS, contentType: "application/json", body: JSON.stringify({
      id: USUARIO_FICTICIO, aud: "authenticated", role: "authenticated", email: "ficticia@example.test",
      app_metadata: {}, user_metadata: metadatos, created_at: "2026-01-10T12:00:00Z" }) })
  })
  await abrirEditor(page)
  await lista(page).getByRole("button", { name: "No volver a mostrar" }).click()
  await expect(lista(page)).toHaveCount(0)
  await expect.poll(() => metadatos).toEqual({ bienvenida_oculta: true })

  // Sin la copia local, la decisión llega con la cuenta.
  await page.evaluate(() => localStorage.clear())
  const datos = page.waitForResponse(/\/auth\/v1\/user/)
  await abrirEditor(page)
  await datos
  await page.waitForTimeout(1_000)
  await expect(lista(page)).toHaveCount(0)
})

test("desaparece cuando todo está completo", async ({ page }) => {
  await responder(page, /\/rest\/v1\/profile_blocks/, [
    { id: 1, block_type: "hero", position_index: 0, content: { name: "Ana Ficticia", location: "Cusco", image: "/api/media/images/a.png" } },
    { id: 2, block_type: "single", position_index: 1, content: { title: "Tema", audioUrl: "/api/media/audio/a.mp3" } },
  ])
  await responder(page, /\/rpc\/my_followed_profiles/, ["1", "2", "3"])
  const huellas = page.waitForResponse(/\/rest\/v1\/author_certificates/)
  await responder(page, /\/rest\/v1\/author_certificates/, [{ id: 1 }])
  await abrirEditor(page)
  await huellas
  await page.waitForTimeout(500)
  await expect(lista(page)).toHaveCount(0)
})

test("si no puede calcular el progreso, no inventa uno", async ({ page }) => {
  const fallo = page.waitForEvent("requestfailed", pedido => pedido.url().includes("author_certificates"))
  await page.route(/\/rest\/v1\/author_certificates/, route => route.abort())
  await abrirEditor(page)
  await fallo
  await page.waitForTimeout(500)
  await expect(lista(page)).toHaveCount(0)
})

test("el aviso para instalar sólo sale si se puede y se descarta para siempre", async ({ page }) => {
  await abrirEditor(page)
  const ofrecer = () => page.evaluate(() => { window.dispatchEvent(Object.assign(new Event("beforeinstallprompt", { cancelable: true }),
    { prompt: async () => {}, userChoice: Promise.resolve({ outcome: "accepted" }) })) })
  await expect(instalar(page)).toHaveCount(0)
  await ofrecer()
  await expect(instalar(page).getByRole("button", { name: "Instalar" })).toBeVisible()
  await accesible(page, "aside[aria-label='Instalar la app']")
  await instalar(page).scrollIntoViewIfNeeded()
  await page.screenshot({ path: test.info().outputPath("instalar.png") })
  await instalar(page).getByRole("button", { name: "No mostrar más" }).click()
  await expect(instalar(page)).toHaveCount(0)
  await abrirEditor(page)
  await ofrecer()
  await expect(instalar(page)).toHaveCount(0)
})

test.describe("en iPhone", () => {
  test.use({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1" })
  test("explica cómo agregarla al inicio", async ({ page }) => {
    await abrirEditor(page)
    await expect(instalar(page)).toContainText("abre el menú Compartir y elige «Agregar a inicio»")
    await expect(instalar(page).getByRole("button", { name: "Instalar" })).toHaveCount(0)
    await page.screenshot({ path: test.info().outputPath("iphone.png") })
  })
})
