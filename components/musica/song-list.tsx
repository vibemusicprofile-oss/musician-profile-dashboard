"use client"

import { useMemo, useState, useSyncExternalStore, type ReactNode } from "react"
import Link from "@/components/link"
import { Heart, ListPlus, Music, Pause, Play } from "lucide-react"
import { PlaylistDialog } from "@/components/musica/playlist-dialog"
import { useToast } from "@/components/toast-provider"
import { useFeedLikes } from "@/hooks/use-feed-likes"
import * as audioEngine from "@/lib/audio-engine"
import type { FeedItem } from "@/lib/feed/publicPosts"
import { playFrom } from "@/lib/play-queue"
import { formatCount, formatDuration, songPath, toQueue, type Song } from "@/lib/songs"

export const ICON_BUTTON = "inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-accent disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-primary"
const IDLE = audioEngine.getState()

/** Los me gusta se guardan con la misma identidad que en el feed. */
export function asFeedItem(song: Song): FeedItem {
  return { kind: "track", id: `track-${song.id}`, track: {
    id: song.id, profileId: song.profileId, title: song.title, audioUrl: song.audioUrl, coverImageUrl: song.cover,
    durationSeconds: song.seconds, artistName: song.artist, username: song.username, roles: [], isGroup: song.isGroup, createdAt: song.createdAt,
  } }
}

export function useEngine() {
  return useSyncExternalStore(onChange => audioEngine.subscribe(onChange), audioEngine.getState, () => IDLE)
}

export function Cover({ src, className }: { src?: string; className: string }) {
  return src
     
    ? <img src={src} alt="" loading="lazy" className={`${className} object-cover`} />
    : <span className={`${className} flex items-center justify-center bg-muted`}><Music aria-hidden="true" className="size-1/3 text-muted-foreground" /></span>
}

/** Canciones una bajo otra. Reproducir una sigue con las demás de la lista. */
export function SongList({ songs, showPlays = false, actions }: {
  songs: Song[]
  showPlays?: boolean
  /** Botones propios de la página (quitar, mover). */
  actions?: (song: Song, index: number) => ReactNode
}) {
  const engine = useEngine()
  const { showToast } = useToast()
  const items = useMemo(() => songs.map(asFeedItem), [songs])
  const { likeOf, toggle } = useFeedLikes(items, true)
  const [saving, setSaving] = useState<Song | null>(null)

  async function like(item: FeedItem) {
    const result = await toggle(item)
    if (result === "signed-out") showToast("Inicia sesión para guardar tus me gusta.", "error")
    if (result === "error") showToast("No pudimos guardar tu me gusta. Inténtalo de nuevo.", "error")
  }

  return <>
    <ol className="divide-y divide-border/60">
      {songs.map((song, index) => {
        const current = engine.url === song.audioUrl
        const playing = current && engine.playing
        const { liked } = likeOf(items[index].id)
        return (
          <li key={song.id} className="flex items-center gap-1 py-2">
            <button type="button" onClick={() => playFrom(toQueue(songs), song.audioUrl)} aria-label={`${playing ? "Pausar" : "Reproducir"} ${song.title}`}
              className="group relative size-12 shrink-0 overflow-hidden rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
              <Cover src={song.cover} className="size-12" />
              <span className={`absolute inset-0 flex items-center justify-center bg-black/50 text-white transition-opacity ${current ? "" : "sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-visible:opacity-100"}`}>
                {playing ? <Pause aria-hidden="true" className="size-5 fill-current" /> : <Play aria-hidden="true" className="size-5 translate-x-px fill-current" />}
              </span>
            </button>
            <div className="min-w-0 flex-1 px-2">
              <Link href={songPath(song.id)} className={`block truncate rounded py-0.5 text-sm font-semibold hover:underline focus-visible:outline-2 focus-visible:outline-primary ${current ? "text-primary" : ""}`}>{song.title}</Link>
              <Link href={`/${encodeURIComponent(song.username)}`} className="block truncate rounded py-0.5 text-xs text-muted-foreground hover:underline focus-visible:outline-2 focus-visible:outline-primary">{song.artist}</Link>
            </div>
            {showPlays && song.plays > 0 && <span className="hidden px-2 text-xs tabular-nums text-muted-foreground sm:block">{formatCount(song.plays)} {song.plays === 1 ? "escucha" : "escuchas"}</span>}
            {song.seconds && <span className="hidden w-10 text-right text-xs tabular-nums text-muted-foreground min-[480px]:block">{formatDuration(song.seconds)}</span>}
            <button type="button" aria-pressed={liked} aria-label={`Me gusta ${song.title}`} onClick={() => void like(items[index])} className={ICON_BUTTON}>
              <Heart aria-hidden="true" className={`size-4 ${liked ? "fill-primary text-primary" : ""}`} />
            </button>
            <button type="button" aria-label={`Guardar ${song.title} en una lista`} onClick={() => setSaving(song)} className={ICON_BUTTON}>
              <ListPlus aria-hidden="true" className="size-4" />
            </button>
            {actions?.(song, index)}
          </li>
        )
      })}
    </ol>
    {saving && <PlaylistDialog key={saving.id} song={saving} onClose={() => setSaving(null)} />}
  </>
}
