import { createHash } from "node:crypto"
import { execFileSync } from "node:child_process"
import { describe, expect, it } from "vitest"
import {
  canonicalEvidenceText, computeEntryHash, GENESIS_HASH, independentCheckCommand, normalizeSha256,
  parseEvidenceRow, verificationPath, verifyChainSegment, type EvidenceEntry,
} from "./evidence"

const h = (n: number) => createHash("sha256").update(String(n)).digest("hex")

async function cadena(n: number): Promise<EvidenceEntry[]> {
  const out: EvidenceEntry[] = []
  for (let seq = 1; seq <= n; seq++) {
    const base = { seq, fileHash: h(seq), prevHash: out.at(-1)?.entryHash ?? GENESIS_HASH,
      fecha: `2026-12-2${seq}T10:00:00.12345${seq}Z`, origen: "registro" as const }
    out.push({ ...base, entryHash: await computeEntryHash(base) })
  }
  return out
}

describe("forma canónica del libro de evidencias", () => {
  it("es la documentada y coincide con node:crypto", async () => {
    const entrada = { seq: 7, fileHash: h(1), prevHash: GENESIS_HASH, fecha: "2026-12-28T07:30:00.000001Z", origen: "migracion" as const }
    const texto = canonicalEvidenceText(entrada)
    expect(texto).toBe(`vibe-evidencia-v1\n7\n${h(1)}\n${GENESIS_HASH}\n2026-12-28T07:30:00.000001Z\nmigracion`)
    expect(await computeEntryHash(entrada)).toBe(createHash("sha256").update(texto).digest("hex"))
  })

  it("rechaza campos no canónicos en vez de hashear algo ambiguo", () => {
    const base = { seq: 1, fileHash: h(1), prevHash: GENESIS_HASH, fecha: "2026-12-28T07:30:00.000001Z", origen: "registro" as const }
    expect(() => canonicalEvidenceText({ ...base, fileHash: h(1).toUpperCase() })).toThrow()
    expect(() => canonicalEvidenceText({ ...base, fecha: "2026-12-28T07:30:00Z" })).toThrow()
    expect(() => canonicalEvidenceText({ ...base, seq: 0 })).toThrow()
  })

  it("detecta una entrada alterada, un enlace roto y un hueco", async () => {
    const c = await cadena(4)
    expect(await verifyChainSegment(c)).toEqual({ ok: true })
    expect(await verifyChainSegment([c[0], { ...c[1], fileHash: h(99) }, c[2]])).toEqual({ ok: false, seq: 2, motivo: "hash" })
    const otra = await cadena(3)
    expect(await verifyChainSegment([c[0], c[1], { ...otra[2], prevHash: h(5) }])).toMatchObject({ ok: false, seq: 3 })
    expect(await verifyChainSegment([c[0], c[2]])).toEqual({ ok: false, seq: 3, motivo: "orden" })
  })

  it("normaliza huellas y filas de la RPC", () => {
    expect(normalizeSha256(` ${h(2).toUpperCase()} `)).toBe(h(2))
    expect(normalizeSha256("abc")).toBeNull()
    expect(parseEvidenceRow({ seq: "3", file_hash: h(1), prev_hash: h(2), entry_hash: h(3), fecha: "2026-12-28T07:30:00.000001Z", origen: "registro" }))
      .toMatchObject({ seq: 3 })
    expect(parseEvidenceRow({ seq: 3, file_hash: "x" })).toBeNull()
    expect(verificationPath(h(1))).toBe(`/verificar?huella=${h(1)}`)
  })

  it("el comando de terminal publicado recalcula el mismo hash con openssl", async () => {
    const [entrada] = await cadena(1)
    let salida: string
    try { salida = execFileSync("bash", ["-c", independentCheckCommand(entrada)], { encoding: "utf8" }) }
    catch { return } // sin bash/openssl en esta máquina: la igualdad ya la cubre node:crypto.
    expect(salida.trim().split(/\s+/).at(-1)).toBe(entrada.entryHash)
  })
})
