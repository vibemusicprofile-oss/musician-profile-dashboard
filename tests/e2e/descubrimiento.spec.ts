import { test, expect } from "@playwright/test"
import AxeBuilder from "@axe-core/playwright"
import { aislarRedExterna, PERFIL_EMBEDS, PERFIL_FIXTURE, PERFIL_SUSPENDIDO } from "./fixtures/seed"

test.beforeEach(async ({ page }) => {
  await aislarRedExterna(page)
  await page.goto("/")
  await page.waitForLoadState("networkidle")
})

test("secciones con etiquetas visibles y teclado; vuelve al feed sin perder sus capacidades", async ({ page }) => {
  const navigation = page.getByRole("navigation", { name: "Secciones de Vibe Matiz" })
  const services = navigation.getByRole("button", { name: "Servicios", exact: true })
  await expect(services).toHaveText("Servicios")
  await services.focus()
  await page.keyboard.press("Enter")
  await expect(services).toHaveAttribute("aria-pressed", "true")
  await expect(page.getByRole("heading", { name: "Servicios musicales" })).toBeVisible()
  await page.keyboard.press("Tab")
  await expect(navigation.getByRole("button", { name: "Productos" })).toBeFocused()
  await page.keyboard.press("Enter")
  await expect(page.getByRole("heading", { name: "Productos de artistas" })).toBeVisible()
  await navigation.getByRole("button", { name: "Descubrir" }).click()
  await expect(page.getByRole("button", { name: "Reproducir", exact: true }).first()).toBeVisible()
  for (const button of await navigation.getByRole("button").all()) {
    const box = await button.boundingBox()
    expect(box?.height).toBeGreaterThanOrEqual(44)
    expect(box?.width).toBeGreaterThanOrEqual(44)
  }
})

test("el feed sustituye una portada inaccesible por un estado visible", async ({ page }) => {
  await page.route("**/api/media/images/single-prueba.png", route => route.fulfill({ status: 404 }))
  await page.goto("/")
  await expect(page.getByText("Portada no disponible", { exact: true })).toBeVisible()
  await expect(page.getByRole("button", { name: "Reproducir", exact: true }).filter({ hasText: "Portada no disponible" })).toBeVisible()
})

for (const section of [
  { name: "Servicios", filter: /^Producción musical/, reset: "Ver todos los servicios", count: "1 perfil cargado" },
  { name: "Productos", filter: /^Instrumentos/, reset: "Ver todos los productos", count: "2 perfiles cargados" },
]) {
  test(`${section.name}: recupera resultados vacíos y conserva el filtro al cambiar de sección`, async ({ page }) => {
    const navigation = page.getByRole("navigation", { name: "Secciones de Vibe Matiz" })
    const countAnnouncement = page.getByRole("status").filter({ hasText: /\d+ perfil(?:es)? cargados?/ })
    await navigation.getByRole("button", { name: section.name, exact: true }).click()
    await expect(countAnnouncement).toContainText(section.count)
    await page.getByRole("button", { name: section.filter }).filter({ visible: true }).click()
    await expect(countAnnouncement).toContainText("0 perfiles cargados")
    await expect(page.getByRole("heading", { name: "No hay coincidencias para mostrar" })).toBeVisible()
    await navigation.getByRole("button", { name: "Descubrir" }).click()
    await navigation.getByRole("button", { name: section.name, exact: true }).click()
    await expect(page.getByRole("button", { name: section.filter }).filter({ visible: true })).toHaveAttribute("aria-pressed", "true")
    await page.getByRole("button", { name: section.reset, exact: true }).click()
    await expect(countAnnouncement).toContainText(section.count)
    const region = page.getByRole("region", {
      name: section.name === "Servicios" ? "Servicios musicales" : "Productos de artistas",
    })
    await expect(region.locator(`a[href="/${PERFIL_SUSPENDIDO.username}/tienda"]`)).toHaveCount(0)
    const card = region.locator(`a[href="/${PERFIL_FIXTURE.username}/tienda"]`)
    await expect(card).toHaveCount(1)
    if (section.name === "Productos") {
      await expect(region.locator(`a[href="/${PERFIL_EMBEDS.username}/tienda"]`)).toHaveCount(1)
    }
    await card.focus()
    await page.keyboard.press("Enter")
    await expect(page).toHaveURL(new RegExp(`/${PERFIL_FIXTURE.username}/tienda$`))
  })
}

test("las áreas nuevas de descubrimiento pasan axe con contraste y WCAG 2.2 AA", async ({ page }) => {
  const warnings: string[] = []
  page.on("pageerror", (error) => warnings.push(error.message))
  page.on("console", (message) => { if (["warning", "error"].includes(message.type())) warnings.push(message.text()) })
  for (const name of ["Servicios", "Productos"]) {
    await page.getByRole("navigation", { name: "Secciones de Vibe Matiz" }).getByRole("button", { name, exact: true }).click()
    const { violations } = await new AxeBuilder({ page })
      .include('nav[aria-label="Secciones de Vibe Matiz"]')
      .include('[aria-label="Filtrar el feed"]')
      .include('[aria-labelledby="discovery-title"]')
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
      .analyze()
    expect(violations).toEqual([])
  }
  expect(warnings).toEqual([])
})

test("los roles se filtran en dos pasos, también con teclado", async ({ page }) => {
  const filtro = (name: RegExp) => page.getByRole("button", { name }).filter({ visible: true })
  // Quien es Cantante aparece en su familia y en Músico, pero no en DJ.
  await filtro(/^Interpretación/).focus()
  await page.keyboard.press("Enter")
  await expect(filtro(/^Interpretación/)).toHaveAttribute("aria-pressed", "true")
  await expect(filtro(/^Interpretación/)).toBeFocused()
  await expect(page.getByRole("button", { name: "Reproducir", exact: true }).first()).toBeVisible()

  await filtro(/^Músico/).click()
  await expect(page.getByRole("button", { name: "Reproducir", exact: true }).first()).toBeVisible()

  await filtro(/^DJ/).click()
  await expect(page.getByRole("heading", { name: "Todavía no hay contenido de DJ" })).toBeVisible()
  await expect(page.getByRole("link", { name: "Ver todos en el directorio" })).toHaveAttribute("href", "/explorar?rol=djs")

  // Volver a tocar el rol sube a su familia, no al inicio.
  await filtro(/^DJ/).click()
  await expect(filtro(/^Interpretación/)).toHaveAttribute("aria-pressed", "true")
  await filtro(/^(Todo el feed|Volver)/).click()
  await expect(filtro(/^Visual y digital/)).toBeVisible()
})

test("el directorio acepta una familia y un rol general", async ({ page }) => {
  const perfil = page.getByRole("link", { name: "Ver el perfil de Artista de Prueba" })
  for (const rol of ["familia-interpretacion", "musicos", "cantantes"]) {
    await page.goto(`/explorar?rol=${rol}`)
    await expect(page.getByRole("combobox", { name: "Rol" })).toHaveValue(rol)
    await expect(perfil).toBeVisible()
  }
  // La referencia ARIA no incluye las opciones que van dentro de <optgroup>.
  for (const [campo, grupos, opciones] of [["Rol", 5, 30], ["Servicio", 7, 20]] as const) {
    const selector = page.getByRole("combobox", { name: campo })
    await expect(selector.locator("optgroup")).toHaveCount(grupos)
    await expect(selector.locator("option")).toHaveCount(opciones)
  }
  await page.goto("/explorar?rol=djs")
  await expect(page.getByRole("heading", { name: "No hay coincidencias" })).toBeVisible()
})

test("en un móvil bajo el disco y los controles quedan debajo de los filtros", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 667 })
  await page.getByRole("button", { name: "Solo lo necesario", exact: true }).click()
  const filters = await page.getByRole("group", { name: "Filtrar el feed" }).boundingBox()
  const playButtons = page.getByRole("button", { name: "Reproducir", exact: true })
  const cover = await playButtons.first().boundingBox()
  const controls = await playButtons.nth(1).boundingBox()
  expect(filters).not.toBeNull()
  expect(cover).not.toBeNull()
  expect(controls).not.toBeNull()
  expect(cover!.y).toBeGreaterThanOrEqual(filters!.y + filters!.height)
  // Aunque aparezca un aviso (p. ej. audio no disponible), los controles siguen
  // alcanzables dentro de la pantalla sin quedar encima de los filtros.
  await playButtons.nth(1).scrollIntoViewIfNeeded()
  const reachable = await playButtons.nth(1).boundingBox()
  expect(reachable!.y).toBeGreaterThanOrEqual(filters!.y + filters!.height)
  expect(reachable!.y + reachable!.height).toBeLessThanOrEqual(667)
})
