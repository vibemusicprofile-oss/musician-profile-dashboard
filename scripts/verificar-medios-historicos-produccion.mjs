// Barrera operativa privada. No es una protección de runtime ni cambia permisos.
// Acepta exclusivamente keys sin atribución por stdin; nunca URLs ni argumentos.
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"

export const EXPECTED_OBJECT_COUNT = 32
export const PRODUCTION_ORIGIN = "https://musician-profile-dashboard-iqu5.vercel.app"

const KEY_PATTERN = /^(images|audio|video)\/[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*\.[A-Za-z0-9]{1,10}$/
const DENIED = new Set([401, 403, 404])
const REQUEST_TIMEOUT_MS = 10000

export function parseInventory(input) {
  if (typeof input !== "string") throw new Error("inventario_invalido")
  const keys = input.split(/\r?\n/).map(line => line.trim()).filter(Boolean)
  if (keys.length !== EXPECTED_OBJECT_COUNT) throw new Error("conteo_invalido")
  if (keys.some(key => !KEY_PATTERN.test(key))) throw new Error("key_invalida")
  if (new Set(keys).size !== keys.length) throw new Error("duplicados")
  return keys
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
  const keys = parseInventory(input)
  let checks = 0
  let failures = 0
  for (const key of keys) {
    checks++
    if (!await denied(fetchImpl, mediaPath(key), "HEAD")) failures++

    if (key.startsWith("images/")) {
      checks++
      // The proxy accepts a relative canonical path; no legacy URL or external
      // origin supplied through the private inventory ever leaves this process.
      const path = `/api/image-proxy?url=${encodeURIComponent(mediaPath(key))}`
      if (!await denied(fetchImpl, path, "GET")) failures++
    }
  }
  return { objectCount: keys.length, checks, failures, ok: failures === 0 }
}

async function readStdin() {
  let input = ""
  for await (const chunk of process.stdin) input += chunk
  return input
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 2) {
    console.error("Este verificador no acepta argumentos; proporciona las 32 keys por stdin.")
    process.exit(2)
  }
  try {
    const result = await verifyHistoricalInventory(await readStdin())
    console.log(`Medios históricos: ${result.objectCount}; denegaciones: ${result.checks - result.failures}/${result.checks}; fallos: ${result.failures}.`)
    if (!result.ok) process.exitCode = 1
  } catch (error) {
    console.error(`Verificación detenida: ${error.message}. No se enviaron solicitudes.`)
    process.exitCode = 2
  }
}
