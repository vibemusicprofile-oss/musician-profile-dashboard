import { supabase } from "@/lib/supabase"
import { mediaUrl } from "@/lib/media-url"
import type { FeedTrack } from "@/lib/musicFeed"
import type { CursorFeed } from "@/lib/feed/keyset"
import { parseMusicianRoles, type MusicianRole } from "@/lib/musician-roles"

// Publicaciones de los usuarios en el feed principal. El contenido son los
// ítems del bloque "publicaciones" que cada perfil ya publicó en su página;
// su identidad y su fecha viven en profile_posts (migración 0072). Mientras
// nadie haya publicado nada, esto devuelve [] y el feed muestra solo música.

export type FeedPost = {
  id: string
  profileId: string
  authorName: string
  username?: string
  mediaType: "image" | "video"
  url: string
  thumbnail?: string
  caption?: string
  roles: MusicianRole[]
  isGroup: boolean
  createdAt: string
}

// El feed principal mezcla dos tipos de contenido en un solo scroll.
export type FeedItem =
  | { kind: "track"; id: string; track: FeedTrack }
  | { kind: "post"; id: string; post: FeedPost }

/** Fila de `publicaciones_publicas_pagina` (migración 0072): una por publicación. */
type PublicacionRow = {
  id: string
  post_key: string
  profile_id: string
  display_name: string | null
  username: string | null
  musician_roles: unknown
  profile_type: string | null
  media_type: string
  url: string
  thumbnail: string | null
  caption: string | null
  published_at: string
}

function esPublicacion(fila: unknown): fila is PublicacionRow {
  if (!fila || typeof fila !== "object") return false
  const f = fila as Record<string, unknown>
  return ["id", "post_key", "profile_id", "media_type", "url", "published_at"]
    .every((campo) => typeof f[campo] === "string" && f[campo] !== "")
}

/**
 * Página de publicaciones del feed, de la más reciente a la más antigua.
 *
 * El `id` es la clave permanente que asigna la base (0072), no la del bloque:
 * publicar el perfil recrea los bloques, y con la clave anterior los
 * comentarios de una foto sin cambios dejaban de verse. La suspensión y la
 * visibilidad las aplica la función en SQL, bajo la RLS del visitante.
 */
export async function fetchPublicPostPage(limit = 60, cursor?: CursorFeed, signal?: AbortSignal) {
  const deadline = AbortSignal.timeout(15_000)
  const { data, error } = await supabase.rpc("publicaciones_publicas_pagina", {
    p_limite: limit,
    ...(cursor ? { p_despues_fecha: cursor.createdAt, p_despues_id: cursor.id } : {}),
  }).abortSignal(signal ? AbortSignal.any([signal, deadline]) : deadline)
  if (error) throw error
  return postPage(data, limit)
}

/** Misma forma de fila para el feed general y el de seguidos (0082). */
export function postPage(data: unknown, limit: number) {
  // Una identidad inventada en el cliente volvería a separar los comentarios.
  if (!Array.isArray(data) || !data.every(esPublicacion)) {
    throw new Error("Respuesta inválida de las publicaciones")
  }

  const items: FeedPost[] = []
  for (const fila of data) {
    if (fila.media_type !== "image" && fila.media_type !== "video") continue
    items.push({
      id: fila.post_key,
      profileId: fila.profile_id,
      authorName: fila.display_name || "Artista Desconocido",
      username: fila.username ?? undefined,
      mediaType: fila.media_type,
      url: mediaUrl(fila.url),
      thumbnail: fila.thumbnail ? mediaUrl(fila.thumbnail) : undefined,
      caption: fila.caption || undefined,
      roles: parseMusicianRoles(fila.musician_roles),
      isGroup: fila.profile_type === "band",
      createdAt: fila.published_at,
    })
  }
  // El cursor sale de la última fila cruda y viaja como texto: pasarlo por Date
  // recortaría los microsegundos y saltaría publicaciones.
  const ultima = data.at(-1)
  const next: CursorFeed | null = ultima ? { createdAt: ultima.published_at, id: ultima.id } : null
  return { items, cursor: next, more: data.length === limit && next !== null }
}

export type FeedSource = "tracks" | "posts"
/** `failed`: la última petición falló; su cursor sigue donde estaba. */
export type FeedSourcePage = { cursor: CursorFeed | null; more: boolean; failed?: boolean }
export type MixedFeedCursor = Record<FeedSource, FeedSourcePage>

/**
 * Mezcla pistas y publicaciones en un solo feed con orden aleatorio
 * (Fisher–Yates). Se baraja en el servidor en cada visita (la home es
 * force-dynamic), así el feed se siente vivo sin necesitar un algoritmo
 * de recomendación todavía.
 */
export function buildMixedFeed(tracks: FeedTrack[], posts: FeedPost[]): FeedItem[] {
  const items: FeedItem[] = [
    ...tracks.map((track): FeedItem => ({ kind: "track", id: `track-${track.id}`, track })),
    ...posts.map((post): FeedItem => ({ kind: "post", id: `post-${post.id}`, post })),
  ]
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[items[i], items[j]] = [items[j], items[i]]
  }
  return items
}
