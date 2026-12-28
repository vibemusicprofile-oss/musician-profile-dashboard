import { createHash, randomBytes } from "node:crypto"
import { describe, expect, it } from "vitest"
import {
  buildOtsFile, commitmentFor, hasBitcoinAttestation, mergeNode, OTS_MAGIC, parseOtsFile, parseTimestamp,
  pendingCommitments, serializeOtsFile, serializeTimestamp, type OtsNode,
} from "./evidence-ots"

const PENDIENTE = Buffer.from("83dfe30d2ef90c8e", "hex")
const BITCOIN = Buffer.from("0588960d73d71901", "hex")
const varbytes = (b: Uint8Array) => Buffer.concat([Buffer.from([b.length]), b])

/** Respuesta típica de un calendario: append(nonce) → sha256 → pendiente(uri). */
function respuestaCalendario(uri: string) {
  return new Uint8Array(Buffer.concat([Buffer.from([0xf0]), varbytes(randomBytes(16)), Buffer.from([0x08, 0x00]),
    PENDIENTE, varbytes(varbytes(Buffer.from(uri)))]))
}

describe("formato OpenTimestamps", () => {
  const entryHash = new Uint8Array(createHash("sha256").update("entrada").digest())
  const nonce = new Uint8Array(randomBytes(16))

  it("a los calendarios sólo viaja sha256(entry_hash ‖ nonce)", () => {
    const esperado = createHash("sha256").update(Buffer.concat([entryHash, nonce])).digest("hex")
    expect(Buffer.from(commitmentFor(entryHash, nonce)).toString("hex")).toBe(esperado)
  })

  it("arma un .ots v1 cuya cabecera es el entry_hash y que se relee sin pérdidas", () => {
    const ots = buildOtsFile(entryHash, nonce, [
      respuestaCalendario("https://alice.btc.calendar.opentimestamps.org"),
      respuestaCalendario("https://finney.calendar.eternitywall.com"),
    ])
    expect(Buffer.from(ots.subarray(0, 31)).equals(Buffer.from(OTS_MAGIC))).toBe(true)
    expect([ots[31], ots[32]]).toEqual([1, 0x08])
    expect(Buffer.from(ots.subarray(33, 65)).equals(Buffer.from(entryHash))).toBe(true)
    const file = parseOtsFile(ots)
    expect(serializeOtsFile(file)).toEqual(ots)
    const pendientes = pendingCommitments(file)
    expect(pendientes.map(p => p.calendar).sort()).toEqual([
      "https://alice.btc.calendar.opentimestamps.org", "https://finney.calendar.eternitywall.com"])
    expect(hasBitcoinAttestation(file.root)).toBe(false)
  })

  it("ignora calendarios fuera de la lista blanca y rechaza bytes corruptos", () => {
    const file = parseOtsFile(buildOtsFile(entryHash, nonce, [respuestaCalendario("https://evil.example")]))
    expect(pendingCommitments(file)).toEqual([])
    const ots = buildOtsFile(entryHash, nonce, [respuestaCalendario("https://alice.btc.calendar.opentimestamps.org")])
    expect(() => parseOtsFile(ots.subarray(0, ots.length - 3))).toThrow()
    expect(() => parseOtsFile(Uint8Array.from([...ots, 0]))).toThrow()
    expect(() => parseTimestamp(Uint8Array.from([0x99]))).toThrow()
  })

  it("al actualizar fusiona la atestación de Bitcoin en el nodo pendiente", () => {
    const file = parseOtsFile(buildOtsFile(entryHash, nonce, [respuestaCalendario("https://bob.btc.calendar.opentimestamps.org")]))
    const [pendiente] = pendingCommitments(file)
    const mejora: OtsNode = parseTimestamp(new Uint8Array(Buffer.concat([Buffer.from([0x08, 0x00]), BITCOIN, varbytes(Buffer.from([0x80, 0x9a, 0x2f]))])))
    mergeNode(pendiente.node, mejora)
    expect(hasBitcoinAttestation(file.root)).toBe(true)
    const releido = parseOtsFile(serializeOtsFile(file))
    expect(hasBitcoinAttestation(releido.root)).toBe(true)
    expect(serializeTimestamp(releido.root)).toEqual(serializeTimestamp(file.root))
  })
})
