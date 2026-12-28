import { supabase } from "@/lib/supabase"
import { mapRowToTrack, type FeedTrackRow } from "@/lib/musicFeed"
import { cursorDeUltimaFila, type CursorFeed } from "@/lib/feed/keyset"
import { postPage, type FeedItem } from "@/lib/feed/publicPosts"

const PAGE = 30
export type FollowingCursor = { cursor: CursorFeed | null; more: boolean }
export type FollowingState = { tracks: FollowingCursor; posts: FollowingCursor; items: FeedItem[] }
export const EMPTY_FOLLOWING: FollowingState = { tracks: { cursor: null, more: true }, posts: { cursor: null, more: true }, items: [] }

const dateOf = (item: FeedItem) => Date.parse((item.kind === "track" ? item.track : item.post).createdAt)

/**
 * Mezcla dos listas ordenadas por fecha. Sólo cuenta como visible lo que ya no
 * puede quedar por debajo de algo sin descargar de la otra fuente: de lo
 * contrario, «cargar más» insertaría contenido por encima de donde se está.
 */
export function visibleFollowing(state: FollowingState): FeedItem[] {
  const oldest = (kind: FeedItem["kind"], more: boolean) => {
    if (!more) return -Infinity
    const dates = state.items.filter(item => item.kind === kind).map(dateOf)
    return dates.length ? Math.min(...dates) : Infinity
  }
  const floor = Math.max(oldest("track", state.tracks.more), oldest("post", state.posts.more))
  return state.items.filter(item => dateOf(item) >= floor).sort((a, b) => dateOf(b) - dateOf(a) || a.id.localeCompare(b.id))
}

function args(cursor: CursorFeed | null) {
  return { p_limite: PAGE, ...(cursor ? { p_despues_fecha: cursor.createdAt, p_despues_id: cursor.id } : {}) }
}

export async function loadFollowing(state: FollowingState, signal: AbortSignal): Promise<FollowingState> {
  const limited = AbortSignal.any([signal, AbortSignal.timeout(15_000)])
  const [tracks, posts] = await Promise.all([
    state.tracks.more ? supabase.rpc("canciones_de_seguidos", args(state.tracks.cursor)).abortSignal(limited) : null,
    state.posts.more ? supabase.rpc("publicaciones_de_seguidos", args(state.posts.cursor)).abortSignal(limited) : null,
  ])
  if (tracks?.error || posts?.error) throw new Error("No se pudo cargar el feed de seguidos.")
  const next: FollowingState = { ...state }
  const added: FeedItem[] = []
  if (tracks) {
    const data = (Array.isArray(tracks.data) ? tracks.data : []) as (Omit<FeedTrackRow, "profiles"> & Record<string, unknown>)[]
    added.push(...data.map((row): FeedItem => {
      const track = mapRowToTrack({ ...row, profiles: row as unknown as FeedTrackRow["profiles"] })
      return { kind: "track", id: `track-${track.id}`, track }
    }))
    const cursor = cursorDeUltimaFila(data)
    next.tracks = { cursor, more: data.length === PAGE && cursor !== null }
  }
  if (posts) {
    const page = postPage(posts.data, PAGE)
    added.push(...page.items.map((post): FeedItem => ({ kind: "post", id: `post-${post.id}`, post })))
    next.posts = { cursor: page.cursor, more: page.more }
  }
  next.items = [...new Map([...state.items, ...added].map(item => [item.id, item])).values()]
  return next
}
