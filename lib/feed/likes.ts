import { supabase } from "@/lib/supabase"
import type { FeedItem } from "@/lib/feed/publicPosts"

export type LikeState = { total: number; liked: boolean }
const CHUNK = 200

/** Identidad de un ítem del feed para la base: la pista o la publicación. */
export function likeTarget(item: FeedItem): { kind: "track" | "post"; id: string } {
  return item.kind === "track" ? { kind: "track", id: item.track.id } : { kind: "post", id: item.post.id }
}

/** Estado de los ítems pedidos, con la misma clave que usa el feed. Lo ausente vale cero. */
export async function fetchLikeState(items: FeedItem[]): Promise<Map<string, LikeState>> {
  const ids = (kind: "track" | "post") => items.map(likeTarget).filter(target => target.kind === kind).map(target => target.id)
  const tracks = ids("track"), posts = ids("post")
  const result = new Map<string, LikeState>(items.map(item => [item.id, { total: 0, liked: false }]))
  for (let start = 0; start < Math.max(tracks.length, posts.length); start += CHUNK) {
    const { data, error } = await supabase.rpc("feed_like_state", {
      p_track_ids: tracks.slice(start, start + CHUNK), p_post_ids: posts.slice(start, start + CHUNK),
    }).abortSignal(AbortSignal.timeout(15_000))
    if (error) throw new Error("No se pudieron cargar los me gusta.")
    for (const row of Array.isArray(data) ? data : []) {
      result.set(`${row.kind}-${row.item_id}`, { total: Number(row.total) || 0, liked: row.liked === true })
    }
  }
  return result
}

export async function saveLike(item: FeedItem, liked: boolean): Promise<LikeState> {
  const target = likeTarget(item)
  const { data, error } = await supabase.rpc("set_feed_like", { p_kind: target.kind, p_item_id: target.id, p_liked: liked })
    .abortSignal(AbortSignal.timeout(15_000))
  const row = Array.isArray(data) ? data[0] : null
  if (error || !row) throw new Error("No se pudo guardar el me gusta.")
  return { total: Number(row.total) || 0, liked: row.liked === true }
}
