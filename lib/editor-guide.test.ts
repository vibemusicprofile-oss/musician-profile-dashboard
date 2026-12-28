import { afterEach, describe, expect, it, vi } from "vitest"
import { createBlock, type Block, type HeroData } from "./blocks"
import { applyTemplate, EDITOR_TEMPLATES, guideSteps, welcomeSteps } from "./editor-guide"
import {
  deleteLocalDraft,
  isUsableLocalDraft,
  LOCAL_DRAFT_MAX_AGE_MS,
  readLocalDraft,
  sameContent,
  type LocalDraft,
} from "./local-draft"

const conDatos = (block: Block, data: object): Block => ({ ...block, data: { ...block.data, ...data } as Block["data"] })
const hechos = (blocks: Block[], publicado = false) => guideSteps(blocks, publicado).filter(paso => paso.done).map(paso => paso.id)

describe("guía de la primera publicación", () => {
  it("un perfil nuevo no tiene pasos hechos: los álbumes y el retrato de ejemplo no cuentan", () => {
    const nuevos = [conDatos(createBlock("hero"), { name: "Ana" }), createBlock("tracks"), createBlock("merch")]
    expect(hechos(nuevos)).toEqual([])
  })

  it("reconoce identidad, muestra, contacto y publicación", () => {
    const blocks = [
      conDatos(createBlock("hero"), { name: "Ana", image: "/api/media/images/a.png", contactUrl: "ana@example.test" }),
      conDatos(createBlock("single"), { audioUrl: "blob:local" }),
    ]
    expect(hechos(blocks)).toEqual(["identity", "sample", "contact"])
    expect(hechos(blocks, true)).toEqual(["identity", "sample", "contact", "publish"])
  })

  it("un video también sirve como muestra, y sin bloque de muestra no inventa un destino", () => {
    const videos = conDatos(createBlock("publicaciones"), { embeds: [{ id: "1", platform: "youtube", url: "https://youtu.be/x" }] })
    expect(hechos([videos])).toEqual(["sample"])
    expect(guideSteps([createBlock("hero")], false)[1]).toEqual({ id: "sample", done: false, blockId: undefined })
  })

  it.each(EDITOR_TEMPLATES)("la plantilla «$label» conserva el banner, fija su acción y no trae música de ejemplo", template => {
    const hero = conDatos(createBlock("hero"), { name: "Ana" })
    const blocks = applyTemplate(template, [hero, createBlock("tracks")])
    expect(blocks.map(block => block.type)).toEqual(template.types)
    expect(blocks[0].id).toBe(hero.id)
    expect(blocks[0].data as HeroData).toMatchObject({ name: "Ana", primaryAction: template.primaryAction })
    expect(JSON.stringify(blocks)).not.toContain("isExample")
  })
})

describe("primeros pasos para que te encuentren", () => {
  const nada = { roles: 0, following: 0, evidence: 0 }
  const listos = (blocks: Block[], datos = nada) => welcomeSteps(blocks, datos).filter(paso => paso.done).map(paso => paso.id)

  it("un perfil nuevo empieza en cero aunque traiga contenido de ejemplo", () => {
    expect(listos([createBlock("hero"), createBlock("tracks"), createBlock("merch")])).toEqual([])
  })

  it("cada dato real completa sólo su paso", () => {
    const hero = createBlock("hero")
    expect(listos([conDatos(hero, { image: "/api/media/images/a.png" })])).toEqual(["photo"])
    expect(listos([conDatos(hero, { location: "Cusco, Perú" })])).toEqual(["city"])
    expect(listos([hero, conDatos(createBlock("single"), { audioUrl: "/api/media/audio/a.mp3" })])).toEqual(["song"])
    expect(listos([hero], { ...nada, roles: 1 })).toEqual(["role"])
    expect(listos([hero], { ...nada, evidence: 1 })).toEqual(["evidence"])
    expect(listos([hero], { ...nada, following: 2 })).toEqual([])
    expect(listos([hero], { ...nada, following: 3 })).toEqual(["follow"])
  })

  it("un video no cuenta como canción, y lleva al bloque que ya existe", () => {
    const videos = conDatos(createBlock("publicaciones"), { embeds: [{ id: "1", platform: "youtube", url: "https://youtu.be/x" }] })
    const single = createBlock("single")
    const cancion = welcomeSteps([videos, single], nada).find(paso => paso.id === "song")
    expect(cancion).toEqual({ id: "song", done: false, blockId: single.id })
  })
})

describe("copia local del borrador", () => {
  const ahora = 1_800_000_000_000
  const copia = (extra: Partial<LocalDraft> = {}): LocalDraft => ({
    userId: "ana", profileId: "perfil", savedAt: ahora - 1000, baseVersion: 1, baseRevision: 2,
    content: { blocks: [{ id: "hero-1", type: "hero", data: {} }], products: [], services: [] }, ...extra,
  })
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

  it("sólo se ofrece a la misma cuenta y perfil, sin vencer", () => {
    expect(isUsableLocalDraft(copia(), "ana", "perfil", ahora)).toBe(true)
    expect(isUsableLocalDraft(copia(), "beto", "perfil", ahora)).toBe(false)
    expect(isUsableLocalDraft(copia(), "ana", "grupo", ahora)).toBe(false)
    expect(isUsableLocalDraft(copia({ savedAt: ahora - LOCAL_DRAFT_MAX_AGE_MS }), "ana", "perfil", ahora)).toBe(false)
    expect(isUsableLocalDraft(copia({ savedAt: ahora + 1 }), "ana", "perfil", ahora)).toBe(false)
  })

  it("descarta copias con otra forma", () => {
    for (const valor of [null, "texto", {}, { ...copia(), content: undefined },
      copia({ content: { blocks: [null], products: [], services: [] } }),
      copia({ content: { blocks: [{ id: "x", type: "hero" }], products: [], services: [] } })]) {
      expect(isUsableLocalDraft(valor, "ana", "perfil", ahora)).toBe(false)
    }
  })

  it("compara sin importar el orden de las claves ni los vacíos que pierde JSON", () => {
    expect(sameContent({ a: 1, b: { c: 2, d: undefined } }, { b: { d: null, c: 2 }, a: 1 })).toBe(true)
    expect(sameContent([1, 2], [2, 1])).toBe(false)
    expect(sameContent({ a: "x" }, { a: "y" })).toBe(false)
  })

  it("sin IndexedDB, o si lanza al abrir, el editor sigue sin copia", async () => {
    vi.stubGlobal("indexedDB", undefined)
    await expect(readLocalDraft("ana", "perfil")).resolves.toBeNull()
    vi.stubGlobal("indexedDB", { open: () => { throw new DOMException("no permitido", "SecurityError") } })
    await expect(readLocalDraft("ana", "perfil")).resolves.toBeNull()
    await expect(deleteLocalDraft("ana", "perfil")).resolves.toBeUndefined()
  })

  it("si IndexedDB nunca responde, no deja el editor esperando", async () => {
    vi.useFakeTimers()
    vi.stubGlobal("indexedDB", { open: () => ({}) })
    const lectura = readLocalDraft("ana", "perfil")
    await vi.advanceTimersByTimeAsync(2_000)
    await expect(lectura).resolves.toBeNull()
  })
})
