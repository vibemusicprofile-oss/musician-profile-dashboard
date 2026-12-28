import { describe, expect, it } from "vitest"
import { dbBlockToBlock, type Block } from "./blocks"
import { newService } from "./catalog"
import { buildPressKit, creditRows, creditsToCsv, isPressKitReady, shortenBio } from "./press-kit"
import { resolvePrimaryAction } from "./primary-action"
import { ensureRecordingIds, hasReleasePage, listReleases, normalizeIsrc } from "./recordings"
import { profileJsonLd, releaseJsonLd, serializeJsonLd } from "./structured-data"

const perfil = { username: "ana", displayName: "Ana", bio: "Cantautora de Lima.", profileType: "artist" }
let id = 0
const bloque = (block_type: string, content: unknown): Block => dbBlockToBlock({ id: ++id, block_type, content })

const single = (extra: Record<string, unknown> = {}) => bloque("single", {
  title: "Marea", year: "2026", genre: "Folk", audioUrl: "/api/media/audio/u/a.mp3", recordingId: "rec-1",
  isrc: "PE-A1B-26-00001", ...extra })
const discografia = () => bloque("tracks", { albums: [
  { id: "album-ejemplo", title: "Ejemplo", isExample: true, tracks: [{ title: "X", audioUrl: "/x.mp3" }] },
  { id: "album-real", title: "Costa", tracks: [
    { title: "Una", audioUrl: "/api/media/audio/u/1.mp3" }, { title: "Sin audio" }],
    links: [{ platform: "spotify", href: "https://open.spotify.com/album/1" }] },
] })

describe("grabaciones", () => {
  it.each([
    ["PE-A1B-26-00001", "PEA1B2600001"], ["isrc: pea1b2600001", "PEA1B2600001"],
    ["PEA1B260000", null], ["", null], ["12A1B2600001", null], [null, null],
  ])("ISRC %s → %s", (entrada, esperado) => expect(normalizeIsrc(entrada)).toBe(esperado))

  it("asigna identidad una sola vez, sólo a lo que tiene audio y no es ejemplo", () => {
    let n = 0
    const una = ensureRecordingIds([single({ recordingId: undefined }), discografia()], () => `nuevo-${++n}`)
    const dos = ensureRecordingIds(una, () => { throw new Error("no debe crear más") })
    expect(dos).toEqual(una)
    expect(n).toBe(2)
    expect(JSON.stringify(una[1])).not.toContain('"X","duration":"","audioUrl":"/x.mp3","recordingId"')
  })

  it("los lanzamientos excluyen ejemplos, pistas sin audio e ISRC incompletos", () => {
    const [marea, costa, ...resto] = listReleases([single({ isrc: "PEA1B" }), discografia()])
    expect(resto).toEqual([])
    expect(marea).toMatchObject({ id: "rec-1", kind: "single" })
    expect(marea.tracks[0].isrc).toBeUndefined()
    expect(costa.tracks.map(track => track.title)).toEqual(["Una"])
    expect([hasReleasePage(marea), hasReleasePage(costa)]).toEqual([false, true])
  })
})

describe("kit de prensa", () => {
  const legado = bloque("legado", {
    bio: "Una biografía larga.", genres: ["Folk", "Folk", " "],
    gallery: [{ url: "/api/media/images/u/si.png", pressDownload: true }, { url: "/api/media/images/u/no.png" },
      { url: "/api/media/images/u/texto.png", pressDownload: "true" }],
    press: [{ quote: "Notable", source: "Revista", url: "javascript:alert(1)" }],
  })
  const creditos = bloque("credits", { credits: [
    { id: "1", title: "Aceptada", mainArtist: "Beto", role: "P", sourceType: "internal", status: "accepted" },
    { id: "2", title: "Pendiente", mainArtist: "Beto", role: "P", sourceType: "internal", status: "pending" },
    { id: "3", title: "Rechazada", mainArtist: "Beto", role: "P", sourceType: "internal", status: "rejected" },
  ] })

  it("sólo ofrece fotos autorizadas y créditos aceptados, sin enlaces peligrosos", () => {
    const kit = buildPressKit(perfil, [bloque("hero", { name: "Ana R", contactUrl: "javascript:alert(1)" }), legado, creditos, single()])
    expect(kit.photos.map(photo => photo.url)).toEqual(["/api/media/images/u/si.png"])
    expect(kit.credits).toEqual([{ title: "Aceptada", artist: "Beto", role: "Producción Musical" }])
    expect(kit.quotes[0].url).toBeUndefined()
    expect(kit.contact).toBeNull()
    expect(kit.genres).toEqual(["Folk"])
  })

  it("no está listo sin presentación o sin nada que mostrar", () => {
    expect(isPressKitReady(buildPressKit(perfil, [single()]))).toBe(true)
    expect(isPressKitReady(buildPressKit({ ...perfil, bio: "" }, [single()]))).toBe(false)
    expect(isPressKitReady(buildPressKit(perfil, [bloque("hero", { name: "Ana" })]))).toBe(false)
  })

  it("la biografía breve termina en una frase o en una palabra completa", () => {
    expect(shortenBio("Corta.")).toBe("Corta.")
    expect(shortenBio("Primera frase completa. Segunda frase que ya no entra", 30)).toBe("Primera frase completa.")
    const cortada = shortenBio("palabra ".repeat(60))
    expect(cortada.length).toBeLessThanOrEqual(280)
    expect(cortada).toMatch(/palabra…$/)
  })

  it("exporta grabaciones y colaboraciones sin que una celda sea una fórmula", () => {
    const filas = creditRows(buildPressKit(perfil, [single({ title: '=HYPERLINK("x")' }), creditos]))
    expect(filas).toHaveLength(2)
    expect(filas[0]).toMatchObject({ isrc: "PEA1B2600001", id_grabacion: "rec-1" })
    const csv = creditsToCsv(filas)
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`)
    expect(csv.split("\r\n")).toHaveLength(3)
  })
})

describe("acción principal", () => {
  const hero = (primaryAction?: string, contactUrl = "") => bloque("hero", { name: "Ana", primaryAction, contactUrl })
  const servicio = (extra: object) => ({ ...newService(), title: "Clase", ...extra })

  it("los perfiles que no eligieron, o con un valor desconocido, no cambian", () => {
    expect(resolvePrimaryAction("ana", [hero(undefined, "ana@example.test"), single()], [])).toBeNull()
    expect(resolvePrimaryAction("ana", [hero("otra", "ana@example.test"), single()], [])).toBeNull()
  })

  it("no muestra un botón sin destino", () => {
    for (const accion of ["listen", "availability", "class"]) {
      expect(resolvePrimaryAction("ana", [hero(accion)], [])).toBeNull()
    }
    expect(resolvePrimaryAction("ana", [hero("availability", "javascript:alert(1)")], [])).toBeNull()
  })

  it("escuchar prefiere el single y nunca usa los álbumes de ejemplo", () => {
    expect(resolvePrimaryAction("ana", [hero("listen"), discografia(), single()], []))
      .toMatchObject({ action: "listen", track: { title: "Marea" } })
    expect(resolvePrimaryAction("ana", [hero("listen"), discografia()], []))
      .toMatchObject({ track: { title: "Una" } })
  })

  it("una clase usa su reserva, luego el contacto y luego la tienda", () => {
    const clase = servicio({ category: "clases" })
    const reservable = { ...clase, bookingUrl: "https://example.test/reserva" }
    expect(resolvePrimaryAction("ana", [hero("class", "ana@example.test")], [reservable]))
      .toEqual({ action: "class", href: "https://example.test/reserva", external: true })
    expect(resolvePrimaryAction("ana", [hero("class", "ana@example.test")], [clase]))
      .toEqual({ action: "class", href: "mailto:ana@example.test", external: true })
    expect(resolvePrimaryAction("ana", [hero("class")], [clase]))
      .toEqual({ action: "class", href: "/ana/tienda", external: false })
    expect(resolvePrimaryAction("ana", [hero("class")], [{ ...reservable, isActive: false }])).toBeNull()
    expect(resolvePrimaryAction("ana", [hero("class")], [servicio({ category: "shows" })])).toBeNull()
  })
})

describe("datos estructurados", () => {
  it("ningún texto del artista puede cerrar el script", () => {
    const kit = buildPressKit(perfil, [bloque("hero", { name: "</script><script>alert(1)</script>" })])
    const json = serializeJsonLd(profileJsonLd(kit))
    expect(json).not.toContain("<")
    expect(JSON.parse(json).mainEntity.name).toBe("</script><script>alert(1)</script>")
  })

  it("distingue persona y grupo, y describe el lanzamiento con su ISRC", () => {
    const bloques = [bloque("hero", { name: "Ana", socials: [{ platform: "spotify", href: "https://open.spotify.com/x" }] }), single()]
    const persona = profileJsonLd(buildPressKit(perfil, bloques))
    expect(persona.mainEntity).toMatchObject({ "@type": "Person", sameAs: ["https://open.spotify.com/x"] })
    expect(persona.mainEntity).not.toHaveProperty("track")
    const grupo = buildPressKit({ ...perfil, profileType: "band" }, bloques)
    expect(profileJsonLd(grupo).mainEntity).toMatchObject({ "@type": "MusicGroup", track: [{ name: "Marea" }] })
    expect(releaseJsonLd(grupo, grupo.releases[0]))
      .toMatchObject({ "@type": "MusicRecording", isrcCode: "PEA1B2600001", datePublished: "2026" })
  })
})
