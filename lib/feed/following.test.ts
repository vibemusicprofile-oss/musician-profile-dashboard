import { describe, expect, it, vi } from "vitest"
vi.mock("@/lib/supabase", () => ({ supabase: {} }))
import { visibleFollowing, type FollowingState } from "./following"
import type { FeedItem } from "./publicPosts"

const item = (kind: "track" | "post", day: number) => ({ kind, id: `${kind}-${day}`,
  [kind]: { createdAt: `2026-12-${String(day).padStart(2, "0")}T00:00:00Z` } }) as unknown as FeedItem
const state = (items: FeedItem[], tracksMore: boolean, postsMore: boolean): FollowingState => ({
  items, tracks: { cursor: null, more: tracksMore }, posts: { cursor: null, more: postsMore },
})
const ids = (value: FollowingState) => visibleFollowing(value).map(entry => entry.id)

describe("feed de seguidos", () => {
  it("ordena canciones y publicaciones de la más reciente a la más antigua", () => {
    expect(ids(state([item("track", 3), item("post", 9), item("track", 7)], false, false))).toEqual(["post-9", "track-7", "track-3"])
  })
  it("retiene lo que quedaría por debajo de algo sin descargar", () => {
    // Pueden faltar canciones del día 6: mostrar ya la publicación del 5 la dejaría fuera de orden.
    expect(ids(state([item("track", 8), item("track", 7), item("post", 9), item("post", 5)], true, false))).toEqual(["post-9", "track-8", "track-7"])
  })
  it("una fuente que nunca respondió no deja mostrar un orden inventado", () => {
    expect(ids(state([item("post", 9)], true, false))).toEqual([])
  })
})
