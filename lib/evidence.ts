// Libro público de evidencias (0078): forma canónica y verificación.
//
// Este módulo corre igual en el navegador y en el servidor (Web Crypto). Es
// la misma regla que aplica Postgres en `private.evidence_canonical`, escrita
// por segunda vez a propósito: si alguna vez divergieran, /verificar dejaría
// de dar por buena la cadena y lo veríamos.
//
// FORMA CANÓNICA v1 — texto UTF-8, seis líneas unidas por "\n", sin salto final:
//   vibe-evidencia-v1
//   <seq>            (decimal, sin ceros a la izquierda)
//   <file_hash>      (64 hex minúscula)
//   <prev_hash>      (64 hex minúscula; la primera entrada usa 64 ceros)
//   <fecha>          (UTC, AAAA-MM-DDTHH:MM:SS.ffffffZ)
//   <origen>         ("registro" | "migracion")
// entry_hash = sha256(texto), en hex minúscula.

export const EVIDENCE_VERSION = "vibe-evidencia-v1"
export const GENESIS_HASH = "0".repeat(64)
const HEX64 = /^[0-9a-f]{64}$/
const FECHA = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/

export type EvidenceOrigin = "registro" | "migracion"

export type EvidenceEntry = {
  seq: number
  fileHash: string
  prevHash: string
  entryHash: string
  /** Fecha canónica tal como la publica la base. */
  fecha: string
  origen: EvidenceOrigin
}

export type PublicEvidenceEntry = EvidenceEntry & { artista: string | null }

/** Normaliza una huella escrita a mano; devuelve null si no es SHA-256 hex. */
export function normalizeSha256(value: unknown): string | null {
  if (typeof value !== "string") return null
  const hash = value.trim().toLowerCase()
  return HEX64.test(hash) ? hash : null
}

export function canonicalEvidenceText(entry: Omit<EvidenceEntry, "entryHash">): string {
  if (!Number.isSafeInteger(entry.seq) || entry.seq < 1) throw new Error("seq_invalido")
  if (!HEX64.test(entry.fileHash) || !HEX64.test(entry.prevHash)) throw new Error("hash_invalido")
  if (!FECHA.test(entry.fecha)) throw new Error("fecha_invalida")
  if (entry.origen !== "registro" && entry.origen !== "migracion") throw new Error("origen_invalido")
  return [EVIDENCE_VERSION, String(entry.seq), entry.fileHash, entry.prevHash, entry.fecha, entry.origen].join("\n")
}

export function bytesToHex(bytes: ArrayBuffer | Uint8Array): string {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  let out = ""
  for (const b of view) out += b.toString(16).padStart(2, "0")
  return out
}

export function hexToBytes(hex: string): Uint8Array {
  if (!/^(?:[0-9a-f]{2})*$/.test(hex)) throw new Error("hex_invalido")
  const out = new Uint8Array(hex.length / 2)
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  return out
}

export async function sha256Hex(data: string | Uint8Array | ArrayBuffer): Promise<string> {
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : data
  const digest = await crypto.subtle.digest("SHA-256", bytes as BufferSource)
  return bytesToHex(digest)
}

export async function computeEntryHash(entry: Omit<EvidenceEntry, "entryHash">): Promise<string> {
  return sha256Hex(canonicalEvidenceText(entry))
}

/** La entrada es coherente consigo misma: su hash sale de su forma canónica. */
export async function verifyEntry(entry: EvidenceEntry): Promise<boolean> {
  try { return (await computeEntryHash(entry)) === entry.entryHash } catch { return false }
}

export type ChainCheck = { ok: true } | { ok: false; seq: number; motivo: "hash" | "enlace" | "orden" }

/**
 * Comprueba un tramo consecutivo de la cadena. Si empieza en seq 1, exige que
 * prev_hash sea el génesis; si no, el primer enlace queda a cargo de quien
 * pida el tramo anterior.
 */
export async function verifyChainSegment(entries: EvidenceEntry[]): Promise<ChainCheck> {
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i]
    if (!(await verifyEntry(entry))) return { ok: false, seq: entry.seq, motivo: "hash" }
    if (i === 0) {
      if (entry.seq === 1 && entry.prevHash !== GENESIS_HASH) return { ok: false, seq: entry.seq, motivo: "enlace" }
      continue
    }
    const prev = entries[i - 1]
    if (entry.seq !== prev.seq + 1) return { ok: false, seq: entry.seq, motivo: "orden" }
    if (entry.prevHash !== prev.entryHash) return { ok: false, seq: entry.seq, motivo: "enlace" }
  }
  return { ok: true }
}

type Row = Record<string, unknown>

/** Convierte filas de las RPC (snake_case) validando cada campo. */
export function parseEvidenceRow(row: unknown): EvidenceEntry | null {
  if (!row || typeof row !== "object") return null
  const r = row as Row
  const seq = typeof r.seq === "string" ? Number(r.seq) : r.seq
  const fileHash = normalizeSha256(r.file_hash)
  const prevHash = normalizeSha256(r.prev_hash)
  const entryHash = normalizeSha256(r.entry_hash)
  if (typeof seq !== "number" || !Number.isSafeInteger(seq) || seq < 1) return null
  if (!fileHash || !prevHash || !entryHash) return null
  if (typeof r.fecha !== "string" || !FECHA.test(r.fecha)) return null
  if (r.origen !== "registro" && r.origen !== "migracion") return null
  return { seq, fileHash, prevHash, entryHash, fecha: r.fecha, origen: r.origen }
}

export function parsePublicEvidenceRow(row: unknown): PublicEvidenceEntry | null {
  const entry = parseEvidenceRow(row)
  if (!entry) return null
  const artista = (row as Row).artista
  return { ...entry, artista: typeof artista === "string" && artista.trim() ? artista.trim() : null }
}

/** Enlace público de verificación; nunca lleva datos personales, sólo la huella. */
export function verificationPath(fileHash: string): string {
  return `/verificar?huella=${encodeURIComponent(fileHash)}`
}

/** Comando de terminal para recalcular el entry_hash sin confiar en Vibe. */
export function independentCheckCommand(entry: Omit<EvidenceEntry, "entryHash">): string {
  const text = canonicalEvidenceText(entry).replace(/\n/g, "\\n")
  return `printf '%b' '${text}' | openssl dgst -sha256`
}
