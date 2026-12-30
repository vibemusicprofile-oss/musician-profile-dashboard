"use client"

import { useEffect, useRef, useState } from "react"
import Link from "@/components/link"
import { Heart, Lock, Plus } from "lucide-react"
import { Cover, SongList } from "@/components/musica/song-list"
import { PLAYLIST_LIMITS, fetchFavorites, fetchPlaylists, playlistPath, savePlaylist, type Playlist, type SongPage } from "@/lib/songs"
import { supabase } from "@/lib/supabase"

const BUTTON = "inline-flex min-h-11 items-center gap-2 rounded-xl border border-border px-4 text-sm font-semibold hover:bg-accent disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-primary"

export function MyMusic() {
  const [lists, setLists] = useState<Playlist[] | null>(null)
  const [favorites, setFavorites] = useState<SongPage | null>(null)
  const [offset, setOffset] = useState(50)
  const [failed, setFailed] = useState(false)
  const [name, setName] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const mounted = useRef(true)

  async function load() {
    setFailed(false)
    const [playlists, songs] = await Promise.allSettled([fetchPlaylists(supabase), fetchFavorites(supabase)])
    if (!mounted.current) return
    if (playlists.status === "fulfilled") setLists(playlists.value)
    if (songs.status === "fulfilled") { setFavorites(songs.value); setOffset(50) }
    setFailed(playlists.status === "rejected" || songs.status === "rejected")
  }
  const start = useRef(load)
  useEffect(() => {
    mounted.current = true
    queueMicrotask(() => void start.current())
    return () => { mounted.current = false }
  }, [])

  async function create(event: React.FormEvent) {
    event.preventDefault()
    if (busy || !name.trim()) return
    setBusy(true)
    setError("")
    try {
      await savePlaylist(supabase, { name, isPublic: false })
      setName("")
      setLists(await fetchPlaylists(supabase))
    } catch (reason) { setError(reason instanceof Error ? reason.message : "No pudimos crear la lista.") } finally { setBusy(false) }
  }

  async function more() {
    if (busy) return
    setBusy(true)
    try {
      const next = await fetchFavorites(supabase, offset)
      setFavorites(previous => {
        const seen = new Set(previous?.songs.map(song => song.id))
        return { songs: [...(previous?.songs ?? []), ...next.songs.filter(song => !seen.has(song.id))], more: next.more }
      })
      setOffset(value => value + 50)
    } catch { setFailed(true) } finally { setBusy(false) }
  }

  return <div className="mx-auto max-w-4xl space-y-10 p-4 sm:p-8">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="text-2xl font-bold sm:text-3xl">Mi música</h1><p className="mt-2 text-sm text-muted-foreground">Tus listas y las canciones que marcaste con me gusta.</p></div>
      <Link href="/musica" className={BUTTON}>Buscar canciones</Link>
    </header>
    {failed && <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-4 text-sm"><p>No pudimos cargar todo. Revisa tu conexión.</p><button type="button" onClick={() => void load()} className={BUTTON}>Reintentar</button></div>}
    <section aria-labelledby="listas" className="space-y-4">
      <h2 id="listas" className="text-lg font-semibold">Mis listas</h2>
      <form onSubmit={create} className="flex max-w-md gap-2">
        <label className="min-w-0 flex-1"><span className="sr-only">Nombre de la lista nueva</span>
          <input value={name} onChange={event => setName(event.target.value)} maxLength={PLAYLIST_LIMITS.name} placeholder="Nombre de la lista nueva" className="min-h-11 w-full rounded-xl border border-input bg-background px-3 text-sm focus-visible:outline-2 focus-visible:outline-primary" /></label>
        <button type="submit" disabled={busy || !name.trim()} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-foreground px-4 text-sm font-semibold text-background disabled:opacity-50"><Plus aria-hidden="true" className="size-4" /> Crear</button>
      </form>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {!lists && !failed && <p role="status" className="text-sm text-muted-foreground">Cargando tus listas…</p>}
      {lists?.length === 0 && <p className="text-sm text-muted-foreground">Todavía no tienes listas. Crea una o usa el botón de guardar junto a cualquier canción.</p>}
      {!!lists?.length && <ul className="grid gap-3 sm:grid-cols-2">
        {lists.map(list => <li key={list.id}><Link href={playlistPath(list.id)} className="flex items-center gap-3 rounded-xl border border-border bg-card p-3 hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary">
          <Cover src={list.cover} className="size-14 shrink-0 rounded-lg" />
          <span className="min-w-0"><span className="block truncate font-semibold">{list.name}</span>
            <span className="flex items-center gap-1 text-xs text-muted-foreground">{!list.isPublic && <Lock aria-hidden="true" className="size-3" />}{list.isPublic ? "Pública" : "Privada"} · {list.total} {list.total === 1 ? "canción" : "canciones"}</span></span>
        </Link></li>)}
      </ul>}
    </section>
    <section aria-labelledby="favoritas" className="space-y-2">
      <h2 id="favoritas" className="flex items-center gap-2 text-lg font-semibold"><Heart aria-hidden="true" className="size-5 fill-primary text-primary" /> Me gusta</h2>
      {!favorites && !failed && <p role="status" className="text-sm text-muted-foreground">Cargando tus canciones…</p>}
      {favorites && (favorites.songs.length === 0 ? <p className="text-sm text-muted-foreground">Toca el corazón de una canción y la encontrarás aquí.</p> : <SongList songs={favorites.songs} />)}
      {favorites?.more && <button type="button" disabled={busy} onClick={() => void more()} className={BUTTON}>{busy ? "Cargando…" : "Cargar más"}</button>}
    </section>
  </div>
}
