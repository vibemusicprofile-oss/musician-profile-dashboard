"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "@/components/link"
import { useRouter } from "next/navigation"
import { ChevronDown, ChevronUp, Lock, Pause, Play, X } from "lucide-react"
import { ConfirmDialog } from "@/components/confirm-dialog"
import FeedShareButton from "@/components/feed/FeedShareButton"
import { ICON_BUTTON, SongList, useEngine } from "@/components/musica/song-list"
import { useToast } from "@/components/toast-provider"
import { playFrom } from "@/lib/play-queue"
import { PLAYLIST_LIMITS, deletePlaylist, fetchPlaylist, move, orderPlaylist, playlistPath, savePlaylist, setInPlaylist, toQueue, type PlaylistDetail } from "@/lib/songs"
import { supabase } from "@/lib/supabase"

const BUTTON = "min-h-11 rounded-xl border border-border px-4 text-sm font-semibold hover:bg-accent disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-primary"
const FIELD = "min-h-11 w-full rounded-xl border border-input bg-background px-3 text-sm focus-visible:outline-2 focus-visible:outline-primary"
const reasonOf = (reason: unknown) => reason instanceof Error ? reason.message : "No pudimos guardar el cambio."

/** `initial` nulo: el servidor (anónimo) no la ve. Puede ser privada y propia. */
export function PlaylistView({ id, initial }: { id: string; initial: PlaylistDetail | null }) {
  const router = useRouter()
  const { showToast } = useToast()
  const engine = useEngine()
  const [list, setList] = useState(initial)
  const [status, setStatus] = useState<"loading" | "ready" | "missing" | "error">(initial ? "ready" : "loading")
  const [editing, setEditing] = useState<{ name: string; description: string; isPublic: boolean } | null>(null)
  const [organizing, setOrganizing] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const generation = useRef(0)

  const load = useCallback(async () => {
    const current = ++generation.current
    try {
      const next = await fetchPlaylist(supabase, id)
      if (current !== generation.current) return
      setList(next)
      setStatus(next ? "ready" : "missing")
    } catch { if (current === generation.current) setStatus(previous => previous === "ready" ? previous : "error") }
  }, [id])
  // Con la sesión del navegador se sabe si es propia; al cambiar de cuenta, se repite.
  useEffect(() => {
    let user: string | null | undefined
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      const next = session?.user.id ?? null
      if (next === user) return
      user = next
      void Promise.resolve().then(load)
    })
    const counter = generation
    return () => { counter.current += 1; subscription.unsubscribe() }
  }, [load])

  async function change(next: PlaylistDetail, save: () => Promise<unknown>) {
    if (busy || !list) return
    const before = list
    setBusy(true)
    setError("")
    setList(next)
    try { await save() } catch (reason) { setList(before); setError(reasonOf(reason)) } finally { setBusy(false) }
  }

  async function saveDetails(event: React.FormEvent) {
    event.preventDefault()
    if (!editing || !list || busy || !editing.name.trim()) return
    setBusy(true)
    setError("")
    try {
      await savePlaylist(supabase, { id, ...editing })
      setList({ ...list, name: editing.name.trim(), description: editing.description.trim() || undefined, isPublic: editing.isPublic })
      setEditing(null)
      showToast("Lista guardada.")
    } catch (reason) { setError(reasonOf(reason)) } finally { setBusy(false) }
  }

  if (status === "loading") return <p role="status" className="py-20 text-center text-sm text-muted-foreground">Cargando la lista…</p>
  if (status === "error") return <div role="alert" className="py-20 text-center text-sm"><p>No pudimos cargar esta lista.</p><button type="button" onClick={() => void load()} className={`mt-4 ${BUTTON}`}>Reintentar</button></div>
  if (!list) return <div className="mx-auto max-w-sm py-20 text-center">
    <Lock aria-hidden="true" className="mx-auto size-8 text-muted-foreground" />
    <h1 className="mt-3 text-xl font-semibold">Esta lista no está disponible</h1>
    <p className="mt-2 text-sm text-muted-foreground">Puede ser privada o haber sido borrada. Si es tuya, inicia sesión.</p>
    <Link href="/musica" className={`mt-4 inline-flex items-center ${BUTTON}`}>Escuchar música</Link>
  </div>

  const playing = engine.playing && list.songs.some(song => song.audioUrl === engine.url)
  const current = list.songs.find(song => song.audioUrl === engine.url) ?? list.songs[0]
  return <>
    <header className="mt-8 space-y-4">
      <div>
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">{!list.isPublic && <Lock aria-hidden="true" className="size-3.5" />}{list.isPublic ? "Lista pública" : "Lista privada"}</p>
        <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-balance break-words sm:text-4xl">{list.name}</h1>
        {list.description && <p className="mt-2 max-w-xl whitespace-pre-line text-sm leading-relaxed">{list.description}</p>}
        <p className="mt-2 text-sm text-muted-foreground">
          {list.author && list.isPublic && <>De <Link href={`/${encodeURIComponent(list.author.username)}`} className="font-medium text-foreground underline underline-offset-4">{list.author.name}</Link> · </>}
          {list.songs.length} {list.songs.length === 1 ? "canción" : "canciones"}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {current && <button type="button" onClick={() => playFrom(toQueue(list.songs), current.audioUrl)}
          className="inline-flex min-h-12 items-center gap-2 rounded-full bg-primary px-6 font-semibold text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
          {playing ? <Pause aria-hidden="true" className="size-5 fill-current" /> : <Play aria-hidden="true" className="size-5 fill-current" />} {playing ? "Pausar" : "Escuchar"}
        </button>}
        {list.isPublic && <FeedShareButton shareUrl={playlistPath(id)} shareTitle={list.name} />}
        {list.isOwner && <>
          <button type="button" disabled={busy} onClick={() => setEditing({ name: list.name, description: list.description ?? "", isPublic: list.isPublic })} className={BUTTON}>Editar</button>
          {list.songs.length > 0 && <button type="button" aria-pressed={organizing} onClick={() => setOrganizing(value => !value)} className={BUTTON}>{organizing ? "Listo" : "Ordenar o quitar"}</button>}
          <button type="button" disabled={busy} onClick={() => setConfirming(true)} className={`${BUTTON} text-destructive`}>Borrar</button>
        </>}
      </div>
      {editing && <form onSubmit={saveDetails} className="max-w-xl space-y-3 rounded-2xl border border-border bg-card p-4">
        <label className="grid gap-1.5 text-sm font-medium">Nombre<input required value={editing.name} maxLength={PLAYLIST_LIMITS.name} onChange={event => setEditing({ ...editing, name: event.target.value })} className={FIELD} /></label>
        <label className="grid gap-1.5 text-sm font-medium">Descripción (opcional)<textarea value={editing.description} maxLength={PLAYLIST_LIMITS.description} rows={3} onChange={event => setEditing({ ...editing, description: event.target.value })} className={`${FIELD} py-2`} /></label>
        <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" checked={editing.isPublic} onChange={event => setEditing({ ...editing, isPublic: event.target.checked })} className="size-5 accent-primary" />
          Pública: cualquiera con el enlace la escucha y ve tu nombre</label>
        <div className="flex gap-2">
          <button type="submit" disabled={busy || !editing.name.trim()} className="min-h-11 rounded-xl bg-foreground px-5 text-sm font-semibold text-background disabled:opacity-50">{busy ? "Guardando…" : "Guardar"}</button>
          <button type="button" disabled={busy} onClick={() => setEditing(null)} className={BUTTON}>Cancelar</button>
        </div>
      </form>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </header>
    <div className="mt-6 pb-16">
      {list.songs.length === 0 ? <div className="py-12 text-center text-sm text-muted-foreground">
        <p>Esta lista todavía no tiene canciones.</p>
        {list.isOwner && <Link href="/musica" className={`mt-4 inline-flex items-center text-foreground ${BUTTON}`}>Buscar canciones</Link>}
      </div> : <SongList songs={list.songs} actions={list.isOwner && organizing ? (song, index) => <>
        {([-1, 1] as const).map(step => <button key={step} type="button" aria-label={`${step < 0 ? "Subir" : "Bajar"} ${song.title}`} className={ICON_BUTTON}
          disabled={busy || (step < 0 ? index === 0 : index === list.songs.length - 1)}
          onClick={() => { const songs = move(list.songs, index, step); void change({ ...list, songs }, () => orderPlaylist(supabase, id, songs.map(item => item.id))) }}>
          {step < 0 ? <ChevronUp aria-hidden="true" className="size-4" /> : <ChevronDown aria-hidden="true" className="size-4" />}
        </button>)}
        <button type="button" aria-label={`Quitar ${song.title} de la lista`} disabled={busy} className={ICON_BUTTON}
          onClick={() => void change({ ...list, songs: list.songs.filter(item => item.id !== song.id) }, () => setInPlaylist(supabase, id, song.id, false))}><X aria-hidden="true" className="size-4" /></button>
      </> : undefined} />}
    </div>
    {confirming && <ConfirmDialog title={`¿Borrar «${list.name}»?`} description="Se borra la lista, no las canciones. No se puede deshacer." confirmLabel="Borrar lista"
      onCancel={() => setConfirming(false)}
      onConfirm={() => {
        setConfirming(false)
        setBusy(true)
        deletePlaylist(supabase, id).then(() => { showToast("Lista borrada."); router.replace("/perfil/mi-musica") })
          .catch(reason => { setError(reasonOf(reason)); setBusy(false) })
      }} />}
  </>
}
