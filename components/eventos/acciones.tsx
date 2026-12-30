"use client"

import { useState } from "react"
import { CalendarPlus, Share2, Ticket } from "lucide-react"
import { generarIcs, nombreArchivoIcs, type Evento } from "@/lib/eventos"

const SECUNDARIO = "inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-border px-4 text-sm font-semibold hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary"
const PRIMARIO = "inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-foreground px-4 text-sm font-semibold text-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"

export function AccionesEvento({ evento: e }: { evento: Evento }) {
  const [aviso, setAviso] = useState("")

  function descargarIcs() {
    const archivo = new Blob([generarIcs(e)], { type: "text/calendar;charset=utf-8" })
    const url = URL.createObjectURL(archivo)
    const enlace = document.createElement("a")
    enlace.href = url
    enlace.download = nombreArchivoIcs(e.titulo)
    document.body.append(enlace)
    enlace.click()
    enlace.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    setAviso("Archivo de calendario descargado.")
  }

  async function compartir() {
    // El enlace canónico, sin parámetros de seguimiento que traiga la barra de direcciones.
    const url = `${window.location.origin}/eventos/${e.id}`
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ title: e.titulo, url })
        return
      }
      await navigator.clipboard.writeText(url)
      setAviso("Enlace copiado.")
    } catch (error) {
      // Cerrar la hoja de compartir no es un fallo.
      if ((error as { name?: string }).name === "AbortError") return
      setAviso("No pudimos compartir. Copia el enlace de la barra de direcciones.")
    }
  }

  return (
    <div className="space-y-2">
      {e.urlEntradas && e.estado !== "cancelado" && (
        <a href={e.urlEntradas} target="_blank" rel="noopener noreferrer nofollow" className={PRIMARIO}>
          <Ticket aria-hidden="true" className="size-4" /> Conseguir entradas
          <span className="sr-only"> (se abre en otra pestaña)</span>
        </a>
      )}
      <button type="button" onClick={descargarIcs} className={SECUNDARIO}>
        <CalendarPlus aria-hidden="true" className="size-4" /> Añadir a mi calendario
      </button>
      <button type="button" onClick={() => void compartir()} className={SECUNDARIO}>
        <Share2 aria-hidden="true" className="size-4" /> Compartir
      </button>
      <p role="status" className="min-h-5 text-xs text-muted-foreground">{aviso}</p>
    </div>
  )
}
