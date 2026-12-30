// Controles del sistema (pantalla de bloqueo, auriculares, notificación del
// teléfono) para la pista que suena en lib/audio-engine.
//
// Es un añadido y nunca una condición para reproducir: donde el navegador no
// admite Media Session, o rechaza una acción concreta, la música sigue igual.

export type TrackMetadata = {
  title: string
  artist?: string
  album?: string
  artwork?: string
  /** Página de la canción o del artista: a dónde lleva la barra inferior. */
  href?: string
}

export type MediaSessionControls = {
  play: () => void
  pause: () => void
  seekTo: (time: number) => void
  /** Posición actual: las acciones de avance llegan sin ella. */
  position: () => number
  next?: () => void
  previous?: () => void
}

const SALTO_POR_DEFECTO = 10

function session(): MediaSession | null {
  return typeof navigator !== "undefined" && "mediaSession" in navigator ? navigator.mediaSession : null
}

function setAction(target: MediaSession, action: MediaSessionAction, handler: MediaSessionActionHandler | null) {
  // Un navegador que no conoce una acción lanza TypeError; las demás sirven.
  try { target.setActionHandler(action, handler) } catch { /* Acción no admitida. */ }
}

function absoluteUrl(value: string): string | null {
  try {
    const url = new URL(value, window.location.href)
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null
  } catch { return null }
}

/** Muestra la pista y conecta los botones. `null` retira ambos. */
export function setMediaSessionTrack(track: TrackMetadata | null, controls: MediaSessionControls | null) {
  const target = session()
  if (!target) return
  const artwork = track?.artwork ? absoluteUrl(track.artwork) : null
  target.metadata = track && typeof MediaMetadata !== "undefined" ? new MediaMetadata({
    title: track.title,
    artist: track.artist ?? "",
    album: track.album ?? "",
    artwork: artwork ? [{ src: artwork }] : [],
  }) : null

  setAction(target, "play", controls ? () => controls.play() : null)
  setAction(target, "pause", controls ? () => controls.pause() : null)
  setAction(target, "seekto", controls ? details => {
    if (typeof details.seekTime === "number") controls.seekTo(details.seekTime)
  } : null)
  setAction(target, "seekbackward", controls ? details =>
    controls.seekTo(controls.position() - (details.seekOffset ?? SALTO_POR_DEFECTO)) : null)
  setAction(target, "seekforward", controls ? details =>
    controls.seekTo(controls.position() + (details.seekOffset ?? SALTO_POR_DEFECTO)) : null)
  setAction(target, "nexttrack", controls?.next ?? null)
  setAction(target, "previoustrack", controls?.previous ?? null)
}

export function setMediaSessionState(state: MediaSessionPlaybackState) {
  const target = session()
  if (target && target.playbackState !== state) target.playbackState = state
}

export function setMediaSessionPosition(duration: number, position: number) {
  const target = session()
  if (!target || typeof target.setPositionState !== "function") return
  try {
    // Sin duración conocida (o en una transmisión) no hay barra que mostrar, y
    // una posición mayor que la duración lanza TypeError.
    if (!Number.isFinite(duration) || duration <= 0) target.setPositionState()
    else target.setPositionState({ duration, playbackRate: 1, position: Math.min(Math.max(0, position), duration) })
  } catch { /* La barra del sistema es opcional. */ }
}
