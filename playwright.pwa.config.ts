import { defineConfig } from "@playwright/test"
import base from "./playwright.config"

// La app instalable sólo existe en el build de producción: `next dev` sirve
// archivos sin huella y ahí el service worker no se registra. Mismos datos
// ficticios y mismas variables que la suite pública.
//
// PWA_SIN_BUILD=1 reutiliza el `.next` ya construido con estas variables.
const [fixtures, app] = base.webServer as Extract<NonNullable<typeof base.webServer>, unknown[]>
const puerto = Number(process.env.E2E_PORT ?? 3100)
const arrancar = `pnpm exec next start -p ${puerto}`

export default defineConfig({
  ...base,
  testDir: "./tests/pwa",
  fullyParallel: false,
  workers: 1,
  webServer: [fixtures, {
    ...app,
    command: process.env.PWA_SIN_BUILD === "1" ? arrancar : `pnpm exec next build && ${arrancar}`,
    timeout: 600_000,
  }],
})
