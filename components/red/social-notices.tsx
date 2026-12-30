"use client"

import { useEffect, useState } from "react"
import Link from "@/components/link"
import { fetchSocialPending } from "@/lib/social-network"

/** Lo pendiente de la red. El total de la campana incluye esto: aquí se ve de dónde sale. */
export function SocialNotices() {
  const [pending, setPending] = useState<Awaited<ReturnType<typeof fetchSocialPending>> | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let active = true
    fetchSocialPending().then(next => { if (active) setPending(next) }).catch(() => { if (active) setFailed(true) })
    return () => { active = false }
  }, [])
  if (failed) return <p role="alert" className="text-sm">No pudimos consultar tus mensajes, recomendaciones y postulaciones.</p>
  const items = pending ? [
    [pending.messages, "mensaje sin leer", "mensajes sin leer", "/perfil/mensajes"],
    [pending.recommendations, "recomendación por revisar", "recomendaciones por revisar", "/perfil/red"],
    [pending.applications, "postulación nueva", "postulaciones nuevas", "/perfil/convocatorias"],
  ] as const : []
  const visible = items.filter(([total]) => total > 0)
  if (visible.length === 0) return null
  return <ul className="flex flex-wrap gap-2">{visible.map(([total, one, many, href]) => <li key={href}>
    <Link href={href} className="inline-flex min-h-11 items-center rounded-full border border-border bg-card px-4 text-sm font-semibold hover:bg-accent">{total} {total === 1 ? one : many}</Link>
  </li>)}</ul>
}
