// Sellado externo con OpenTimestamps (formato .ots v1), sólo en el servidor.
//
// El "archivo" sellado es la forma canónica de una entrada del libro, así que
// el resumen de cabecera del .ots es exactamente su entry_hash. Igual que el
// cliente oficial, se añade un nonce aleatorio y a los calendarios sólo viaja
// sha256(entry_hash ‖ nonce): no reciben ni la huella del archivo ni nada que
// identifique la entrada. Quien tenga el .ots puede comprobarlo con
// `ots verify -d <entry_hash> sello.ots`.
//
// Formato (python-opentimestamps): cabecera mágica, versión 1, op de archivo
// (0x08 = SHA-256), 32 bytes de resumen y un árbol de timestamp. Cada nodo es
// una lista de ítems; todos menos el último van precedidos de 0xff. Un ítem es
// 0x00 + atestación o una operación + el subárbol resultante.

import { createHash } from "node:crypto"

export const OTS_MAGIC = Uint8Array.from([
  0x00, 0x4f, 0x70, 0x65, 0x6e, 0x54, 0x69, 0x6d, 0x65, 0x73, 0x74, 0x61, 0x6d, 0x70, 0x73, 0x00,
  0x00, 0x50, 0x72, 0x6f, 0x6f, 0x66, 0x00, 0xbf, 0x89, 0xe2, 0xe8, 0x84, 0xe8, 0x92, 0x94,
])

/** Agregadores a los que se envía el resumen. Fijos en código. */
export const OTS_SUBMIT_CALENDARS = [
  "https://a.pool.opentimestamps.org",
  "https://b.pool.opentimestamps.org",
  "https://a.pool.eternitywall.com",
  "https://ots.btc.catallaxy.com",
] as const

/**
 * Calendarios que pueden aparecer en una atestación pendiente y a los que se
 * pregunta al actualizar. Lista blanca del cliente oficial: una URI guardada
 * en el .ots nunca decide a qué host sale una petición.
 */
export const OTS_UPGRADE_CALENDARS = [
  "https://alice.btc.calendar.opentimestamps.org",
  "https://bob.btc.calendar.opentimestamps.org",
  "https://finney.calendar.eternitywall.com",
  "https://btc.calendar.catallaxy.com",
] as const

export const OTS_MAX_BYTES = 65536
const MAX_DEPTH = 256
const MAX_ARG = 4096
const MAX_PAYLOAD = 8192

const TAG_PENDING = "83dfe30d2ef90c8e"
const TAG_BITCOIN = "0588960d73d71901"

const OP = { sha1: 0x02, ripemd160: 0x03, sha256: 0x08, keccak256: 0x67, append: 0xf0, prepend: 0xf1, reverse: 0xf2, hexlify: 0xf3 } as const
const BINARY_OPS = new Set<number>([OP.append, OP.prepend])
const UNARY_OPS = new Set<number>([OP.sha1, OP.ripemd160, OP.sha256, OP.keccak256, OP.reverse, OP.hexlify])

export type OtsAttestation = { tag: Uint8Array; payload: Uint8Array }
export type OtsOp = { tag: number; arg: Uint8Array | null; child: OtsNode }
export type OtsNode = { attestations: OtsAttestation[]; ops: OtsOp[] }
export type OtsFile = { digest: Uint8Array; root: OtsNode }

export class OtsError extends Error {}

const hex = (b: Uint8Array) => Buffer.from(b).toString("hex")
const equal = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((v, i) => v === b[i])

class Reader {
  pos = 0
  constructor(private readonly bytes: Uint8Array) {}
  byte(): number {
    if (this.pos >= this.bytes.length) throw new OtsError("ots_truncado")
    return this.bytes[this.pos++]
  }
  take(n: number): Uint8Array {
    if (n < 0 || this.pos + n > this.bytes.length) throw new OtsError("ots_truncado")
    const out = this.bytes.slice(this.pos, this.pos + n)
    this.pos += n
    return out
  }
  varuint(): number {
    let value = 0, shift = 0
    for (;;) {
      const b = this.byte()
      value += (b & 0x7f) * 2 ** shift
      if (!(b & 0x80)) break
      shift += 7
      if (shift > 49) throw new OtsError("ots_varuint")
    }
    return value
  }
  varbytes(max: number): Uint8Array {
    const n = this.varuint()
    if (n > max) throw new OtsError("ots_demasiado_grande")
    return this.take(n)
  }
  get done() { return this.pos === this.bytes.length }
}

class Writer {
  private parts: number[] = []
  byte(b: number) { this.parts.push(b) }
  bytes(b: Uint8Array) { for (const x of b) this.parts.push(x) }
  varuint(n: number) {
    do { let b = n & 0x7f; n = Math.floor(n / 128); if (n) b |= 0x80; this.parts.push(b) } while (n)
  }
  varbytes(b: Uint8Array) { this.varuint(b.length); this.bytes(b) }
  result() { return Uint8Array.from(this.parts) }
}

function readNode(r: Reader, depth: number): OtsNode {
  if (depth > MAX_DEPTH) throw new OtsError("ots_profundidad")
  const node: OtsNode = { attestations: [], ops: [] }
  const item = (tag: number) => {
    if (tag === 0x00) {
      const attTag = r.take(8)
      node.attestations.push({ tag: attTag, payload: r.varbytes(MAX_PAYLOAD) })
    } else if (BINARY_OPS.has(tag)) {
      const arg = r.varbytes(MAX_ARG)
      node.ops.push({ tag, arg, child: readNode(r, depth + 1) })
    } else if (UNARY_OPS.has(tag)) {
      node.ops.push({ tag, arg: null, child: readNode(r, depth + 1) })
    } else {
      throw new OtsError("ots_operacion_desconocida")
    }
  }
  let tag = r.byte()
  while (tag === 0xff) { item(r.byte()); tag = r.byte() }
  item(tag)
  return node
}

function writeNode(w: Writer, node: OtsNode) {
  const items: ((w: Writer) => void)[] = [
    ...node.attestations.map(a => (w: Writer) => { w.byte(0x00); w.bytes(a.tag); w.varbytes(a.payload) }),
    ...node.ops.map(op => (w: Writer) => { w.byte(op.tag); if (op.arg) w.varbytes(op.arg); writeNode(w, op.child) }),
  ]
  if (items.length === 0) throw new OtsError("ots_nodo_vacio")
  items.forEach((write, i) => { if (i < items.length - 1) w.byte(0xff); write(w) })
}

/** Deserializa un timestamp suelto (respuesta de calendario). */
export function parseTimestamp(bytes: Uint8Array): OtsNode {
  const r = new Reader(bytes)
  const node = readNode(r, 0)
  if (!r.done) throw new OtsError("ots_bytes_sobrantes")
  return node
}

export function serializeTimestamp(node: OtsNode): Uint8Array {
  const w = new Writer()
  writeNode(w, node)
  return w.result()
}

export function parseOtsFile(bytes: Uint8Array): OtsFile {
  if (bytes.length > OTS_MAX_BYTES) throw new OtsError("ots_demasiado_grande")
  const r = new Reader(bytes)
  if (!equal(r.take(OTS_MAGIC.length), OTS_MAGIC)) throw new OtsError("ots_cabecera")
  if (r.varuint() !== 1) throw new OtsError("ots_version")
  if (r.byte() !== OP.sha256) throw new OtsError("ots_hash_archivo")
  const digest = r.take(32)
  const root = readNode(r, 0)
  if (!r.done) throw new OtsError("ots_bytes_sobrantes")
  return { digest, root }
}

export function serializeOtsFile(file: OtsFile): Uint8Array {
  const w = new Writer()
  w.bytes(OTS_MAGIC)
  w.varuint(1)
  w.byte(OP.sha256)
  w.bytes(file.digest)
  writeNode(w, file.root)
  const out = w.result()
  if (out.length > OTS_MAX_BYTES) throw new OtsError("ots_demasiado_grande")
  return out
}

/** Resultado de aplicar una operación; null si este servidor no la calcula. */
export function applyOp(tag: number, arg: Uint8Array | null, msg: Uint8Array): Uint8Array | null {
  switch (tag) {
    case OP.append: return Uint8Array.from([...msg, ...arg!])
    case OP.prepend: return Uint8Array.from([...arg!, ...msg])
    case OP.sha256: return new Uint8Array(createHash("sha256").update(msg).digest())
    case OP.sha1: return new Uint8Array(createHash("sha1").update(msg).digest())
    case OP.reverse: return Uint8Array.from(msg).reverse()
    case OP.hexlify: return new TextEncoder().encode(hex(msg))
    default: return null // ripemd160/keccak256: sólo se conservan, no se recorren.
  }
}

/** Resumen que viaja a los calendarios: sha256(entry_hash ‖ nonce). */
export function commitmentFor(entryHash: Uint8Array, nonce: Uint8Array): Uint8Array {
  return applyOp(OP.sha256, null, applyOp(OP.append, nonce, entryHash)!)!
}

/**
 * Arma el .ots de una entrada a partir de las respuestas de los calendarios
 * (cada una, un timestamp cuyo mensaje inicial es el commitment).
 */
export function buildOtsFile(entryHash: Uint8Array, nonce: Uint8Array, calendarResponses: Uint8Array[]): Uint8Array {
  if (entryHash.length !== 32 || nonce.length !== 16) throw new OtsError("ots_entrada")
  if (calendarResponses.length === 0) throw new OtsError("ots_sin_calendarios")
  const commitmentNode: OtsNode = { attestations: [], ops: [] }
  for (const response of calendarResponses) mergeNode(commitmentNode, parseTimestamp(response))
  const root: OtsNode = { attestations: [], ops: [{ tag: OP.append, arg: nonce, child: {
    attestations: [], ops: [{ tag: OP.sha256, arg: null, child: commitmentNode }],
  } }] }
  return serializeOtsFile({ digest: entryHash, root })
}

export function mergeNode(target: OtsNode, source: OtsNode) {
  for (const att of source.attestations) {
    if (!target.attestations.some(a => equal(a.tag, att.tag) && equal(a.payload, att.payload))) target.attestations.push(att)
  }
  for (const op of source.ops) {
    const same = target.ops.find(o => o.tag === op.tag && (o.arg === null ? op.arg === null : op.arg !== null && equal(o.arg, op.arg)))
    if (same) mergeNode(same.child, op.child)
    else target.ops.push(op)
  }
}

function pendingUri(att: OtsAttestation): string | null {
  if (hex(att.tag) !== TAG_PENDING) return null
  try {
    const r = new Reader(att.payload)
    const uri = new TextDecoder("utf-8", { fatal: true }).decode(r.varbytes(1000))
    return uri.replace(/\/+$/, "")
  } catch { return null }
}

/** ¿Tiene ya una atestación en la cadena de Bitcoin? */
export function hasBitcoinAttestation(node: OtsNode): boolean {
  return node.attestations.some(a => hex(a.tag) === TAG_BITCOIN) || node.ops.some(op => hasBitcoinAttestation(op.child))
}

export type PendingCommitment = { node: OtsNode; calendar: string; message: Uint8Array }

/** Atestaciones pendientes cuyos calendarios están en la lista blanca. */
export function pendingCommitments(file: OtsFile): PendingCommitment[] {
  const out: PendingCommitment[] = []
  const allowed = new Set<string>(OTS_UPGRADE_CALENDARS)
  const walk = (node: OtsNode, msg: Uint8Array | null) => {
    if (msg) for (const att of node.attestations) {
      const uri = pendingUri(att)
      if (uri && allowed.has(uri)) out.push({ node, calendar: uri, message: msg })
    }
    for (const op of node.ops) walk(op.child, msg ? applyOp(op.tag, op.arg, msg) : null)
  }
  walk(file.root, file.digest)
  return out
}
