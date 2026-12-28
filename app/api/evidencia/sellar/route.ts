import { randomBytes } from "node:crypto"
import { NextResponse } from "next/server"
import { getAuthenticatedContext } from "@/lib/server-auth"
import { respuesta429 } from "@/lib/rate-limit"
import { idDePeticion, logError, logInfo, logWarn } from "@/lib/log"
import { readJsonObject } from "@/lib/request-json"
import { leerConTope } from "@/lib/stream-limit"
import { bytesToHex, hexToBytes, normalizeSha256 } from "@/lib/evidence"
import {
  buildOtsFile, commitmentFor, hasBitcoinAttestation, mergeNode, OTS_SUBMIT_CALENDARS, parseOtsFile,
  parseTimestamp, pendingCommitments, serializeOtsFile,
} from "@/lib/evidence-ots"

// Sellado externo OpenTimestamps de una entrada del libro de evidencias.
// Apagado salvo OPENTIMESTAMPS_ENABLED=true (fail-closed). Sólo el dueño de la
// entrada puede sellarla, actualizarla o descargar su .ots: la base lo
// comprueba con auth.uid() en cada RPC. A los calendarios sólo sale
// sha256(entry_hash ‖ nonce).

const RUTA = "api/evidencia/sellar"
const TIMEOUT_MS = 8_000
const MAX_RESPUESTA_CALENDARIO = 16 * 1024
const MAX_PENDIENTES = 8
const ACCEPT = "application/vnd.opentimestamps.v1"

const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } })

function habilitado() {
  return process.env.OPENTIMESTAMPS_ENABLED === "true"
}

function seqValido(value: unknown): number | null {
  const n = typeof value === "string" && /^\d{1,15}$/.test(value) ? Number(value) : value
  return typeof n === "number" && Number.isSafeInteger(n) && n >= 1 ? n : null
}

type ErrorRpc = { code?: string } | null
function respuestaDeErrorRpc(error: ErrorRpc) {
  if (error?.code === "42501") return json({ error: "No encontramos esa entrada en tus constancias." }, 404)
  if (error?.code === "PT409") return json({ error: "Tu cuenta está en proceso de eliminación." }, 409)
  if (error?.code === "23514") return json({ error: "El sello no corresponde a esta entrada." }, 422)
  return null
}

/** Petición a un calendario con tiempo y tamaño acotados. null = sin respuesta útil. */
async function pedirCalendario(url: string, init: RequestInit, signal: AbortSignal): Promise<Uint8Array | null> {
  try {
    const res = await fetch(url, {
      ...init, redirect: "error", cache: "no-store",
      signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]),
      headers: { Accept: ACCEPT, "User-Agent": "vibe-evidencia/1", ...(init.headers ?? {}) },
    })
    if (!res.ok || !res.body) { await res.body?.cancel().catch(() => {}); return null }
    const leido = await leerConTope(res.body, MAX_RESPUESTA_CALENDARIO)
    return leido.excedido || leido.bytes.length === 0 ? null : leido.bytes
  } catch {
    return null
  }
}

async function sellar(entryHash: string, signal: AbortSignal) {
  const nonce = new Uint8Array(randomBytes(16))
  const digest = hexToBytes(entryHash)
  const commitment = commitmentFor(digest, nonce)
  const respuestas = await Promise.all(OTS_SUBMIT_CALENDARS.map(cal =>
    pedirCalendario(`${cal}/digest`, { method: "POST", body: Buffer.from(commitment),
      headers: { "Content-Type": "application/x-www-form-urlencoded" } }, signal)))
  // Una respuesta que no se deja interpretar se descarta: no contamina el .ots.
  const validas = respuestas.filter((r): r is Uint8Array => {
    if (!r) return false
    try { parseTimestamp(r); return true } catch { return false }
  })
  if (validas.length === 0) return null
  return { ots: buildOtsFile(digest, nonce, validas), calendarios: validas.length }
}

async function actualizar(otsHex: string, entryHash: string, signal: AbortSignal) {
  const file = parseOtsFile(hexToBytes(otsHex))
  if (bytesToHex(file.digest) !== entryHash) throw new Error("sello_ajeno")
  let cambios = 0
  for (const pendiente of pendingCommitments(file).slice(0, MAX_PENDIENTES)) {
    const bytes = await pedirCalendario(`${pendiente.calendar}/timestamp/${bytesToHex(pendiente.message)}`, { method: "GET" }, signal)
    if (!bytes) continue
    try { mergeNode(pendiente.node, parseTimestamp(bytes)); cambios++ } catch { /* respuesta inválida: se ignora */ }
  }
  return { ots: serializeOtsFile(file), cambios, confirmado: hasBitcoinAttestation(file.root) }
}

export async function POST(request: Request) {
  const requestId = idDePeticion(request)
  if (!habilitado()) return json({ error: "El sellado externo no está disponible." }, 404)
  try {
    const auth = await getAuthenticatedContext(request)
    if (!auth) return json({ error: "Inicia sesión para sellar tus constancias." }, 401)
    const { user, supabase } = auth

    const input = await readJsonObject(request, 512)
    if (!input.ok) return json({ error: "Solicitud inválida." }, input.status)
    const seq = seqValido(input.value.seq)
    const accion = input.value.accion
    if (!seq || (accion !== "sellar" && accion !== "actualizar")) return json({ error: "Solicitud inválida." }, 400)

    // Dueño + límite (30/h) en la base, antes de cualquier salida a la red.
    const { data, error } = await supabase.rpc("evidencia_sello_preparar", { p_seq: seq })
    const rpcError = respuestaDeErrorRpc(error)
    if (rpcError) return rpcError
    const fila = Array.isArray(data) ? data[0] : null
    if (error || !fila || typeof fila.permitido !== "boolean") throw new Error("preparar")
    if (!fila.permitido) return respuesta429(Math.max(1, Number(fila.reintentar_en) || 60))
    const entryHash = normalizeSha256(fila.entry_hash)
    if (!entryHash) throw new Error("entrada")
    const guardado = typeof fila.ots === "string" && fila.ots ? fila.ots : null

    let ots: Uint8Array
    let confirmado = false
    if (accion === "sellar") {
      if (guardado) return json({ seq, estado: fila.confirmado ? "confirmado" : "pendiente", nuevo: false })
      const sello = await sellar(entryHash, request.signal)
      if (!sello) {
        logWarn(RUTA, "ningún calendario respondió", { requestId, userId: user.id, resultado: "rechazado", causa: "sin_calendarios" })
        return json({ error: "Los servicios de sellado no respondieron. Inténtalo más tarde." }, 502)
      }
      ots = sello.ots
    } else {
      if (!guardado) return json({ error: "Esta entrada todavía no tiene sello." }, 409)
      const resultado = await actualizar(guardado, entryHash, request.signal)
      ots = resultado.ots
      confirmado = resultado.confirmado
    }

    const guardar = await supabase.rpc("evidencia_sello_guardar", { p_seq: seq, p_ots: bytesToHex(ots), p_confirmado: confirmado })
    const errorGuardar = respuestaDeErrorRpc(guardar.error)
    if (errorGuardar) return errorGuardar
    if (guardar.error) throw new Error("guardar")
    logInfo(RUTA, accion === "sellar" ? "entrada sellada" : "sello actualizado", { requestId, userId: user.id, seq, resultado: "ok" })
    return json({ seq, estado: confirmado ? "confirmado" : "pendiente", nuevo: accion === "sellar" })
  } catch (error) {
    logError(RUTA, "no se pudo completar el sellado", error, { requestId, resultado: "error" })
    return json({ error: "No se pudo completar el sellado." }, 500)
  }
}

export async function GET(request: Request) {
  const requestId = idDePeticion(request)
  if (!habilitado()) return json({ error: "El sellado externo no está disponible." }, 404)
  try {
    const auth = await getAuthenticatedContext(request)
    if (!auth) return json({ error: "Inicia sesión para descargar el sello." }, 401)
    const seq = seqValido(new URL(request.url).searchParams.get("seq"))
    if (!seq) return json({ error: "Solicitud inválida." }, 400)
    const { data, error } = await auth.supabase.rpc("evidencia_sello_obtener", { p_seq: seq })
    const rpcError = respuestaDeErrorRpc(error)
    if (rpcError) return rpcError
    if (error) throw new Error("obtener")
    const fila = Array.isArray(data) ? data[0] : null
    if (!fila || typeof fila.ots !== "string") return json({ error: "Esta entrada todavía no tiene sello." }, 404)
    const bytes = hexToBytes(fila.ots)
    return new Response(Buffer.from(bytes), {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="vibe-evidencia-${seq}.ots"`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    })
  } catch (error) {
    logError(RUTA, "no se pudo entregar el sello", error, { requestId, resultado: "error" })
    return json({ error: "No se pudo descargar el sello." }, 500)
  }
}
