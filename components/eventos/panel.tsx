"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "@/components/link"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { FormularioEvento } from "@/components/eventos/formulario"
import { useMisPerfiles } from "@/lib/convocatorias-sesion"
import {
  haPasado,
  instanteDesdeLocal,
  leerEvento,
  localDesdeInstante,
  mensajeDeErrorEvento,
  textoFechaHora,
  textoLugar,
  type Evento,
} from "@/lib/eventos"
import { supabase } from "@/lib/supabase"

const CAJA = "vimbral-layer vimbral-surface rounded-2xl border border-border bg-card/50 p-4"
const PRIMARIO = "inline-flex min-h-11 items-center justify-center rounded-xl bg-foreground px-5 text-sm font-semibold text-background disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
const SECUNDARIO = "inline-flex min-h-11 items-center justify-center rounded-xl border border-border px-4 text-sm font-semibold hover:bg-accent disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-primary"
const CAMPO = "min-h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-primary aria-[invalid=true]:border-destructive"

type Carga = { estado: "cargando" } | { estado: "error" } | { estado: "ok"; datos: Evento[] }

export function PanelAgenda({ abrirNuevo }: { abrirNuevo: boolean }) {
  const sesion = useMisPerfiles()
  const lista = sesion.estado === "lista"
  const [edicion, setEdicion] = useState<{ modo: "nuevo" } | { modo: "editar"; evento: Evento } | null>(abrirNuevo ? { modo: "nuevo" } : null)
  const [aviso, setAviso] = useState("")
  const [carga, setCarga] = useState<Carga>({ estado: "cargando" })
  const [vuelta, setVuelta] = useState(0)
  const [borrando, setBorrando] = useState<Evento | null>(null)
  const [reprogramando, setReprogramando] = useState<Evento | null>(null)
  const recargar = useCallback(() => setVuelta(v => v + 1), [])

  useEffect(() => {
    if (!lista) return
    let vivo = true
    supabase.rpc("mis_eventos").then(({ data, error }) => {
      if (!vivo) return
      setCarga(error || !Array.isArray(data) ? { estado: "error" }
        : { estado: "ok", datos: data.map(leerEvento).filter((e): e is Evento => e !== null) })
    })
    return () => { vivo = false }
  }, [lista, vuelta])

  if (sesion.estado === "cargando") return <p aria-busy="true" className="p-6 text-sm text-muted-foreground">Cargando…</p>
  if (sesion.estado === "sin-sesion") {
    return <div className={`${CAJA} m-6 max-w-md`}>
      <p className="text-sm">Inicia sesión para publicar tus eventos.</p>
      <Link href="/login?redirect=/perfil/agenda" className={`mt-3 ${PRIMARIO}`}>Iniciar sesión</Link>
    </div>
  }
  if (sesion.estado === "error") {
    return <div role="alert" className={`${CAJA} m-6 max-w-md text-sm`}>
      <p>No pudimos comprobar tu sesión.</p>
      <button type="button" onClick={sesion.recargar} className={`mt-3 ${SECUNDARIO}`}>Reintentar</button>
    </div>
  }

  async function cancelar(e: Evento) {
    setAviso("")
    const { error } = await supabase.rpc("cancelar_evento", { p_id: e.id })
    setAviso(error ? mensajeDeErrorEvento(error) : `Cancelaste «${e.titulo}». Quien abra el enlace verá que fue cancelado.`)
    recargar()
  }

  async function borrar(e: Evento) {
    setBorrando(null)
    setAviso("")
    const { error } = await supabase.rpc("borrar_evento", { p_id: e.id })
    setAviso(error ? mensajeDeErrorEvento(error) : `Borraste «${e.titulo}».`)
    recargar()
  }

  async function reprogramar(e: Evento, fecha: string, hora: string) {
    const instante = instanteDesdeLocal(fecha, hora, e.zona)
    if (!instante) { setAviso("Esa fecha u hora no existe en la zona del evento."); return false }
    const { error } = await supabase.rpc("reprogramar_evento", { p_id: e.id, p_inicia_at: instante.toISOString(), p_zona: e.zona })
    setAviso(error ? mensajeDeErrorEvento(error) : `Reprogramaste «${e.titulo}».`)
    if (!error) { setReprogramando(null); recargar() }
    return !error
  }

  return (
    <main className="mx-auto w-full max-w-4xl space-y-5 p-4 text-foreground sm:p-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">Agenda</h1>
          <p className="mt-1 text-sm text-muted-foreground">Publica tus conciertos: aparecen en Eventos y en tu perfil público.</p>
        </div>
        <Link href="/eventos" className={SECUNDARIO}>Ver la agenda pública</Link>
      </div>
      <p role="status" className="text-sm empty:hidden">{aviso}</p>

      {edicion ? (
        <FormularioEvento key={edicion.modo === "editar" ? edicion.evento.id : "nuevo"} perfiles={sesion.perfiles}
          inicial={edicion.modo === "editar" ? edicion.evento : null}
          onCancelar={() => setEdicion(null)}
          onGuardado={() => { setAviso(edicion.modo === "editar" ? "Cambios guardados." : "Evento publicado."); setEdicion(null); recargar() }} />
      ) : sesion.perfiles.length === 0 ? (
        <div className={CAJA}><p className="text-sm">Necesitas un perfil para publicar eventos.</p>
          <Link href="/dashboard" className={`mt-3 ${PRIMARIO}`}>Crear mi perfil</Link></div>
      ) : (
        <button type="button" onClick={() => setEdicion({ modo: "nuevo" })} className={PRIMARIO}>Nuevo evento</button>
      )}

      <section aria-label="Mis eventos" className="space-y-3">
        {carga.estado === "cargando" && <p aria-busy="true" className="text-sm text-muted-foreground">Cargando tu agenda…</p>}
        {carga.estado === "error" && <div role="alert" className="text-sm">
          <p className="text-destructive">No pudimos cargar tu agenda.</p>
          <button type="button" onClick={recargar} className={`mt-2 ${SECUNDARIO}`}>Reintentar</button>
        </div>}
        {carga.estado === "ok" && carga.datos.length === 0 && !edicion && (
          <p className="text-sm text-muted-foreground">Aún no publicas eventos. Añade tu próximo concierto con fecha, lugar y enlace de entradas.</p>
        )}
        {carga.estado === "ok" && carga.datos.length > 0 && (
          <ul className="space-y-3">
            {carga.datos.map(e => {
              const cancelado = e.estado === "cancelado"
              const pasado = !cancelado && haPasado(e)
              return (
                <li key={e.id} className={CAJA}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link href={`/eventos/${e.id}`} className="font-semibold underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-primary">{e.titulo}</Link>
                      <p className="text-xs text-muted-foreground">
                        {textoFechaHora(e.iniciaAt, e.zona)} · {textoLugar(e)} · {e.autor.nombre}
                      </p>
                      <p className="mt-1 text-xs font-semibold">{cancelado ? "Cancelado" : pasado ? "Ya ocurrió" : "Programado"}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={() => { setAviso(""); setEdicion({ modo: "editar", evento: e }) }} className={SECUNDARIO}>Editar</button>
                      {!pasado && <button type="button" onClick={() => setReprogramando(reprogramando?.id === e.id ? null : e)}
                        aria-expanded={reprogramando?.id === e.id} className={SECUNDARIO}>Reprogramar</button>}
                      {!cancelado && !pasado && <button type="button" onClick={() => void cancelar(e)} className={SECUNDARIO}>Cancelar evento</button>}
                      <button type="button" onClick={() => setBorrando(e)} className={SECUNDARIO}>Borrar</button>
                    </div>
                  </div>
                  {reprogramando?.id === e.id && <Reprogramar evento={e} onGuardar={reprogramar} onCerrar={() => setReprogramando(null)} />}
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {borrando && (
        <ConfirmDialog title="¿Borrar este evento?" confirmLabel="Borrar evento"
          description={`«${borrando.titulo}» desaparecerá de tu agenda y los enlaces que compartiste dejarán de funcionar. Si el concierto solo se suspendió, mejor cancélalo: así quien tenga el enlace verá que fue cancelado.`}
          onConfirm={() => void borrar(borrando)} onCancel={() => setBorrando(null)} />
      )}
    </main>
  )
}

function Reprogramar({ evento: e, onGuardar, onCerrar }: {
  evento: Evento; onGuardar: (e: Evento, fecha: string, hora: string) => Promise<boolean>; onCerrar: () => void
}) {
  const actual = localDesdeInstante(e.iniciaAt, e.zona)
  const [fecha, setFecha] = useState(actual?.fecha ?? "")
  const [hora, setHora] = useState(actual?.hora ?? "20:00")
  const [enviando, setEnviando] = useState(false)
  return (
    <form className="mt-4 flex flex-wrap items-end gap-3 border-t border-border pt-4"
      onSubmit={async evento => { evento.preventDefault(); setEnviando(true); await onGuardar(e, fecha, hora); setEnviando(false) }}>
      <label className="grid gap-1.5 text-xs font-medium"><span>Nueva fecha</span>
        <input type="date" required value={fecha} onChange={x => setFecha(x.target.value)} className={CAMPO} /></label>
      <label className="grid gap-1.5 text-xs font-medium"><span>Nueva hora (hora de {e.zona.split("/").at(-1)?.replace(/_/g, " ")})</span>
        <input type="time" required value={hora} onChange={x => setHora(x.target.value)} className={CAMPO} /></label>
      <button type="submit" disabled={enviando} className={PRIMARIO}>{enviando ? "Guardando…" : "Guardar nueva fecha"}</button>
      <button type="button" onClick={onCerrar} className={SECUNDARIO}>Cerrar</button>
    </form>
  )
}
