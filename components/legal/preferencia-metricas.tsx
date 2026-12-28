"use client"

import { useSyncExternalStore } from "react"
import {
  EVENTO_CONSENTIMIENTO,
  guardarDecision,
  leerDecision,
  type DecisionCookies,
} from "@/lib/consentimiento-cookies"

// Retirar el permiso tiene que ser tan fácil como darlo. Antes había que borrar
// a mano una clave del almacenamiento del navegador.

function suscribir(alCambiar: () => void): () => void {
  window.addEventListener(EVENTO_CONSENTIMIENTO, alCambiar)
  window.addEventListener("storage", alCambiar)
  return () => {
    window.removeEventListener(EVENTO_CONSENTIMIENTO, alCambiar)
    window.removeEventListener("storage", alCambiar)
  }
}

const ESTADO: Record<DecisionCookies, string> = {
  aceptado: "Ahora mismo: aceptaste las métricas de uso.",
  rechazado: "Ahora mismo: solo lo necesario, sin métricas.",
  "sin-decidir": "Todavía no has elegido, así que no se cargan métricas.",
}

export function PreferenciaMetricas() {
  const decision = useSyncExternalStore<DecisionCookies | "servidor">(suscribir, leerDecision, () => "servidor")
  if (decision === "servidor") return null

  function elegir(valor: "aceptado" | "rechazado") {
    const retira = decision === "aceptado" && valor === "rechazado"
    guardarDecision(valor)
    // El script ya cargado no se puede descargar: sólo una página nueva deja de
    // usarlo. Si la decisión no se pudo guardar, recargar no cambiaría nada.
    if (retira && leerDecision() === "rechazado") window.location.reload()
  }

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border p-4">
      <p role="status" className="w-full">{ESTADO[decision]}</p>
      <button type="button" onClick={() => elegir("rechazado")} aria-pressed={decision === "rechazado"}
        className="min-h-11 rounded-lg border border-border px-4 font-semibold hover:bg-secondary aria-pressed:bg-secondary focus-visible:outline-2 focus-visible:outline-primary">
        No permitir métricas
      </button>
      <button type="button" onClick={() => elegir("aceptado")} aria-pressed={decision === "aceptado"}
        className="min-h-11 rounded-lg border border-border px-4 font-semibold hover:bg-secondary aria-pressed:bg-secondary focus-visible:outline-2 focus-visible:outline-primary">
        Permitir métricas
      </button>
    </div>
  )
}
