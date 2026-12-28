"use client"

import { useEffect, useState } from "react"
import { Pause, Play } from "lucide-react"
import * as audioEngine from "@/lib/audio-engine"
import type { TrackMetadata } from "@/lib/media-session"

/** Reproducir o pausar una pista con el motor global, con su error visible. */
export function TrackButton({ url, metadata, label, className, showState = false }: {
  url: string
  metadata: TrackMetadata
  /** Texto visible; si falta, el botón muestra sólo el ícono. */
  label?: string
  className: string
  /** Cambia el texto a "Pausar" mientras suena. */
  showState?: boolean
}) {
  const [engine, setEngine] = useState<audioEngine.AudioEngineState>(audioEngine.getState)
  useEffect(() => audioEngine.subscribe(setEngine), [])
  const current = engine.url === url
  const playing = current && engine.playing
  const Icon = playing ? Pause : Play
  return (
    <>
      <button type="button" onClick={() => audioEngine.toggle(url, { metadata })} className={className}
        aria-label={label ? undefined : `${playing ? "Pausar" : "Reproducir"} ${metadata.title}`}>
        <Icon aria-hidden="true" className="size-4 shrink-0 fill-current" />
        {label && <span>{showState && playing ? "Pausar" : label}</span>}
      </button>
      {current && engine.error && <p role="alert" className="w-full text-sm text-destructive">{engine.error}</p>}
    </>
  )
}
