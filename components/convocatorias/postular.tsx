"use client"

import { useEffect, useId, useState } from "react"
import Link from "@/components/link"
import {
  LIMITES_CONVOCATORIA,
  etiquetaEstadoPostulacion,
  mensajeDeErrorConvocatoria,
  validarMensaje,
  type Convocatoria,
} from "@/lib/convocatorias"
import { useMisPerfiles } from "@/lib/convocatorias-sesion"
import { supabase } from "@/lib/supabase"

const CAJA = "vimbral-layer vimbral-surface rounded-2xl border border-border bg-card/50 p-4 text-sm"
const PRIMARIO = "inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-foreground px-4 text-sm font-semibold text-background disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
const SECUNDARIO = "inline-flex min-h-11 items-center justify-center rounded-xl border border-border px-4 text-sm font-semibold hover:bg-accent disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-primary"
const CAMPO = "w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-primary"

type Mia = { id: string; profile_id: string; estado: string }

export function Postular({ convocatoria }: { convocatoria: Convocatoria }) {
  const sesion = useMisPerfiles()
  const [mias, setMias] = useState<Mia[] | null>(null)
  const [falloMias, setFalloMias] = useState(false)
  const [perfil, setPerfil] = useState("")
  const [mensaje, setMensaje] = useState("")
  const [error, setError] = useState("")
  const [aviso, setAviso] = useState("")
  const [enviando, setEnviando] = useState(false)
  const [vuelta, setVuelta] = useState(0)
  const idMensaje = useId()
  const idPerfil = useId()
  const listo = sesion.estado === "lista"

  useEffect(() => {
    if (!listo) return
    let activo = true
    supabase.from("postulaciones").select("id, profile_id, estado").eq("convocatoria_id", convocatoria.id)
      .then(({ data, error: fallo }) => {
        if (!activo) return
        if (fallo) { setFalloMias(true); return }
        setFalloMias(false)
        setMias((data ?? []) as Mia[])
      })
    return () => { activo = false }
  }, [listo, convocatoria.id, vuelta])

  if (sesion.estado === "cargando" || (listo && mias === null && !falloMias)) {
    return <div className={CAJA} aria-busy="true"><p className="text-muted-foreground">Cargando…</p></div>
  }
  if (sesion.estado === "error" || falloMias) {
    return <div role="alert" className={CAJA}>
      <p>No pudimos comprobar tu sesión.</p>
      <button type="button" className={`mt-3 ${SECUNDARIO}`} onClick={() => { sesion.recargar(); setVuelta(v => v + 1) }}>Reintentar</button>
    </div>
  }
  if (sesion.estado === "sin-sesion") {
    return <div className={CAJA}>
      <p>Inicia sesión con tu perfil para postular.</p>
      <Link href={`/login?redirect=${encodeURIComponent(`/convocatorias/${convocatoria.id}`)}`} className={`mt-3 ${PRIMARIO}`}>Iniciar sesión</Link>
    </div>
  }

  const perfiles = sesion.perfiles
  if (perfiles.some(p => p.id === convocatoria.profileId)) {
    return <div className={CAJA}>
      <p>Esta convocatoria es tuya.</p>
      <Link href="/perfil/convocatorias" className={`mt-3 ${PRIMARIO}`}>Ver postulaciones</Link>
    </div>
  }
  const activas = (mias ?? []).filter(m => m.estado !== "retirada")
  const nombreDe = (id: string) => perfiles.find(p => p.id === id)?.nombre ?? "Tu perfil"
  const disponibles = perfiles.filter(p => !activas.some(m => m.profile_id === p.id))
  const elegido = disponibles.some(p => p.id === perfil) ? perfil : disponibles[0]?.id ?? ""
  const abierta = convocatoria.estado === "abierta"

  async function enviar(evento: React.FormEvent) {
    evento.preventDefault()
    const invalido = validarMensaje(mensaje)
    if (invalido) { setError(invalido); return }
    setEnviando(true)
    setError("")
    setAviso("")
    const { error: fallo } = await supabase.rpc("postular", { p_convocatoria_id: convocatoria.id, p_profile_id: elegido, p_mensaje: mensaje.trim() })
    setEnviando(false)
    if (fallo) { setError(mensajeDeErrorConvocatoria(fallo, "postular")); return }
    setMensaje("")
    setAviso("Postulación enviada. Quien convoca verá tu mensaje y tu perfil.")
    setVuelta(v => v + 1)
  }

  async function retirar(id: string) {
    if (!window.confirm("¿Retirar tu postulación? Podrás volver a postular mientras siga abierta.")) return
    setError("")
    const { error: fallo } = await supabase.rpc("retirar_postulacion", { p_id: id })
    if (fallo) { setError(mensajeDeErrorConvocatoria(fallo, "estado")); return }
    setAviso("Retiraste tu postulación.")
    setVuelta(v => v + 1)
  }

  return (
    <div className="space-y-4">
      {activas.length > 0 && (
        <div className={CAJA}>
          <h2 className="font-semibold">Tus postulaciones</h2>
          <ul className="mt-2 space-y-2">
            {activas.map(m => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-2">
                <span>{nombreDe(m.profile_id)}: <strong>{etiquetaEstadoPostulacion(m.estado)}</strong></span>
                {m.estado !== "rechazada" && (
                  <button type="button" className={SECUNDARIO} onClick={() => void retirar(m.id)}>Retirar</button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      <p role="status" className="text-sm empty:hidden">{aviso}</p>
      {!abierta ? (
        <div className={CAJA}><p>Esta convocatoria está cerrada y ya no recibe postulaciones.</p></div>
      ) : perfiles.length === 0 ? (
        <div className={CAJA}>
          <p>Necesitas un perfil publicado para postular.</p>
          <Link href="/dashboard" className={`mt-3 ${PRIMARIO}`}>Crear mi perfil</Link>
        </div>
      ) : disponibles.length > 0 && (
        <form onSubmit={enviar} noValidate className={`${CAJA} space-y-3`} aria-labelledby={`${idMensaje}-titulo`}>
          <h2 id={`${idMensaje}-titulo`} className="font-semibold">Postular</h2>
          {disponibles.length > 1 && (
            <label htmlFor={idPerfil} className="grid gap-1.5 text-xs font-medium">
              <span>Postular como</span>
              <select id={idPerfil} value={elegido} onChange={e => setPerfil(e.target.value)} className={`${CAMPO} min-h-11`}>
                {disponibles.map(p => <option key={p.id} value={p.id}>{p.esGrupo ? `${p.nombre} (grupo)` : p.nombre}</option>)}
              </select>
            </label>
          )}
          <label htmlFor={idMensaje} className="grid gap-1.5 text-xs font-medium">
            <span>Tu mensaje</span>
            <textarea id={idMensaje} value={mensaje} onChange={e => setMensaje(e.target.value)} rows={6}
              maxLength={LIMITES_CONVOCATORIA.mensaje[1]} required aria-invalid={Boolean(error) || undefined}
              aria-describedby={`${idMensaje}-ayuda${error ? ` ${idMensaje}-error` : ""}`}
              placeholder="Cuéntale tu experiencia, disponibilidad y enlaces a tu trabajo." className={CAMPO} />
          </label>
          <p id={`${idMensaje}-ayuda`} className="text-xs text-muted-foreground">
            {mensaje.trim().length}/{LIMITES_CONVOCATORIA.mensaje[1]} · Mínimo {LIMITES_CONVOCATORIA.mensaje[0]} caracteres. Quien convoca verá tu perfil público.
          </p>
          {error && <p id={`${idMensaje}-error`} role="alert" className="text-sm text-destructive">{error}</p>}
          <button type="submit" disabled={enviando || !elegido} className={PRIMARIO}>{enviando ? "Enviando…" : "Enviar postulación"}</button>
        </form>
      )}
      {error && !(abierta && disponibles.length > 0) && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  )
}
