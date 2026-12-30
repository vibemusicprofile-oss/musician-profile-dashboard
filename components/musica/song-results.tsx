"use client"

import { useEffect, useRef, useState } from "react"
import { SearchX } from "lucide-react"
import { SongList } from "@/components/musica/song-list"
import { searchSongs, type SongOrder, type SongPage } from "@/lib/songs"
import { supabase } from "@/lib/supabase"

/** `initial` nulo = la primera página falló en el servidor. */
export function SongResults({ query, order, initial }: { query: string; order: SongOrder; initial: SongPage | null }) {
  const [page, setPage] = useState(initial)
  const [offset, setOffset] = useState(initial ? 24 : 0)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(initial === null)
  const pending = useRef<AbortController | null>(null)
  useEffect(() => () => { pending.current?.abort(); pending.current = null }, [])

  async function loadMore() {
    if (pending.current) return
    const control = new AbortController()
    pending.current = control
    setLoading(true)
    setFailed(false)
    try {
      const next = await searchSongs(supabase, query, order, offset, control.signal)
      if (control.signal.aborted) return
      setPage(previous => {
        const seen = new Set(previous?.songs.map(song => song.id))
        return { songs: [...(previous?.songs ?? []), ...next.songs.filter(song => !seen.has(song.id))], more: next.more }
      })
      setOffset(value => value + 24)
    } catch {
      if (!control.signal.aborted) setFailed(true)
    } finally {
      if (!control.signal.aborted) setLoading(false)
      if (pending.current === control) pending.current = null
    }
  }

  const songs = page?.songs ?? []
  return (
    <section aria-labelledby="canciones-titulo" aria-busy={loading} className="mt-6 pb-16">
      {/* Sin búsqueda, el orden elegido arriba ya hace de título visible. */}
      <h2 id="canciones-titulo" className={query ? "text-base font-semibold" : "sr-only"}>{query ? `Resultados para «${query}»` : order === "populares" ? "Lo más escuchado este mes" : "Lo más nuevo"}</h2>
      {page && songs.length === 0 && !page.more && <div className="mx-auto max-w-sm py-12 text-center">
        <SearchX aria-hidden="true" className="mx-auto size-8 text-muted-foreground" />
        <p className="mt-3 text-lg font-semibold">{query ? "No encontramos esa canción" : "Todavía no hay canciones"}</p>
        <p className="mt-2 text-sm text-muted-foreground">{query ? "Prueba con otra palabra del título o con el nombre del artista." : "Aquí aparecerá la música que publiquen los artistas."}</p>
      </div>}
      {songs.length > 0 && <div className="mt-2"><SongList songs={songs} showPlays /></div>}
      <div className="mt-6 space-y-3 text-center">
        {failed && <p role="alert" className="text-sm text-destructive">No pudimos cargar {page ? "más canciones" : "la música"}. Revisa tu conexión.</p>}
        {(failed || page?.more) && <button type="button" disabled={loading} onClick={() => void loadMore()}
          className="min-h-11 rounded-xl border border-border px-5 text-sm font-semibold hover:bg-accent disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-primary">
          {loading ? "Cargando…" : failed ? "Reintentar" : "Cargar más canciones"}
        </button>}
      </div>
    </section>
  )
}
