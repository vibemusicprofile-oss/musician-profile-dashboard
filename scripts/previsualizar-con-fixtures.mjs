// Abre la web pública con los datos ficticios de las pruebas E2E, sin Docker ni
// credenciales:  node scripts/previsualizar-con-fixtures.mjs [puerto]
// Usa puertos propios para no chocar con `pnpm test:e2e`.
import { spawn } from "node:child_process"

const puerto = process.argv[2] ?? "3105"
const puertoSupabase = "54989"
const env = {
  ...process.env,
  NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${puertoSupabase}`,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "clave-de-relleno-para-e2e",
  NEXT_PUBLIC_R2_PUBLIC_URL: "https://ejemplo.r2.dev",
  NEXT_PUBLIC_SITE_URL: `http://127.0.0.1:${puerto}`,
  // Relleno, igual que en playwright.config.ts. No sirve fuera de esta máquina.
  ANONYMOUS_RATE_LIMIT_KEY: "e".repeat(64),
  ANONYMOUS_RATE_LIMIT_KEY_ID: "e2e-fixture-v1",
}

const procesos = [
  ["tests/e2e/fixtures/servidor-supabase.mjs", puertoSupabase],
  ["node_modules/next/dist/bin/next", "dev", "-p", puerto],
].map(args => spawn(process.execPath, args, { env, stdio: "inherit" }))

const cerrar = () => procesos.forEach(proceso => proceso.kill())
for (const proceso of procesos) proceso.on("exit", codigo => { cerrar(); process.exitCode ??= codigo ?? 0 })
process.on("SIGINT", cerrar)
process.on("SIGTERM", cerrar)
