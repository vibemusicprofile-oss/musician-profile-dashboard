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

/** null si el bloque no lleva canciones; si no, dice si ya tiene una propia. */
function hasOwnSong(block: Block): boolean | null {
  if (block.type === "single") return Boolean((block.data as SingleData).audioUrl)
  if (block.type === "tracks") return ((block.data as TracksData).albums ?? [])
    .some(album => !album.isExample && album.tracks.some(track => track.audioUrl))
  return null
}

const hasOwnPhoto = (hero: HeroData | undefined) => Boolean(hero?.image && hero.image !== "/hero-banner.png")

export function guideSteps(blocks: Block[], published: boolean): GuideStep[] {
  const heroBlock = blocks.find(block => block.type === "hero")
  const hero = heroBlock?.data as HeroData | undefined
  const samples = blocks.map(block => {
    const song = hasOwnSong(block)
    if (song !== null) return { block, ready: song }
    // Quien enseña puede mostrarse con un video en vez de una canción.
    if (block.type === "publicaciones") {
      const { items = [], embeds = [] } = block.data as PublicacionesData
      return { block, ready: items.some(item => item.url) || embeds.some(embed => embed.url) }
    }
    return null
  }).filter(sample => sample !== null)

  return [
    { id: "identity", blockId: heroBlock?.id,
      done: Boolean(hero?.name.trim() && hasOwnPhoto(hero)) },
    { id: "sample", blockId: (samples.find(sample => sample.ready) ?? samples[0])?.block.id,
      done: samples.some(sample => sample.ready) },
    { id: "contact", blockId: heroBlock?.id, done: Boolean(hero?.contactUrl?.trim()) },
    { id: "publish", done: published },
  ]
}

// Después de la primera publicación: lo que hace que otros músicos te
// encuentren. Comparte con la guía cómo se reconoce una foto y una canción.
export const FOLLOW_GOAL = 3

export type WelcomeStepId = "photo" | "role" | "city" | "song" | "follow" | "evidence"
export type WelcomeStep = { id: WelcomeStepId; done: boolean; blockId?: string }
/** Lo que no vive en los bloques; se consulta en lib/bienvenida.ts. */
export type WelcomeFacts = { roles: number; following: number; evidence: number }

export function welcomeSteps(blocks: Block[], facts: WelcomeFacts): WelcomeStep[] {
  const heroBlock = blocks.find(block => block.type === "hero")
  const hero = heroBlock?.data as HeroData | undefined
  const songs = blocks.filter(block => hasOwnSong(block) !== null)
  return [
    { id: "photo", blockId: heroBlock?.id, done: hasOwnPhoto(hero) },
    { id: "role", done: facts.roles > 0 },
    { id: "city", blockId: heroBlock?.id, done: Boolean(hero?.location?.trim()) },
    { id: "song", blockId: (songs.find(hasOwnSong) ?? songs[0])?.id, done: songs.some(hasOwnSong) },
    { id: "follow", done: facts.following >= FOLLOW_GOAL },
    { id: "evidence", done: facts.evidence > 0 },
  ]
}
