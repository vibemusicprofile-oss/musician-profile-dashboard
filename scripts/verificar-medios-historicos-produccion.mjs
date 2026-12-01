// Barrera operativa privada. No es una protección de runtime ni cambia permisos.
// Acepta exclusivamente keys sin atribución por stdin; nunca URLs ni argumentos.
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"

export const EXPECTED_R2_OBJECT_COUNT = 67
export const EXPECTED_STORAGE_OBJECT_COUNT = 63
export const PRODUCTION_ORIGIN = "https://musician-profile-dashboard-iqu5.vercel.app"

const KEY_PATTERN = /^(images|audio|video)\/[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*\.[A-Za-z0-9]{1,10}$/
const DENIED = new Set([401, 403, 404])
const REQUEST_TIMEOUT_MS = 10000

export function parseInventory(input) {
  if (typeof input !== "string") throw new Error("inventario_invalido")
  let inventory
  try { inventory = JSON.parse(input) } catch { throw new Error("inventario_invalido") }
  if (!inventory || !Array.isArray(inventory.r2) || !Array.isArray(inventory.storage)) throw new Error("inventario_invalido")
  if (Object.keys(inventory).sort().join(",") !== "r2,storage") throw new Error("inventario_invalido")
  for (const [source, keys, expected] of [
    ["r2", inventory.r2, EXPECTED_R2_OBJECT_COUNT],
    ["storage", inventory.storage, EXPECTED_STORAGE_OBJECT_COUNT],
  ]) {
    if (keys.length !== expected) throw new Error(`conteo_${source}_invalido`)
    // Storage admite rutas anteriores al esquema de R2. Sus nombres se cotejan
    // localmente y nunca se incorporan a las peticiones de este verificador.
    if (keys.some(key => typeof key !== "string" || !key.trim() || key.length > 1024 ||
      (source === "r2" ? !KEY_PATTERN.test(key) :
        /[:?#\\]/u.test(key) || key.split("/").some(part => !part || part === "." || part === "..")))) {
      throw new Error(`key_${source}_invalida`)
    }
    if (new Set(keys).size !== keys.length) throw new Error(`duplicados_${source}`)
  }
  return inventory
}

function mediaPath(key) {
  return `/api/media/${key.split("/").map(encodeURIComponent).join("/")}`
}

async function request(fetchImpl, path, method) {
  return fetchImpl(new URL(path, PRODUCTION_ORIGIN), {
    method,
    redirect: "manual",
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    headers: { "Cache-Control": "no-cache" },
  })
}

async function denied(fetchImpl, path, method) {
  try {
    const response = await request(fetchImpl, path, method)
    return DENIED.has(response.status) && !response.headers.has("location")
  } catch {
    return false
  }
}

export async function verifyHistoricalInventory(input, fetchImpl = globalThis.fetch) {
  const inventory = parseInventory(input)
  let checks = 0
  let failures = 0
  for (const key of inventory.r2) {
    checks++
    if (!await denied(fetchImpl, mediaPath(key), "HEAD")) failures++
  }
  return {
    r2Count: inventory.r2.length,
    storageCount: inventory.storage.length,
    checks,
    failures,
    ok: failures === 0,
    directOriginsVerified: false,
  }
}

async function readStdin() {
  let input = ""
  for await (const chunk of process.stdin) input += chunk
  return input
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 2) {
    console.error("Este verificador no acepta argumentos; proporciona el inventario JSON privado por stdin.")
    process.exit(2)
  }
  try {
    const result = await verifyHistoricalInventory(await readStdin())
    console.log(`Inventario R2/Storage: ${result.r2Count}/${result.storageCount}; HEAD web denegados: ${result.checks - result.failures}/${result.checks}; fallos: ${result.failures}. Orígenes directos: verificación independiente obligatoria.`)
    if (!result.ok) process.exitCode = 1
  } catch (error) {
    console.error(`Verificación detenida: ${error.message}. No se enviaron solicitudes.`)
    process.exitCode = 2
  }
}
