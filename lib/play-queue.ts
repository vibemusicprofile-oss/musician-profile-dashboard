// Cola de reproducción sobre el motor único: lo que sigue sonando al cambiar de
// página, y lo que suena desde el buscador, las listas y la página de una canción.

import * as audioEngine from "@/lib/audio-engine"
import type { TrackMetadata } from "@/lib/media-session"

export type QueueTrack = TrackMetadata & { audioUrl: string }

const RESTART_AFTER = 3
let queue: QueueTrack[] = []
let index = -1

function options(): audioEngine.PlayOptions {
  const { audioUrl, ...metadata } = queue[index]
  void audioUrl
  return {
    metadata,
    onEnded: () => { if (index + 1 < queue.length) go(index + 1) },
    onNext: index + 1 < queue.length ? () => go(index + 1) : undefined,
    // Como en cualquier reproductor: primero vuelve al inicio de la canción.
    onPrevious: () => {
      if (index === 0 || audioEngine.getState().currentTime > RESTART_AFTER) audioEngine.seek(0)
      else go(index - 1)
    },
  }
}

function go(next: number) {
  index = next
  audioEngine.play(queue[index].audioUrl, options())
}

/** Reproduce la lista desde una pista. Sobre la que ya suena, pausa o reanuda. */
export function playFrom(tracks: QueueTrack[], url: string) {
  const start = tracks.findIndex(track => track.audioUrl === url)
  if (start < 0) return
  if (audioEngine.isCurrent(url) && audioEngine.getState().playing) {
    audioEngine.pause()
    return
  }
  queue = tracks
  go(start)
}

/**
 * La pantalla que reproducía se cierra. Si su música suena, continúa con el resto
 * de su lista; si estaba en pausa, se descarga para no dejar una barra vacía.
 */
export function handOff(tracks: QueueTrack[]) {
  if (!audioEngine.getNowPlaying()?.ownControls) return
  const { url, playing } = audioEngine.getState()
  const current = tracks.findIndex(track => track.audioUrl === url)
  if (!playing || current < 0) {
    audioEngine.stop()
    return
  }
  queue = tracks
  index = current
  audioEngine.adopt(options())
}
