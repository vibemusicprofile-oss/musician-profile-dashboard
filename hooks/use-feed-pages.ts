"use client"

import { useEffect, useRef, useState } from "react"
import {
  applyFeedResults,
  requestFeedSources,
  sourcesToRequest,
  type FeedPagesState,
} from "@/lib/feed/feed-pages"
import type { FeedItem, FeedSource, MixedFeedCursor } from "@/lib/feed/publicPosts"

export function useFeedPages(source: FeedItem[], pagination: MixedFeedCursor) {
  const [state, setState] = useState<FeedPagesState & { source: FeedItem[]; loading: boolean }>(
    { source, items: source, pagination, loading: false })
  const pending = useRef<AbortController | null>(null)
  if (state.source !== source) setState({ source, items: source, pagination, loading: false })
  useEffect(() => () => { pending.current?.abort(); pending.current = null }, [source])

  /** Sin argumento pide todo lo pendiente; con él, reintenta sólo esa fuente. */
  async function loadMore(only?: FeedSource) {
    const wanted = only ? [only] : sourcesToRequest(state.pagination)
    if (pending.current || wanted.length === 0) return
    const controller = new AbortController()
    pending.current = controller
    const before = state.pagination
    setState(previous => ({ ...previous, loading: true }))
    const results = await requestFeedSources(wanted, before, controller.signal)
    if (!controller.signal.aborted) {
      setState(previous => previous.source !== source ? previous
        : { ...previous, ...applyFeedResults(previous, results), loading: false })
    }
    if (pending.current === controller) pending.current = null
  }

  const failed = (["tracks", "posts"] as const).filter(name => state.pagination[name].failed)
  return { items: state.items, more: sourcesToRequest(state.pagination).length > 0,
    loading: state.loading, failed, loadMore }
}
