import type { SupabaseClient } from "@supabase/supabase-js"
import { mediaUrl } from "@/lib/media-url"
import type { QueueTrack } from "@/lib/play-queue"

// Canciones publicadas (0086): buscador, página propia, favoritas y listas.

export type Song = {
  id: string
  profileId: string
  title: string
  audioUrl: string
  cover?: string
  seconds?: number
  createdAt: string
  artist: string
  username: string
  isGroup: boolean
  plays: number
  likes: number
}
export type SongPage = { songs: Song[]; more: boolean }
export type SongOrder = "recientes" | "populares"
export type Playlist = { id: string; name: string; description?: string; isPublic: boolean; total: number; contains: boolean; cover?: string }
export type PlaylistDetail = {
  id: string; name: string; description?: string; isPublic: boolean; isOwner: boolean
  author?: { username: string; name: string }; songs: Song[]
}

export const SONGS_PER_PAGE = 24
const FAVORITES_PER_PAGE = 50
export const PLAYLIST_LIMITS = { name: 80, description: 300 } as const
export const LYRICS_LIMIT = 8000
export const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

export const songPath = (id: string) => `/cancion/${id}`
export const playlistPath = (id: string) => `/lista/${id}`

const text = (value: unknown) => typeof value === "string" && value.trim() ? value.trim() : undefined
const count = (value: unknown) => { const n = Number(value); return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0 }

/** Lectura defensiva: una fila incompleta se omite, no rompe la página. */
export function readSong(value: unknown): Song | null {
  if (!value || typeof value !== "object") return null
  const row = value as Record<string, unknown>
  const title = text(row.title), username = text(row.username), audio = text(row.audio_url)
  if (typeof row.id !== "string" || !UUID.test(row.id) || typeof row.profile_id !== "string" || !title || !username || !audio) return null
  const audioUrl = mediaUrl(audio)
  if (!/^(https:\/\/|\/api\/media\/)/.test(audioUrl)) return null
  const cover = text(row.cover_image_url)
  const coverUrl = cover ? mediaUrl(cover) : undefined
  return {
    id: row.id, profileId: row.profile_id, title, audioUrl, username,
    cover: coverUrl && /^(https:\/\/|\/api\/media\/)/.test(coverUrl) ? coverUrl : undefined,
    seconds: count(row.duration_seconds) || undefined,
    createdAt: typeof row.created_at === "string" ? row.created_at : "",
    artist: text(row.artist_name) ?? username,
    isGroup: row.is_group === true, plays: count(row.plays), likes: count(row.likes),
  }
}
const readSongs = (rows: unknown) => (Array.isArray(rows) ? rows : []).map(readSong).filter((song): song is Song => song !== null)

export function toQueue(songs: Song[]): QueueTrack[] {
  return songs.map(song => ({ audioUrl: song.audioUrl, title: song.title, artist: song.artist, artwork: song.cover, href: songPath(song.id) }))
}

export function formatDuration(seconds?: number): string {
  if (!seconds) return ""
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`
}
export const formatCount = (value: number) => new Intl.NumberFormat("es-PE", { notation: "compact" }).format(value)

const deadline = (signal?: AbortSignal) => signal ? AbortSignal.any([signal, AbortSignal.timeout(15_000)]) : AbortSignal.timeout(15_000)

function page(rows: unknown, size: number): SongPage {
  // La base envía una de más para saber si queda otra página.
  const list = Array.isArray(rows) ? rows : []
  return { songs: readSongs(list.slice(0, size)), more: list.length > size }
}

export async function searchSongs(client: SupabaseClient, query: string, order: SongOrder, from = 0, signal?: AbortSignal): Promise<SongPage> {
  const { data, error } = await client.rpc("buscar_musica", { p_consulta: query || null, p_orden: order, p_desde: from }).abortSignal(deadline(signal))
  if (error) throw new Error("No se pudo buscar música.")
  return page(data, SONGS_PER_PAGE)
}

/** Null = no existe o no está disponible. Lanza si la base no respondió. */
export async function fetchSong(client: SupabaseClient, id: string): Promise<{ song: Song; lyrics?: string } | null> {
  if (!UUID.test(id)) return null
  const { data, error } = await client.rpc("cancion_publica", { p_id: id }).abortSignal(deadline())
  if (error) throw new Error("No se pudo cargar la canción.")
  const song = readSong(data)
  return song ? { song, lyrics: text((data as Record<string, unknown>).lyrics) } : null
}

export async function fetchSongsOf(client: SupabaseClient, profileId: string, limit = 50): Promise<Song[]> {
  const { data, error } = await client.from("music_feed")
    .select("id, profile_id, title, audio_url, cover_image_url, duration_seconds, created_at, profiles ( display_name, username, profile_type, is_suspended )")
    .eq("profile_id", profileId).order("created_at", { ascending: false }).order("id", { ascending: false }).limit(limit).abortSignal(deadline())
  if (error) throw new Error("No se pudieron cargar las canciones.")
  return readSongs((data ?? []).map(row => {
    const author = (Array.isArray(row.profiles) ? row.profiles[0] : row.profiles) as Record<string, unknown> | null
    if (!author || author.is_suspended === true) return null
    return { ...row, artist_name: author.display_name, username: author.username, is_group: author.profile_type === "band" }
  }))
}

export async function fetchFavorites(client: SupabaseClient, from = 0): Promise<SongPage> {
  const { data, error } = await client.rpc("mis_canciones_favoritas", { p_desde: from }).abortSignal(deadline())
  if (error) throw new Error("No se pudieron cargar tus favoritas.")
  return page(data, FAVORITES_PER_PAGE)
}

export async function fetchPlaylists(client: SupabaseClient, trackId?: string): Promise<Playlist[]> {
  const { data, error } = await client.rpc("mis_listas", { p_track_id: trackId ?? null }).abortSignal(deadline())
  if (error || !Array.isArray(data)) throw new Error("No se pudieron cargar tus listas.")
  return data.filter(row => typeof row.id === "string" && text(row.name)).map(row => ({
    id: row.id, name: row.name, description: text(row.description), isPublic: row.is_public === true,
    total: count(row.total), contains: row.contains === true, cover: text(row.cover) ? mediaUrl(row.cover) : undefined,
  }))
}

export async function fetchPlaylist(client: SupabaseClient, id: string): Promise<PlaylistDetail | null> {
  if (!UUID.test(id)) return null
  const { data, error } = await client.rpc("lista_de_canciones", { p_id: id }).abortSignal(deadline())
  if (error) throw new Error("No se pudo cargar la lista.")
  if (!data || typeof data !== "object") return null
  const row = data as Record<string, unknown>
  const author = row.author as Record<string, unknown> | null
  const username = text(author?.username)
  return {
    id, name: text(row.name) ?? "Lista", description: text(row.description), isPublic: row.is_public === true,
    isOwner: row.is_owner === true, author: username ? { username, name: text(author?.name) ?? username } : undefined,
    songs: readSongs(row.tracks),
  }
}

const REASONS: [string, string][] = [
  ["sesion_requerida", "Inicia sesión para continuar."],
  ["perfil_requerido", "Para publicar una lista necesitas un perfil activo."],
  ["limite_de_listas", "Llegaste a las 100 listas. Borra alguna para crear otra."],
  ["lista_llena", "Esta lista ya tiene 500 canciones."],
  ["limite_de_escritura", "Hiciste muchos cambios seguidos. Espera un momento."],
  ["contenido_no_disponible", "Esta canción ya no está disponible."],
]
async function write<T>(client: SupabaseClient, name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await client.rpc(name, args).abortSignal(deadline())
  if (error) throw new Error(REASONS.find(([code]) => error.message?.includes(code))?.[1] ?? "No pudimos guardar el cambio. Inténtalo de nuevo.")
  return data as T
}
export const savePlaylist = (client: SupabaseClient, input: { id?: string; name: string; description?: string; isPublic: boolean }) =>
  write<string>(client, "guardar_lista", { p_id: input.id ?? null, p_nombre: input.name.trim(), p_descripcion: input.description?.trim() || null, p_publica: input.isPublic })
export const deletePlaylist = (client: SupabaseClient, id: string) => write<boolean>(client, "borrar_lista", { p_id: id })
export const setInPlaylist = (client: SupabaseClient, id: string, trackId: string, inside: boolean) =>
  write<boolean>(client, "poner_en_lista", { p_id: id, p_track_id: trackId, p_dentro: inside })
export const orderPlaylist = (client: SupabaseClient, id: string, trackIds: string[]) =>
  write<boolean>(client, "ordenar_lista", { p_id: id, p_track_ids: trackIds })
export const saveLyrics = (client: SupabaseClient, trackId: string, lyrics: string) =>
  write<boolean>(client, "guardar_letra", { p_track_id: trackId, p_letra: lyrics })

/** Mueve un elemento sin salirse de los extremos. */
export function move<T>(list: T[], from: number, step: -1 | 1): T[] {
  const to = from + step
  if (from < 0 || from >= list.length || to < 0 || to >= list.length) return list
  const next = [...list]
  ;[next[from], next[to]] = [next[to], next[from]]
  return next
}
