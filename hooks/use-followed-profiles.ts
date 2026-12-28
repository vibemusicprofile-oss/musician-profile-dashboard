"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { supabase } from "@/lib/supabase"
import { fetchFollowedIds, setFollow } from "@/lib/social-network"

const FOLLOWS_CHANGED = "vibe:follows-changed"

/**
 * Perfiles que sigue la cuenta. Todos los botones de la página comparten el
 * estado: seguir desde una tarjeta actualiza las demás del mismo artista.
 */
export function useFollowedProfiles() {
  const [ids, setIds] = useState<ReadonlySet<string>>(new Set())
  const [signedIn, setSignedIn] = useState(false)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const generation = useRef(0)

  const load = useCallback(async () => {
    const current = ++generation.current
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const next = session ? await fetchFollowedIds() : []
      if (current !== generation.current) return
      setSignedIn(Boolean(session))
      setIds(new Set(next))
      setFailed(false)
    } catch {
      if (current !== generation.current) return
      setFailed(true)
    }
    setReady(true)
  }, [])

  useEffect(() => {
    // Fuera del callback de Auth: consultar dentro puede retener su candado.
    const schedule = () => queueMicrotask(() => void load())
    const counter = generation
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event !== "TOKEN_REFRESHED") schedule()
    })
    window.addEventListener(FOLLOWS_CHANGED, schedule)
    return () => {
      counter.current += 1
      subscription.unsubscribe()
      window.removeEventListener(FOLLOWS_CHANGED, schedule)
    }
  }, [load])

  const change = useCallback(async (profileId: string, follow: boolean) => {
    await setFollow(profileId, follow)
    setIds(previous => {
      const next = new Set(previous)
      if (follow) next.add(profileId)
      else next.delete(profileId)
      return next
    })
    window.dispatchEvent(new Event(FOLLOWS_CHANGED))
  }, [])

  return { ids, signedIn, ready, failed, change, reload: load }
}
export type FollowedProfiles = ReturnType<typeof useFollowedProfiles>
