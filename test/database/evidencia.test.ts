import { createHash, randomBytes } from "node:crypto"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { clienteAdministrativo, clienteAnonimo, crearUsuario, limpiarUsuarios, type UsuarioDePrueba } from "./helpers"
import { canonicalEvidenceText, GENESIS_HASH, parseEvidenceRow, parsePublicEvidenceRow, verifyChainSegment, type EvidenceEntry } from "@/lib/evidence"

// 0078: libro público encadenado y sólo-añadir de las constancias de huella.

const huella = () => randomBytes(32).toString("hex")
const OTS_MAGIC = Buffer.from("004f70656e54696d657374616d7073000050726f6f6600bf89e2e884e89294", "hex")
const otsPara = (entryHash: string) => Buffer.concat([OTS_MAGIC, Buffer.from([1, 8]), Buffer.from(entryHash, "hex"),
  Buffer.from([0xf0, 16]), randomBytes(16), Buffer.from([0x08, 0x00]), Buffer.from("83dfe30d2ef90c8e", "hex"),
  Buffer.from([4]), Buffer.from("abcd")]).toString("hex")

describe("libro de evidencias", () => {
  let autora: UsuarioDePrueba
  let ajeno: UsuarioDePrueba

  beforeAll(async () => {
    autora = await crearUsuario({ nombre: "Autora Ficticia" })
    ajeno = await crearUsuario({ nombre: "Ajeno Ficticio" })
  })
  afterAll(async () => { await limpiarUsuarios(autora, ajeno) })

  async function registrar(usuario: UsuarioDePrueba, hash = huella(), titulo = "Obra ficticia") {
    const { data, error } = await usuario.supabase.from("author_certificates")
      .insert({ profile_id: usuario.profileId, song_title: titulo, file_hash: hash }).select("id").single()
    expect(error).toBeNull()
    return { id: data!.id as number, hash }
  }
  async function porHuella(hash: string) {
    const { data, error } = await clienteAnonimo().rpc("evidencia_por_huella", { p_file_hash: hash })
    expect(error).toBeNull()
    return (data as unknown[]).map(parsePublicEvidenceRow)
  }
  async function cadenaCompleta(): Promise<EvidenceEntry[]> {
    const todas: EvidenceEntry[] = []
    for (let desde = 1; ; desde += 500) {
      const { data, error } = await clienteAnonimo().rpc("evidencia_cadena", { p_desde: desde, p_limite: 500 })
      expect(error).toBeNull()
      const filas = (data as unknown[]).map(parseEvidenceRow)
      expect(filas.every(Boolean)).toBe(true)
      todas.push(...(filas as EvidenceEntry[]))
      if (filas.length < 500) return todas
    }
  }

  it("cada constancia nueva genera una entrada pública con el nombre del perfil activo", async () => {
    const { hash } = await registrar(autora)
    const [entrada] = await porHuella(hash.toUpperCase())
    expect(entrada).toMatchObject({ fileHash: hash, origen: "registro", artista: "Autora Ficticia" })
    // Recalculado fuera de Postgres con node:crypto, sin pasar por lib/evidence.
    const texto = ["vibe-evidencia-v1", entrada!.seq, hash, entrada!.prevHash, entrada!.fecha, "registro"].join("\n")
    expect(createHash("sha256").update(texto, "utf8").digest("hex")).toBe(entrada!.entryHash)
    expect(canonicalEvidenceText(entrada!)).toBe(texto)
  })

  it("la cadena completa se recalcula y enlaza desde el génesis", async () => {
    const cadena = await cadenaCompleta()
    expect(cadena[0]).toMatchObject({ seq: 1, prevHash: GENESIS_HASH })
    expect(await verifyChainSegment(cadena)).toEqual({ ok: true })
  })

  it("las inserciones concurrentes reciben números consecutivos sin bifurcar la cadena", async () => {
    const hashes = Array.from({ length: 8 }, huella)
    await Promise.all(hashes.map((hash, i) => registrar(i % 2 ? autora : ajeno, hash)))
    const cadena = await cadenaCompleta()
    const nuevas = cadena.filter(e => hashes.includes(e.fileHash))
    expect(nuevas).toHaveLength(8)
    expect(await verifyChainSegment(cadena)).toEqual({ ok: true })
    expect(new Set(cadena.map(e => e.prevHash)).size).toBe(cadena.length)
  })

  it("rechaza huellas no canónicas sin dejar constancia ni entrada", async () => {
    const { error } = await autora.supabase.from("author_certificates")
      .insert({ profile_id: autora.profileId, song_title: "Mala", file_hash: "no-es-un-hash" })
    expect(error).not.toBeNull()
    expect(await porHuella("no-es-un-hash")).toEqual([])
  })

  it("nadie lee ni escribe el libro fuera de las RPC acotadas", async () => {
    for (const cliente of [clienteAnonimo(), autora.supabase]) {
      const directo = await cliente.schema("private").from("evidence_ledger").select("*").limit(1)
      expect(directo.error).not.toBeNull()
      const append = await cliente.rpc("evidence_append", { p_certificate_id: 1, p_file_hash: huella(), p_created_at: new Date().toISOString(), p_origen: "registro" })
      expect(append.error).not.toBeNull()
    }
    const anonimo = await clienteAnonimo().rpc("evidencia_de_certificado", { p_certificate_id: 1 })
    expect(anonimo.error).not.toBeNull()
  })

  it("oculta el nombre si el perfil se suspende y la entrada sobrevive al borrado de la cuenta", async () => {
    const efimero = await crearUsuario({ nombre: "Efimero Ficticio" })
    const { hash } = await registrar(efimero)
    const admin = clienteAdministrativo()
    // Preparación con service role: suspender es una acción de moderación.
    expect((await admin.from("profiles").update({ is_suspended: true }).eq("id", efimero.profileId!)).error).toBeNull()
    expect((await porHuella(hash))[0]?.artista).toBeNull()
    await limpiarUsuarios(efimero)
    const [sobrevive] = await porHuella(hash)
    expect(sobrevive).toMatchObject({ fileHash: hash, artista: null })
    expect(await verifyChainSegment(await cadenaCompleta())).toEqual({ ok: true })
  })

  it("el dueño consulta su entrada; otra cuenta no", async () => {
    const { id, hash } = await registrar(autora)
    const propia = await autora.supabase.rpc("evidencia_de_certificado", { p_certificate_id: id })
    expect(propia.error).toBeNull()
    expect(parseEvidenceRow((propia.data as unknown[])[0])?.fileHash).toBe(hash)
    const ajena = await ajeno.supabase.rpc("evidencia_de_certificado", { p_certificate_id: id })
    expect(ajena.error).toBeNull()
    expect(ajena.data).toEqual([])
  })

  it("el sello externo sólo se guarda con cabecera OpenTimestamps del entry_hash propio", async () => {
    const { id } = await registrar(autora)
    const { data } = await autora.supabase.rpc("evidencia_de_certificado", { p_certificate_id: id })
    const entrada = parseEvidenceRow((data as unknown[])[0])!
    const preparar = await autora.supabase.rpc("evidencia_sello_preparar", { p_seq: entrada.seq })
    expect(preparar.error).toBeNull()
    expect((preparar.data as { permitido: boolean; entry_hash: string; ots: string | null }[])[0])
      .toMatchObject({ permitido: true, entry_hash: entrada.entryHash, ots: null })

    const otro = await autora.supabase.rpc("evidencia_sello_guardar", { p_seq: entrada.seq, p_ots: otsPara(huella()), p_confirmado: false })
    expect(otro.error?.code).toBe("23514")
    const ajenoGuarda = await ajeno.supabase.rpc("evidencia_sello_guardar", { p_seq: entrada.seq, p_ots: otsPara(entrada.entryHash), p_confirmado: false })
    expect(ajenoGuarda.error?.code).toBe("42501")
    const ajenoPrepara = await ajeno.supabase.rpc("evidencia_sello_preparar", { p_seq: entrada.seq })
    expect(ajenoPrepara.error?.code).toBe("42501")

    const ots = otsPara(entrada.entryHash)
    expect((await autora.supabase.rpc("evidencia_sello_guardar", { p_seq: entrada.seq, p_ots: ots, p_confirmado: false })).error).toBeNull()
    const obtenido = await autora.supabase.rpc("evidencia_sello_obtener", { p_seq: entrada.seq })
    expect(obtenido.error).toBeNull()
    expect((obtenido.data as { ots: string }[])[0]?.ots).toBe(ots)
  })
})
