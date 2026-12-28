"use client"

import { useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { Check, Plus } from "lucide-react"
import { useToast } from "@/components/toast-provider"
import type { FollowedProfiles } from "@/hooks/use-followed-profiles"

export function FollowButton({ profileId, name, follows, compact = false, onChange }: {
  profileId: string
  name: string
  follows: FollowedProfiles
  compact?: boolean
  onChange?: (following: boolean) => void
}) {
  const router = useRouter()
  const { showToast } = useToast()
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const following = follows.ids.has(profileId)

  async function toggle() {
    if (!follows.signedIn) {
      router.push(`/login?redirect=${encodeURIComponent(window.location.pathname)}`)
      return
    }
    if (lock.current) return
    lock.current = true
    setBusy(true)
    try {
      await follows.change(profileId, !following)
      onChange?.(!following)
    } catch (error) {
      showToast(error instanceof Error ? error.message : "No pudimos guardar el cambio.", "error")
    } finally {
      lock.current = false
      setBusy(false)
    }
  }

  return <button type="button" disabled={busy || !follows.ready} aria-pressed={following} onClick={() => void toggle()}
    aria-label={`${following ? "Dejar de seguir a" : "Seguir a"} ${name}`}
    className={`inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-full border text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60 ${compact ? "px-3.5 text-xs" : "px-6"} ${
      following ? "border-border bg-card/80 text-foreground hover:bg-accent" : "border-primary bg-primary text-primary-foreground hover:opacity-90"
    }`}>
    {following ? <Check aria-hidden="true" className="size-4" /> : <Plus aria-hidden="true" className="size-4" />}
    {following ? "Siguiendo" : "Seguir"}
  </button>
}
