"use client"

import { useEffect, useMemo, useState } from "react"
import { Heart, ListPlus, Pause, Play } from "lucide-react"
import FeedShareButton from "@/components/feed/FeedShareButton"
import { ICON_BUTTON, asFeedItem, useEngine } from "@/components/musica/song-list"
import { PlaylistDialog } from "@/components/musica/playlist-dialog"
import { useToast } from "@/components/toast-provider"
import { useFeedLikes } from "@/hooks/use-feed-likes"
import { playFrom } from "@/lib/play-queue"
import { LYRICS_LIMIT, formatCount, saveLyrics, songPath, toQueue, type Song } from "@/lib/songs"
import { supabase } from "@/lib/supabase"

/** Reproducir, me gusta, guardar y compartir. La cola sigue con más del artista. */
export function SongActions({ song, more }: { song: Song; more: Song[] }) {
  const engine = useEngine()
  const { showToast } = useToast()
  const items = useMemo(() => [asFeedItem(song)], [song])
  const { likeOf, toggle } = useFeedLikes(items, true)
  const [saving, setSaving] = useState(false)
  const playing = engine.url === song.audioUrl && engine.playing
  const { liked, total } = likeOf(items[0].id)

  async function like() {
    const result = await toggle(items[0])
    if (result === "signed-out") showToast("Inicia sesión para guardar tus me gusta.", "error")
    if (result === "error") showToast("No pudimos guardar tu me gusta. Inténtalo de nuevo.", "error")
  }

  return <div className="flex flex-wrap items-center gap-2">
    <button type="button" onClick={() => playFrom(toQueue([song, ...more]), song.audioUrl)}
      className="inline-flex min-h-12 items-center gap-2 rounded-full bg-primary px-6 font-semibold text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
      {playing ? <Pause aria-hidden="true" className="size-5 fill-current" /> : <Play aria-hidden="true" className="size-5 fill-current" />} {playing ? "Pausar" : "Escuchar"}
    </button>
    <button type="button" aria-pressed={liked} aria-label={`Me gusta ${song.title}`} onClick={() => void like()} className={`${ICON_BUTTON} border border-border`}>
      <Heart aria-hidden="true" className={`size-5 ${liked ? "fill-primary text-primary" : ""}`} />
    </button>
    {total > 0 && <span className="text-sm tabular-nums text-muted-foreground">{formatCount(total)}<span className="sr-only"> me gusta</span></span>}
    <button type="button" aria-label={`Guardar ${song.title} en una lista`} onClick={() => setSaving(true)} className={`${ICON_BUTTON} border border-border`}><ListPlus aria-hidden="true" className="size-5" /></button>
    <FeedShareButton shareUrl={songPath(song.id)} shareTitle={`${song.title} — ${song.artist}`} />
    {engine.url === song.audioUrl && engine.error && <p role="alert" className="w-full text-sm text-destructive">{engine.error}</p>}
    {saving && <PlaylistDialog song={song} onClose={() => setSaving(false)} />}
  </div>
}

/** Letra para todos; quien gestiona el perfil puede escribirla aquí mismo. */
export function SongLyrics({ song, initial }: { song: Song; initial?: string }) {
  const { showToast } = useToast()
  const [lyrics, setLyrics] = useState(initial ?? "")
  const [draft, setDraft] = useState<string | null>(null)
  const [canEdit, setCanEdit] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    let generation = 0
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      const current = ++generation
      if (!session) return setCanEdit(false)
      // Fuera del aviso de Auth. La base vuelve a comprobarlo al guardar.
      void Promise.resolve().then(() => supabase.rpc("get_profile_role", { target_profile_id: song.profileId })).then(({ data }) => {
        if (current === generation) setCanEdit(data === "owner" || data === "admin")
      }).catch(() => {})
    })
    return () => { generation += 1; subscription.unsubscribe() }
  }, [song.profileId])

  async function save(event: React.FormEvent) {
    event.preventDefault()
    if (busy || draft === null) return
    setBusy(true)
    setError("")
    try {
      await saveLyrics(supabase, song.id, draft)
      setLyrics(draft.trim())
      setDraft(null)
      showToast("Letra guardada.")
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No pudimos guardar la letra.")
    } finally { setBusy(false) }
  }

  if (!lyrics && !canEdit) return null
  return <section aria-labelledby="letra" className="space-y-3">
    <div className="flex items-center justify-between gap-3">
      <h2 id="letra" className="text-lg font-semibold">Letra</h2>
      {canEdit && draft === null && <button type="button" onClick={() => setDraft(lyrics)} className="min-h-11 rounded-lg px-3 text-sm font-semibold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-primary">{lyrics ? "Editar letra" : "Agregar letra"}</button>}
    </div>
    {draft !== null ? <form onSubmit={save} className="space-y-3">
      <label className="block"><span className="sr-only">Letra de la canción</span>
        <textarea value={draft} onChange={event => setDraft(event.target.value)} maxLength={LYRICS_LIMIT} rows={14} placeholder="Escribe o pega la letra…"
          className="w-full rounded-xl border border-input bg-background p-3 text-sm leading-relaxed focus-visible:outline-2 focus-visible:outline-primary" />
      </label>
      <p className="text-xs text-muted-foreground">Publica sólo letras tuyas o con permiso de su autor.</p>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className="min-h-11 rounded-xl bg-foreground px-5 text-sm font-semibold text-background disabled:opacity-50">{busy ? "Guardando…" : "Guardar letra"}</button>
        <button type="button" disabled={busy} onClick={() => { setDraft(null); setError("") }} className="min-h-11 rounded-xl border border-border px-5 text-sm font-semibold">Cancelar</button>
      </div>
    </form> : lyrics ? <p className="whitespace-pre-line text-base leading-relaxed">{lyrics}</p>
      : <p className="text-sm text-muted-foreground">Sólo tú ves este espacio hasta que agregues la letra.</p>}
  </section>
}
