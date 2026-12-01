import { test, expect } from "@playwright/test"
import AxeBuilder from "@axe-core/playwright"
import { aislarRedExterna } from "./fixtures/seed"

const SELECTOR = 'button[aria-label="Pausar animaciones"], button[aria-label="Reanudar animaciones"], button[aria-label="Movimiento reducido por la configuración del sistema"]'

test.beforeEach(async ({ page }) => {
  await aislarRedExterna(page)
})

test("la pausa global se guarda y conserva su nombre accesible al navegar", async ({ page }) => {
  await page.goto("/legal")

  const toggle = page.locator(SELECTOR)
  await expect(toggle).toHaveCount(1)
  await expect(toggle).toHaveAccessibleName("Pausar animaciones")
  const before = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()

  await toggle.click()
  await expect(page.getByRole("button", { name: "Reanudar animaciones" })).toHaveAttribute("aria-pressed", "true")
  await expect.poll(() => page.evaluate(() => localStorage.getItem("vimbral-motion-paused"))).toBe("true")
  await page.goto("/login")

  const resumed = page.getByRole("button", { name: "Reanudar animaciones" })
  await expect(resumed).toHaveCount(1)
  await expect(resumed).toHaveAttribute("aria-pressed", "true")
  const after = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()
  const violations = (result: typeof before) => result.violations.map(({ id, nodes }) => ({
    id,
    targets: nodes.map(({ target }) => target).sort((a, b) => a.join(" ").localeCompare(b.join(" "))),
  })).sort((a, b) => a.id.localeCompare(b.id))
  expect(violations(after)).toEqual(violations(before))
})

test("prefers-reduced-motion desactiva el control y anuncia el ajuste del sistema", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.goto("/legal")

  const toggle = page.getByRole("button", { name: "Movimiento reducido por la configuración del sistema" })
  await expect(toggle).toHaveCount(1)
  await expect(toggle).toBeDisabled()
  await expect(toggle).toHaveAttribute("aria-pressed", "true")
  await expect(toggle).toContainText("Movimiento reducido")
  await expect(page.locator(SELECTOR)).toHaveCount(1)
})

test("la carátula permanece centrada en el vinilo al reproducir una pista fixture", async ({ page }) => {
  const sampleRate = 8_000
  const sampleCount = sampleRate * 60
  const wav = Buffer.alloc(44 + sampleCount)
  wav.write("RIFF", 0)
  wav.writeUInt32LE(36 + sampleCount, 4)
  wav.write("WAVEfmt ", 8)
  wav.writeUInt32LE(16, 16)
  wav.writeUInt16LE(1, 20)
  wav.writeUInt16LE(1, 22)
  wav.writeUInt32LE(sampleRate, 24)
  wav.writeUInt32LE(sampleRate, 28)
  wav.writeUInt16LE(1, 32)
  wav.writeUInt16LE(8, 34)
  wav.write("data", 36)
  wav.writeUInt32LE(sampleCount, 40)
  wav.fill(128, 44)
  await page.route("**/api/media/audio/prueba.mp3", (route) => route.fulfill({
    status: 200,
    contentType: "audio/wav",
    headers: { "Access-Control-Allow-Origin": "*" },
    body: wav,
  }))
  await page.goto("/")
  // Este aviso aparece tras hidratar el cliente. La primera interacción
  // deja que el navegador resuelva el intento inicial de reproducción.
  const consent = page.getByRole("button", { name: "Solo lo necesario" })
  await consent.click()
  await expect(consent).toBeHidden()

  const vinyl = page.locator(".vimbral-vinyl-button").first()
  const artwork = vinyl.locator(".vimbral-vinyl-artwork")
  await expect(artwork).toBeVisible()
  if (await vinyl.getAttribute("aria-label") === "Reproducir") await vinyl.click()
  await expect(vinyl).toHaveAttribute("aria-label", "Pausar")

  const buttonBox = await vinyl.boundingBox()
  const discBox = await vinyl.locator(".vimbral-record-disc").boundingBox()
  const artworkBox = await artwork.boundingBox()
  expect(buttonBox).not.toBeNull()
  expect(discBox).not.toBeNull()
  expect(artworkBox).not.toBeNull()
  const discCenterX = discBox!.x + discBox!.width / 2 - buttonBox!.x
  const discCenterY = discBox!.y + discBox!.height / 2 - buttonBox!.y
  const artworkCenterX = artworkBox!.x + artworkBox!.width / 2 - buttonBox!.x
  const artworkCenterY = artworkBox!.y + artworkBox!.height / 2 - buttonBox!.y
  const tolerance = 6 / buttonBox!.width
  expect(Math.abs(artworkCenterX - discCenterX) / buttonBox!.width).toBeLessThanOrEqual(tolerance)
  expect(Math.abs(artworkCenterY - discCenterY) / buttonBox!.width).toBeLessThanOrEqual(tolerance)
})
