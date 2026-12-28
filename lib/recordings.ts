import type { Album, Block, SingleData, SocialLink, TracksData } from "@/lib/blocks"

// Identidad de las grabaciones.
//
// `recordingId` es de Vibe: se crea una vez, vive en el contenido y acompaña a
// la pista aunque cambien su título, su orden o su archivo. Hace portables los
// créditos. NO es un ISRC ni lo reemplaza: ese código lo asigna una entidad
// autorizada, y aquí sólo se guarda si el artista ya lo tiene.

/** `PE-A1B-26-00001` → `PEA1B2600001`. Devuelve null si no tiene forma de ISRC. */
export function normalizeIsrc(raw: unknown): string | null {
  if (typeof raw !== "string") return null
  const code = raw.toUpperCase().replace(/^\s*ISRC[\s:]*/, "").replace(/[\s-]/g, "")
  return /^[A-Z]{2}[A-Z0-9]{3}\d{7}$/.test(code) ? code : null
}

/** Asigna identidad a las grabaciones con audio que aún no la tienen. */
export function ensureRecordingIds(blocks: Block[], createId: () => string = () => crypto.randomUUID()): Block[] {
  return blocks.map(block => {
    if (block.type === "single") {
      const data = block.data as SingleData
      return data.audioUrl && !data.recordingId ? { ...block, data: { ...data, recordingId: createId() } } : block
    }
    if (block.type !== "tracks") return block
    const data = block.data as TracksData
    const missing = (album: Album) => !album.isExample && album.tracks.some(track => track.audioUrl && !track.recordingId)
    if (!(data.albums ?? []).some(missing)) return block
    return { ...block, data: { ...data, albums: data.albums.map(album => missing(album) ? {
      ...album,
      tracks: album.tracks.map(track => track.audioUrl && !track.recordingId ? { ...track, recordingId: createId() } : track),
    } : album) } }
  })
}

export type Release = {
  /** Segmento de la URL: id de grabación del single o id del álbum. */
  id: string
  title: string
  kind: "single" | "album"
  cover?: string
  year?: string
  genre?: string
  description?: string
  links: SocialLink[]
  tracks: { title: string; duration: string; audioUrl?: string; recordingId?: string; isrc?: string }[]
}

const SEGMENTO = /^[A-Za-z0-9_-]{1,100}$/

/** Lanzamientos publicados, sin los álbumes de ejemplo del editor. */
export function listReleases(blocks: Block[]): Release[] {
  return blocks.flatMap((block): Release[] => {
    if (block.type === "single") {
      const data = block.data as SingleData
      if (!data.audioUrl || !data.title.trim()) return []
      return [{
        id: data.recordingId ?? "single", kind: "single", title: data.title,
        cover: data.cover || undefined, year: data.year || undefined, genre: data.genre || undefined,
        description: data.description, links: data.links ?? [],
        tracks: [{ title: data.title, duration: data.duration, audioUrl: data.audioUrl,
          recordingId: data.recordingId, isrc: normalizeIsrc(data.isrc) ?? undefined }],
      }]
    }
    if (block.type !== "tracks") return []
    return ((block.data as TracksData).albums ?? []).flatMap((album): Release[] => {
      if (album.isExample || !album.title.trim() || !album.tracks.some(track => track.audioUrl)) return []
      return [{
        id: album.id, kind: "album", title: album.title,
        cover: album.cover && album.cover !== "/album-1.png" ? album.cover : undefined,
        year: album.year || undefined, genre: album.genre || undefined,
        description: album.descriptions?.find(text => text.trim()), links: album.links ?? [],
        tracks: album.tracks.filter(track => track.audioUrl).map(track => ({
          title: track.title, duration: track.duration, audioUrl: track.audioUrl,
          recordingId: track.recordingId, isrc: normalizeIsrc(track.isrc) ?? undefined,
        })),
      }]
    })
  }).filter((release, index, all) => SEGMENTO.test(release.id) && all.findIndex(other => other.id === release.id) === index)
}

/** La ficha sólo aporta si lleva a alguna plataforma. */
export function hasReleasePage(release: Release): boolean {
  return release.links.some(link => link.href.trim() !== "")
}
