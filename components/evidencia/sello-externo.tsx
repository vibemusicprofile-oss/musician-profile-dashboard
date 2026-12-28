"use client"

import { useState } from "react"
import { Download, Loader2, Stamp } from "lucide-react"
import { supabase } from "@/lib/supabase"

type Estado = "pendiente" | "confirmado" | null

async function tokenDe(ownerUserId: string) {
  const { data, error } = await supabase.auth.getSession()
  if (error || data.session?.user.id !== ownerUserId) throw new Error("session")
  return data.session.access_token
}

/**
 * Sellado OpenTimestamps de una entrada propia: sellar, actualizar (cuando
 * Bitcoin ya confirmó) y descargar el .ots para verificarlo con `ots verify`.
 */
export function SelloExterno({ seq, ownerUserId, confirmadoInicial }: {
  seq: number; ownerUserId: string; confirmadoInicial: boolean | null
}) {
  const [estado, setEstado] = useState<Estado>(confirmadoInicial === null ? null : confirmadoInicial ? "confirmado" : "pendiente")
  const [ocupado, setOcupado] = useState(false)
  const [mensaje, setMensaje] = useState<string | null>(null)

  async function enviar(accion: "sellar" | "actualizar") {
    if (ocupado) return
    setOcupado(true)
    setMensaje(null)
    try {
      const res = await fetch("/api/evidencia/sellar", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${await tokenDe(ownerUserId)}` },
        body: JSON.stringify({ seq, accion }),
      })
      const body = await res.json().catch(() => ({})) as { estado?: Estado; error?: string }
      if (!res.ok) { setMensaje(res.status === 404 && !body.error ? "No disponible." : body.error ?? "No se pudo sellar."); return }
      setEstado(body.estado ?? "pendiente")
      if (accion === "actualizar" && body.estado !== "confirmado") setMensaje("Aún pendiente: Bitcoin suele confirmar en unas horas.")
    } catch {
      setMensaje("No se pudo contactar con el servicio de sellado.")
    } finally {
      setOcupado(false)
    }
  }

  async function descargar() {
    if (ocupado) return
    setOcupado(true)
    setMensaje(null)
    try {
      const res = await fetch(`/api/evidencia/sellar?seq=${seq}`, { headers: { Authorization: `Bearer ${await tokenDe(ownerUserId)}` } })
      if (!res.ok) { setMensaje("No se pudo descargar el sello."); return }
      const url = URL.createObjectURL(await res.blob())
      const a = document.createElement("a")
      a.href = url
      a.download = `vibe-evidencia-${seq}.ots`
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch {
      setMensaje("No se pudo descargar el sello.")
    } finally {
      setOcupado(false)
    }
  }

  const boton = "min-h-11 inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline disabled:opacity-60"
  return (
    <div className="mt-1">
      <div className="flex flex-wrap items-center gap-x-4">
        {estado === null ? (
          <button type="button" className={boton} disabled={ocupado} onClick={() => void enviar("sellar")}>
            {ocupado ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Stamp className="size-3.5" aria-hidden />}
            Sellar con OpenTimestamps
          </button>
        ) : (
          <>
            <span className="text-[11px] text-muted-foreground">
              Sello externo: {estado === "confirmado" ? "confirmado en Bitcoin" : "pendiente de confirmación"}
            </span>
            {estado === "pendiente" && (
              <button type="button" className={boton} disabled={ocupado} onClick={() => void enviar("actualizar")}>
                {ocupado ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Stamp className="size-3.5" aria-hidden />}
                Actualizar
              </button>
            )}
            <button type="button" className={boton} disabled={ocupado} onClick={() => void descargar()}>
              <Download className="size-3.5" aria-hidden /> Descargar .ots
            </button>
          </>
        )}
      </div>
      {mensaje && <p role="status" className="text-[10px] text-muted-foreground">{mensaje}</p>}
    </div>
  )
}
