"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { supabase } from "@/lib/supabase"
import { fetchLikeState, saveLike, type LikeState } from "@/lib/feed/likes"
import type { FeedItem } from "@/lib/feed/publicPosts"

export type LikeResult = "ok" | "signed-out" | "error"
const NONE: LikeState = { total: 0, liked: false }

/** Me gusta guardados en la base. El corazón responde al instante y se corrige si no se pudo guardar. */
export function useFeedLikes(items: FeedItem[], enabled: boolean) {
  const [state, setState] = useState<ReadonlyMap<string, LikeState>>(new Map())
  const requested = useRef(new Set<string>())
  const busy = useRef(new Set<string>())
  const [session, setSession] = useState(0)

  useEffect(() => {
    let user: string | null | undefined
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, next) => {
      const id = next?.user.id ?? null
      if (id === user) return
      user = id
      // Otra cuenta (o ninguna): los corazones anteriores no son suyos.
      requested.current.clear()
      setState(new Map())
      setSession(value => value + 1)
    })
    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!enabled) return
    const known = requested.current
    const missing = items.filter(item => !known.has(item.id))
    if (missing.length === 0) return
    let active = true
    let settled = false
    missing.forEach(item => known.add(item.id))
    fetchLikeState(missing).then(next => {
      if (!active) return
      settled = true
      // Lo ya tocado manda: la respuesta puede ser anterior a ese toque.
      setState(previous => new Map([...next, ...previous]))
    }).catch(() => { if (active) { settled = true; missing.forEach(item => known.delete(item.id)) } })
    return () => {
      active = false
      // Sólo lo que quedó a medias se vuelve a pedir.
      if (!settled) missing.forEach(item => known.delete(item.id))
    }
  }, [items, enabled, session])

  const toggle = useCallback(async (item: FeedItem): Promise<LikeResult> => {
    if (!enabled || busy.current.has(item.id)) return "ok"
    busy.current.add(item.id)
    let before = NONE
    const put = (value: LikeState) => setState(previous => new Map(previous).set(item.id, value))
    try {
      const { data } = await supabase.auth.getSession()
      if (!data.session) return "signed-out"
      before = state.get(item.id) ?? NONE
      const liked = !before.liked
      put({ liked, total: Math.max(0, before.total + (liked ? 1 : -1)) })
      put(await saveLike(item, liked))
      return "ok"
    } catch {
      put(before)
      return "error"
    } finally {
      busy.current.delete(item.id)
    }
  }, [enabled, state])

  return { likeOf: (id: string) => state.get(id) ?? NONE, toggle }
}
