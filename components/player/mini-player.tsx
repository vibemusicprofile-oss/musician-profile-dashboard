"use client"

import { useEffect, useSyncExternalStore } from "react"
import Link from "@/components/link"
import { usePathname } from "next/navigation"
import { Music, Pause, Play, SkipBack, SkipForward, X } from "lucide-react"
import * as audioEngine from "@/lib/audio-engine"
import { listenThreshold, sendMetric } from "@/lib/metrics-client"

const subscribe = (onChange: () => void) => audioEngine.subscribe(onChange)
const nothing = () => null
const IDLE: audioEngine.AudioEngineState = { url: null, playing: false, currentTime: 0, duration: 0 }
const idle = () => IDLE

const BUTTON = "inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-accent disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-primary"

/** Cuenta la escucha cuando de verdad se oyó: adelantar la canción no suma. */
function useListenCounter() {
  useEffect(() => {
    let url: string | null = null
    let last = 0
    let heard = 0
    let sent = false
    return audioEngine.subscribe(state => {
      // Al volver a empezar la misma canción se cuenta de nuevo (la base decide si suma).
      if (state.url !== url || (sent && state.currentTime < 1 && last > 1)) {
        url = state.url
        heard = 0
        sent = false
      }
      const step = state.currentTime - last
      last = state.currentTime
      if (!url || sent || !audioEngine.getNowPlaying()) return
      if (state.playing && step > 0 && step < 2) heard += step
      if (heard >= listenThreshold(state.duration)) {
        sent = true
        void sendMetric("escucha", url)
      }
    })
  }, [])
}

/** Barra inferior: aparece cuando suena algo y la página no muestra sus propios controles. */
export function MiniPlayer() {
  const pathname = usePathname()
  const state = useSyncExternalStore(subscribe, audioEngine.getState, idle)
  const now = useSyncExternalStore(subscribe, audioEngine.getNowPlaying, nothing)
  useListenCounter()

  // El editor tiene sus propias preescuchas y su pie ocupa ese mismo lugar.
  const editing = pathname === "/dashboard"
  useEffect(() => {
    if (editing && audioEngine.getNowPlaying()) audioEngine.stop()
  }, [editing])

  if (!now || now.ownControls || !state.url || editing) return null
  const { track } = now
  const percent = state.duration > 0 ? Math.min(100, (state.currentTime / state.duration) * 100) : 0
  const text = <>
    <span className="block truncate text-sm font-semibold">{track.title}</span>
    <span className="block truncate text-xs text-muted-foreground">
      {state.error ? "No se pudo reproducir" : track.artist}
    </span>
  </>

  return (
    <section aria-label="Reproductor" data-mini-player=""
      className="vibe-mini-player fixed inset-x-3 z-[54] mx-auto max-w-xl overflow-hidden rounded-2xl border border-border bg-card/95 text-foreground shadow-xl shadow-black/40 backdrop-blur-xl">
      <div className="flex items-center gap-1 p-2 pl-2.5">
        {track.artwork ? (
           
          <img src={track.artwork} alt="" width={44} height={44} className="size-11 shrink-0 rounded-lg object-cover" />
        ) : <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-muted"><Music aria-hidden="true" className="size-5 text-muted-foreground" /></span>}
        {track.href ? (
          <Link href={track.href} className="min-w-0 flex-1 rounded-lg px-2 py-1 focus-visible:outline-2 focus-visible:outline-primary">{text}</Link>
        ) : <div className="min-w-0 flex-1 px-2 py-1">{text}</div>}
        <button type="button" aria-label="Canción anterior" onClick={now.previous} disabled={!now.previous} className={`${BUTTON} max-[420px]:hidden`}>
          <SkipBack aria-hidden="true" className="size-4 fill-current" />
        </button>
        <button type="button" aria-label={`${state.playing ? "Pausar" : "Reproducir"} ${track.title}`}
          onClick={() => (state.playing ? audioEngine.pause() : audioEngine.resume())}
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-foreground text-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
          {state.playing ? <Pause aria-hidden="true" className="size-4 fill-current" /> : <Play aria-hidden="true" className="size-4 translate-x-px fill-current" />}
        </button>
        <button type="button" aria-label="Canción siguiente" onClick={now.next} disabled={!now.next} className={BUTTON}>
          <SkipForward aria-hidden="true" className="size-4 fill-current" />
        </button>
        <button type="button" aria-label="Cerrar reproductor" onClick={() => audioEngine.stop()} className={BUTTON}>
          <X aria-hidden="true" className="size-4" />
        </button>
      </div>
      <input type="range" min={0} max={state.duration || 0} step={1} value={Math.min(state.currentTime, state.duration || 0)}
        onChange={event => audioEngine.seek(Number(event.target.value))} aria-label="Posición de la canción"
        aria-valuetext={`${Math.floor(state.currentTime)} de ${Math.floor(state.duration)} segundos`}
        style={{ background: `linear-gradient(to right, var(--primary) ${percent}%, var(--border) ${percent}%)` }}
        className="vibe-mini-seek block h-1.5 w-full cursor-pointer appearance-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary" />
    </section>
  )
}
