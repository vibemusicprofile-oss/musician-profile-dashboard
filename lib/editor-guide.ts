import {
  createBlock,
  type Block,
  type BlockType,
  type HeroData,
  type PrimaryAction,
  type PublicacionesData,
  type SingleData,
  type TracksData,
} from "@/lib/blocks"

// Primera sesión en el editor: plantillas de partida y cuatro pasos.

export type EditorTemplate = {
  id: string
  label: string
  description: string
  types: BlockType[]
  primaryAction: PrimaryAction
}

export const EDITOR_TEMPLATES: EditorTemplate[] = [
  { id: "artista", label: "Solista o banda", description: "Tu lanzamiento, tu discografía y tu trayectoria.",
    types: ["hero", "single", "tracks", "legado", "publicaciones"], primaryAction: "listen" },
  { id: "productor", label: "Productor", description: "Tus créditos, tu trabajo y tus servicios.",
    types: ["hero", "credits", "tracks", "legado", "service"], primaryAction: "availability" },
  { id: "profesor", label: "Profesor", description: "Tus clases, tu experiencia y tus videos.",
    types: ["hero", "service", "legado", "publicaciones"], primaryAction: "class" },
]

/** Sólo se ofrece sobre un perfil intacto, así que no hay contenido que perder. */
export function applyTemplate(template: EditorTemplate, current: Block[]): Block[] {
  return template.types.map(type => {
    if (type === "hero") {
      const hero = current.find(block => block.type === "hero") ?? createBlock("hero")
      return { ...hero, data: { ...(hero.data as HeroData), primaryAction: template.primaryAction } }
    }
    const block = createBlock(type)
    // Sin los álbumes de ejemplo: quien elige plantilla va a subir los suyos.
    return type === "tracks" ? { ...block, data: { albums: [] } satisfies TracksData } : block
  })
}

export type GuideStepId = "identity" | "sample" | "contact" | "publish"
export type GuideStep = { id: GuideStepId; done: boolean; blockId?: string }

export function guideSteps(blocks: Block[], published: boolean): GuideStep[] {
  const heroBlock = blocks.find(block => block.type === "hero")
  const hero = heroBlock?.data as HeroData | undefined
  const samples = blocks.map(block => {
    if (block.type === "single") return { block, ready: Boolean((block.data as SingleData).audioUrl) }
    if (block.type === "tracks") return { block, ready: ((block.data as TracksData).albums ?? [])
      .some(album => !album.isExample && album.tracks.some(track => track.audioUrl)) }
    // Quien enseña puede mostrarse con un video en vez de una canción.
    if (block.type === "publicaciones") {
      const { items = [], embeds = [] } = block.data as PublicacionesData
      return { block, ready: items.some(item => item.url) || embeds.some(embed => embed.url) }
    }
    return null
  }).filter(sample => sample !== null)

  return [
    { id: "identity", blockId: heroBlock?.id,
      done: Boolean(hero?.name.trim() && hero.image && hero.image !== "/hero-banner.png") },
    { id: "sample", blockId: (samples.find(sample => sample.ready) ?? samples[0])?.block.id,
      done: samples.some(sample => sample.ready) },
    { id: "contact", blockId: heroBlock?.id, done: Boolean(hero?.contactUrl?.trim()) },
    { id: "publish", done: published },
  ]
}
