"use client"

import { useSyncExternalStore } from "react"
import { CircleSlash2, Orbit } from "lucide-react"

const STORAGE_KEY = "vimbral-motion-paused"
const CHANGE_EVENT = "vimbral-motion-change"
type MotionState = "playing" | "paused" | "reduced"

function getMotionState(): MotionState {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return "reduced"
  return document.documentElement.dataset.motionPaused === "true" ? "paused" : "playing"
}

function subscribeToMotion(callback: () => void) {
  const media = window.matchMedia("(prefers-reduced-motion: reduce)")
  const syncStorage = () => {
    try {
      if (window.localStorage.getItem(STORAGE_KEY) === "true") {
        document.documentElement.dataset.motionPaused = "true"
      } else {
        delete document.documentElement.dataset.motionPaused
      }
    } catch {
      // La animación sigue siendo operable aunque el almacenamiento esté bloqueado.
    }
    callback()
  }
  window.addEventListener(CHANGE_EVENT, syncStorage)
  window.addEventListener("storage", syncStorage)
  media.addEventListener("change", callback)
  return () => {
    window.removeEventListener(CHANGE_EVENT, syncStorage)
    window.removeEventListener("storage", syncStorage)
    media.removeEventListener("change", callback)
  }
}

function getServerMotionState(): MotionState {
  return "playing"
}

export function MotionPreference() {
  const state = useSyncExternalStore(subscribeToMotion, getMotionState, getServerMotionState)
  const paused = state !== "playing"

  function toggleMotion() {
    if (state === "reduced") return
    const nextPaused = !paused
    try {
      window.localStorage.setItem(STORAGE_KEY, String(nextPaused))
    } catch {
      // Se mantiene el ajuste en esta pestaña si el navegador bloquea storage.
    }
    if (nextPaused) document.documentElement.dataset.motionPaused = "true"
    else delete document.documentElement.dataset.motionPaused
    window.dispatchEvent(new Event(CHANGE_EVENT))
  }

  return (
    <button
      type="button"
      aria-label={state === "reduced" ? "Movimiento reducido por la configuración del sistema" : paused ? "Reanudar animaciones" : "Pausar animaciones"}
      aria-pressed={paused}
      disabled={state === "reduced"}
      onClick={toggleMotion}
      className="vimbral-motion-toggle fixed z-[55] inline-flex size-11 items-center justify-center gap-2 rounded-full sm:h-11 sm:w-auto border border-border/80 bg-card/90 text-xs font-semibold text-foreground shadow-lg shadow-black/30 backdrop-blur-md transition-colors hover:border-primary/60 hover:bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-default disabled:opacity-80 sm:px-4"
    >
      {/* Sin íconos de reproductor: junto a la música, "Pausar" parecía detener la canción. */}
      {state === "playing" ? <Orbit aria-hidden="true" className="size-4" /> : <CircleSlash2 aria-hidden="true" className="size-4" />}
      {/* En el teléfono sólo el ícono: con texto tapaba enlaces y botones del pie. */}
      <span className="max-sm:sr-only">{state === "reduced" ? "Movimiento reducido" : "Animaciones"}</span>
    </button>
  )
}
