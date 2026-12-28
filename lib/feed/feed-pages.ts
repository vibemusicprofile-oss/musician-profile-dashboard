import { fetchPublicTrackPage } from "@/lib/musicFeed"
import {
  buildMixedFeed,
  fetchPublicPostPage,
  type FeedItem,
  type FeedSource,
  type MixedFeedCursor,
} from "@/lib/feed/publicPosts"

// Canciones y publicaciones avanzan por separado: cada fuente tiene su cursor,
// así que el fallo de una ni descarta lo que respondió la otra ni le hace
// saltarse contenido cuando se reintenta.

export type FeedPagesState = { items: FeedItem[]; pagination: MixedFeedCursor }
type TrackPage = Awaited<ReturnType<typeof fetchPublicTrackPage>>
type PostPage = Awaited<ReturnType<typeof fetchPublicPostPage>>
export type FeedResults = { tracks?: PromiseSettledResult<TrackPage>; posts?: PromiseSettledResult<PostPage> }

export function sourcesToRequest(pagination: MixedFeedCursor): FeedSource[] {
  return (["tracks", "posts"] as const).filter(name => pagination[name].more || pagination[name].failed)
}

export async function requestFeedSources(
  wanted: FeedSource[], pagination: MixedFeedCursor, signal: AbortSignal,
): Promise<FeedResults> {
  const [tracks, posts] = await Promise.all([
    wanted.includes("tracks")
      ? Promise.allSettled([fetchPublicTrackPage(50, pagination.tracks.cursor ?? undefined, signal)]) : null,
    wanted.includes("posts")
      ? Promise.allSettled([fetchPublicPostPage(60, pagination.posts.cursor ?? undefined, signal)]) : null,
  ])
  return { tracks: tracks?.[0], posts: posts?.[0] }
}

export function applyFeedResults(state: FeedPagesState, results: FeedResults): FeedPagesState {
  const { tracks, posts } = results
  const additions = buildMixedFeed(
    tracks?.status === "fulfilled" ? tracks.value.items : [],
    posts?.status === "fulfilled" ? posts.value.items : [],
  )
  const known = new Set(state.items.map(item => item.id))
  const next = (name: FeedSource) => {
    const result = results[name]
    if (!result) return state.pagination[name]
    return result.status === "fulfilled"
      ? { cursor: result.value.cursor, more: result.value.more }
      : { ...state.pagination[name], failed: true }
  }
  return {
    items: [...state.items, ...additions.filter(item => !known.has(item.id))],
    pagination: { tracks: next("tracks"), posts: next("posts") },
  }
}
