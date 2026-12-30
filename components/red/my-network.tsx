"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "@/components/link"
import { decideRecommendation, fetchMyRecommendations, withdrawRecommendation, type MyRecommendation } from "@/lib/social-network"
import { NOTIFICATIONS_CHANGED } from "@/lib/use-notification-count"

const STATUS = { pending: "Pendiente", published: "Publicada", hidden: "Oculta" } as const
const ACTION = "min-h-11 rounded-full border border-border px-4 text-sm font-semibold hover:bg-accent disabled:opacity-50"

/** Recomendaciones recibidas (aprobar u ocultar) y enviadas (retirar). */
export function MyNetwork() {
  const [items, setItems] = useState<MyRecommendation[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState("")
  const [error, setError] = useState("")
  const generation = useRef(0)

  const load = useCallback(async () => {
    const current = ++generation.current
    try {
      const next = await fetchMyRecommendations()
      if (current === generation.current) { setItems(next); setFailed(false) }
    } catch { if (current === generation.current) setFailed(true) }
  }, [])
  useEffect(() => {
    const counter = generation
    queueMicrotask(() => void load())
    return () => { counter.current += 1 }
  }, [load])

  async function act(id: string, action: () => Promise<unknown>) {
    if (busy) return
    setBusy(id)
    setError("")
    try {
      await action()
      window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED))
    } catch (reason) { setError(reason instanceof Error ? reason.message : "No pudimos guardar el cambio.") }
    await load()
    setBusy("")
  }

  const group = (received: boolean) => items?.filter(item => item.received === received) ?? []
  const card = (item: MyRecommendation) => <li key={item.id} className="space-y-3 rounded-2xl border border-border bg-card p-4" aria-busy={busy === item.id}>
    <p className="flex flex-wrap items-center justify-between gap-2 text-sm">
      <span>{item.received ? "De" : "Para"} <Link href={`/${encodeURIComponent(item.username)}`} className="font-semibold underline-offset-4 hover:underline">{item.name}</Link> · <span className="text-muted-foreground">{item.relation}</span></span>
      <span className="rounded-full border border-border px-2.5 py-0.5 text-xs font-semibold">{STATUS[item.status]}</span>
    </p>
    <p className="whitespace-pre-line break-words text-sm leading-relaxed">{item.body}</p>
    <div className="flex flex-wrap gap-2">
      {item.received ? <>
        {item.status !== "published" && <button type="button" disabled={Boolean(busy)} onClick={() => void act(item.id, () => decideRecommendation(item.id, "published"))} className={ACTION}>Publicar en mi perfil</button>}
        {item.status !== "hidden" && <button type="button" disabled={Boolean(busy)} onClick={() => void act(item.id, () => decideRecommendation(item.id, "hidden"))} className={ACTION}>Ocultar</button>}
      </> : <button type="button" disabled={Boolean(busy)} onClick={() => void act(item.id, () => withdrawRecommendation(item.id))} className={ACTION}>Retirar</button>}
    </div>
  </li>

  return <div className="mx-auto max-w-3xl space-y-8 p-4 sm:p-6">
    <header>
      <h1 className="text-2xl font-bold">Recomendaciones</h1>
      <p className="mt-2 text-sm text-muted-foreground">Lo que otros músicos y clientes cuentan sobre tu trabajo. Nada aparece en tu perfil sin tu aprobación.</p>
    </header>
    {failed && <p role="alert" className="text-sm">No pudimos cargar tus recomendaciones. <button type="button" onClick={() => void load()} className="min-h-11 underline">Reintentar</button></p>}
    {error && <p role="alert" className="text-sm">{error}</p>}
    {!items && !failed && <p role="status" className="text-sm text-muted-foreground">Cargando…</p>}
    {items && ([["Recibidas", true, "Cuando alguien te recomiende, podrás revisarla aquí."], ["Enviadas", false, "Abre el perfil de alguien con quien trabajaste para recomendarle."]] as const).map(([title, received, empty]) =>
      <section key={title} className="space-y-3">
        <h2 className="text-sm font-semibold">{title} ({group(received).length})</h2>
        {group(received).length ? <ul className="space-y-3">{group(received).map(card)}</ul> : <p className="rounded-2xl border border-dashed border-border p-5 text-sm text-muted-foreground">{empty}</p>}
      </section>)}
  </div>
}
