import { spawnSync } from "node:child_process"
import { createRequire } from "node:module"

const args = process.argv.slice(2)
if (args.length !== 0) {
  console.error("Uso: pnpm test:visual:update")
  process.exitCode = 2
} else {
  console.log("Generando sólo candidatas PNG en tests/visual/candidatas/. Revisión humana requerida antes de aprobarlas.")
  const require = createRequire(import.meta.url)
  const playwrightCli = require.resolve("@playwright/test/cli")
  const result = spawnSync(process.execPath, [
    playwrightCli, "test",
    "--config", "playwright.visual.config.ts",
    "--grep", "captura de píxeles",
    "--update-snapshots=all",
  ], {
    env: { ...process.env, VIBE_VISUAL_CANDIDATAS: "1" },
    stdio: "inherit",
  })
  if (result.error) {
    console.error(`No se pudo iniciar Playwright: ${result.error.message}`)
    process.exitCode = 1
  } else {
    process.exitCode = result.status ?? 1
  }
}
