"use client"

import { useEffect, useId, useRef, useState } from "react"
import Link from "@/components/link"
import { Quote } from "lucide-react"
import { roleLabels } from "@/components/red/role-labels"
import {
  RECOMMENDATION_LIMITS, RECOMMENDATION_RELATIONS, fetchRecommendations, writeRecommendation,
  type Recommendation, type RecommendationRelation,
} from "@/lib/social-network"

/** Recomendaciones aprobadas por quien las recibe, y el formulario para dejar una. */
export function ProfileRecommendations({ profileId, name, username, isOwner, signedIn }: {
  profileId: string
  name: string
  username: string
  isOwner: boolean
  signedIn: boolean
}) {
  const fieldId = useId()
  const [items, setItems] = useState<Recommendation[] | null>(null)
  const [writing, setWriting] = useState(false)
  const [relation, setRelation] = useState<RecommendationRelation>("banda")
  const [body, setBody] = useState("")
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const lock = useRef(false)

  useEffect(() => {
    let active = true
    fetchRecommendations(profileId).then(next => { if (active) setItems(next) }).catch(() => { if (active) setItems(null) })
    return () => { active = false }
  }, [profileId])

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (lock.current) return
    if (body.trim().length < RECOMMENDATION_LIMITS.min) {
      setMessage({ ok: false, text: `Cuenta un poco más: al menos ${RECOMMENDATION_LIMITS.min} caracteres.` })
      return
    }
    lock.current = true
    setBusy(true)
    setMessage(null)
    try {
      await writeRecommendation(profileId, relation, body)
      setBody("")
      setWriting(false)
      setMessage({ ok: true, text: `Enviada. Se publicará cuando ${name} la apruebe.` })
    } catch (error) {
      setMessage({ ok: false, text: error instanceof Error ? error.message : "No pudimos enviarla." })
    } finally {
      lock.current = false
      setBusy(false)
    }
  }

  // Sin recomendaciones, el propio dueño no necesita una sección vacía en su portal.
  if (!items?.length && isOwner) return null
  const field = "w-full rounded-xl border border-input bg-background px-3 text-sm focus-visible:outline-2 focus-visible:outline-primary"

  return <section aria-labelledby={`${fieldId}-title`} className="rounded-3xl border border-border bg-card/70 p-5 sm:p-7">
    <h2 id={`${fieldId}-title`} className="font-display text-lg font-bold">Recomendaciones</h2>
    {items && items.length > 0 ? <ul className="mt-5 grid gap-4 md:grid-cols-2">
      {items.map(item => <li key={item.id} className="flex flex-col gap-3 rounded-2xl border border-border bg-background/50 p-4">
        <Quote aria-hidden="true" className="size-5 text-primary" />
        <blockquote className="flex-1 whitespace-pre-line break-words text-sm leading-relaxed">{item.body}</blockquote>
        <p className="text-xs text-muted-foreground">
          <Link href={`/${encodeURIComponent(item.username)}`} className="text-sm font-semibold text-foreground underline-offset-4 hover:underline">{item.name}</Link>
          <br />{[item.relation, roleLabels(item.roles)].filter(Boolean).join(" · ")}
        </p>
      </li>)}
    </ul> : <p className="mt-2 text-sm text-muted-foreground">Si trabajaste con {name}, cuenta cómo fue. Se publica sólo si la aprueba.</p>}

    {!isOwner && (signedIn ? writing ? <form onSubmit={submit} aria-busy={busy} className="mt-5 space-y-3">
      <label htmlFor={`${fieldId}-relation`} className="block text-xs font-medium">De dónde se conocen</label>
      <select id={`${fieldId}-relation`} value={relation} disabled={busy} onChange={event => setRelation(event.target.value as RecommendationRelation)} className={`${field} min-h-11`}>
        {Object.entries(RECOMMENDATION_RELATIONS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </select>
      <label htmlFor={`${fieldId}-body`} className="block text-xs font-medium">Tu recomendación</label>
      <textarea id={`${fieldId}-body`} rows={4} required maxLength={RECOMMENDATION_LIMITS.max} disabled={busy} value={body}
        onChange={event => setBody(event.target.value)} className={`${field} py-3`} />
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={busy} className="min-h-11 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-50">{busy ? "Enviando…" : "Enviar recomendación"}</button>
        <button type="button" disabled={busy} onClick={() => setWriting(false)} className="min-h-11 rounded-full px-4 text-sm">Cancelar</button>
      </div>
    </form> : <button type="button" onClick={() => { setWriting(true); setMessage(null) }} className="mt-5 min-h-11 rounded-full border border-border px-5 text-sm font-semibold hover:bg-accent">Recomendar a {name}</button>
      : <Link href={`/login?redirect=${encodeURIComponent(`/${username}`)}`} className="mt-5 inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4">Inicia sesión para recomendar</Link>)}
    {message && <p role={message.ok ? "status" : "alert"} className="mt-3 text-sm">{message.text}</p>}
  </section>
}
