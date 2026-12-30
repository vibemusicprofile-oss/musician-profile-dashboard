"use client"

import { useEffect, useRef, useState } from "react"
import { Plus, X } from "lucide-react"
import { useToast } from "@/components/toast-provider"
import { PLAYLIST_LIMITS, fetchPlaylists, savePlaylist, setInPlaylist, type Playlist, type Song } from "@/lib/songs"
import { supabase } from "@/lib/supabase"

const FIELD = "min-h-11 w-full rounded-xl border border-input bg-background px-3 text-sm focus-visible:outline-2 focus-visible:outline-primary"

/** Poner o quitar una canción de las listas propias, o crear una con ella dentro. */
export function PlaylistDialog({ song, onClose }: { song: Song; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const { showToast } = useToast()
  const [lists, setLists] = useState<Playlist[]>([])
  const [status, setStatus] = useState<"loading" | "ready" | "signed-out" | "error">("loading")
  const [name, setName] = useState("")
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState("")

  async function load() {
    setStatus("loading")
    try {
      const { data } = await supabase.auth.getSession()
      if (!data.session) return setStatus("signed-out")
      setLists(await fetchPlaylists(supabase, song.id))
      setStatus("ready")
    } catch { setStatus("error") }
  }
  const start = useRef(load)
  useEffect(() => {
    ref.current?.showModal()
    queueMicrotask(() => void start.current())
  }, [])

  async function toggle(list: Playlist) {
    if (busy) return
    setBusy(list.id)
    setError("")
    const put = (next: Playlist) => setLists(all => all.map(item => item.id === next.id ? next : item))
    // Se marca al instante y se deshace si no se pudo guardar.
    put({ ...list, contains: !list.contains, total: Math.max(0, list.total + (list.contains ? -1 : 1)) })
    try {
      await setInPlaylist(supabase, list.id, song.id, !list.contains)
    } catch (reason) {
      put(list)
      setError(reason instanceof Error ? reason.message : "No pudimos guardar el cambio.")
    } finally { setBusy(null) }
  }

  async function create(event: React.FormEvent) {
    event.preventDefault()
    if (busy || !name.trim()) return
    setBusy("nueva")
    setError("")
    try {
      const id = await savePlaylist(supabase, { name, isPublic: false })
      await setInPlaylist(supabase, id, song.id, true)
      showToast(`Guardada en «${name.trim()}».`)
      ref.current?.close()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No pudimos crear la lista.")
      void load()
    } finally { setBusy(null) }
  }

  return (
    <dialog ref={ref} aria-labelledby="playlist-title" onClose={onClose}
      onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close() }}
      className="m-auto max-h-[80dvh] w-[min(26rem,calc(100vw-2rem))] rounded-2xl border border-border bg-card p-0 text-foreground shadow-2xl backdrop:bg-black/60">
      <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-border bg-card py-2 pl-5 pr-2">
        <h2 id="playlist-title" className="min-w-0 truncate text-base font-semibold">Guardar «{song.title}»</h2>
        <button type="button" aria-label="Cerrar" onClick={() => ref.current?.close()} className="flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary"><X aria-hidden="true" className="size-5" /></button>
      </div>
      <div className="space-y-4 p-4">
        {status === "loading" && <p role="status" className="py-4 text-center text-sm text-muted-foreground">Cargando tus listas…</p>}
        {status === "signed-out" && <div className="space-y-3 py-2 text-center text-sm">
          <p>Inicia sesión para guardar canciones en tus listas.</p>
          {/* Navegación completa: el acceso lee el destino al cargar. */}
          <a href={`/login?redirect=${encodeURIComponent(`/cancion/${song.id}`)}`} className="inline-flex min-h-11 items-center rounded-xl bg-foreground px-5 font-semibold text-background">Iniciar sesión</a>
        </div>}
        {status === "error" && <p role="alert" className="text-center text-sm">No pudimos cargar tus listas. <button type="button" onClick={() => void load()} className="min-h-11 underline">Reintentar</button></p>}
        {status === "ready" && <>
          {lists.length > 0 && <ul className="space-y-1">
            {lists.map(list => <li key={list.id}>
              <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl px-2 hover:bg-accent has-focus-visible:outline-2 has-focus-visible:outline-primary">
                <input type="checkbox" checked={list.contains} disabled={busy !== null} onChange={() => void toggle(list)} className="size-5 shrink-0 accent-primary" />
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{list.name}</span>
                <span className="text-xs text-muted-foreground">{list.total} {list.total === 1 ? "canción" : "canciones"}</span>
              </label>
            </li>)}
          </ul>}
          <form onSubmit={create} className="flex gap-2">
            <label className="min-w-0 flex-1"><span className="sr-only">Nombre de la lista nueva</span>
              <input value={name} onChange={event => setName(event.target.value)} maxLength={PLAYLIST_LIMITS.name} placeholder={lists.length ? "Lista nueva" : "Ponle nombre a tu primera lista"} className={FIELD} />
            </label>
            <button type="submit" disabled={busy !== null || !name.trim()} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-foreground px-4 text-sm font-semibold text-background disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
              <Plus aria-hidden="true" className="size-4" /> Crear
            </button>
          </form>
        </>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </div>
    </dialog>
  )
}
