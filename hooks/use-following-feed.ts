"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { EMPTY_FOLLOWING, loadFollowing, visibleFollowing, type FollowingState } from "@/lib/feed/following"

/** Lo publicado por quienes se sigue. Se pide al abrir el filtro, no en cada visita al feed. */
export function useFollowingFeed(enabled: boolean) {
  const [state, setState] = useState<FollowingState>(EMPTY_FOLLOWING)
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading")
  const latest = useRef<FollowingState>(EMPTY_FOLLOWING)
  const pending = useRef<AbortController | null>(null)

  const load = useCallback(async (from: FollowingState) => {
    pending.current?.abort()
    const controller = new AbortController()
    pending.current = controller
    setStatus("loading")
    try {
      const next = await loadFollowing(from, controller.signal)
      if (controller.signal.aborted) return
      latest.current = next
      setState(next)
      setStatus("ready")
    } catch {
      if (!controller.signal.aborted) setStatus("failed")
    }
  }, [])

  // Cada vez que se abre empieza de nuevo: quizá se siguió a alguien entre medio.
  useEffect(() => {
    if (!enabled) return
    queueMicrotask(() => void load(EMPTY_FOLLOWING))
    const controller = pending
    return () => { controller.current?.abort() }
  }, [enabled, load])

  return {
    items: useMemo(() => visibleFollowing(state), [state]),
    more: state.tracks.more || state.posts.more,
    loading: status === "loading",
    failed: status === "failed",
    loadMore: () => void load(latest.current),
  }
}
