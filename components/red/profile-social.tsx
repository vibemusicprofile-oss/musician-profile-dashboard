"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "@/components/link"
import { MessageSquare } from "lucide-react"
import { FollowButton } from "@/components/red/follow-button"
import { NetworkDialog } from "@/components/red/network-dialog"
import { useFollowedProfiles } from "@/hooks/use-followed-profiles"
import { fetchSocialSummary, type SocialSummary } from "@/lib/social-network"

const format = new Intl.NumberFormat("es-PE", { notation: "compact" })

/** Seguidores, seguir y escribir. Se carga en el navegador: el perfil público se guarda en caché. */
export function ProfileSocial({ profileId, username, name, isOwner, isBand }: {
  profileId: string
  username: string
  name: string
  isOwner: boolean
  isBand: boolean
}) {
  const follows = useFollowedProfiles()
  const [summary, setSummary] = useState<SocialSummary | null>(null)
  const [open, setOpen] = useState<"followers" | "following" | null>(null)
  const generation = useRef(0)
  const load = useCallback(async () => {
    const current = ++generation.current
    // Sin el resumen se omiten los totales: nunca mostrar un cero que no se consultó.
    const next = await fetchSocialSummary(profileId).catch(() => null)
    if (current === generation.current) setSummary(next)
  }, [profileId])
  useEffect(() => {
    const counter = generation
    queueMicrotask(() => void load())
    return () => { counter.current += 1 }
  }, [load])

  const total = "min-h-11 rounded-lg px-3 text-sm text-muted-foreground hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary"
  return <section aria-label={`Red de ${name}`} className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2">
    {summary && <div className="flex items-center">
      <button type="button" className={total} onClick={() => setOpen("followers")}>
        <strong className="text-foreground">{format.format(summary.followers)}</strong> {summary.followers === 1 ? "seguidor" : "seguidores"}
      </button>
      {!isBand && <button type="button" className={total} onClick={() => setOpen("following")}>
        <strong className="text-foreground">{format.format(summary.following)}</strong> siguiendo
      </button>}
    </div>}
    {!isOwner && <>
      <FollowButton profileId={profileId} name={name} follows={follows} onChange={() => void load()} />
      {!isBand && <Link href={`/perfil/mensajes?con=${encodeURIComponent(username)}`} prefetch={false}
        className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-card/80 px-5 text-sm font-semibold hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
        <MessageSquare aria-hidden="true" className="size-4" /> Mensaje
      </Link>}
    </>}
    {open && <NetworkDialog key={open} profileId={profileId} kind={open} onClose={() => setOpen(null)} />}
  </section>
}
