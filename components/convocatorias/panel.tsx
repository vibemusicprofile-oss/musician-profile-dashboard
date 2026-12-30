"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "@/components/link"
import { FormularioConvocatoria } from "@/components/convocatorias/formulario"
import {
  esEstadoPostulacion,
  etiquetaEstadoPostulacion,
  etiquetaTipo,
  leerConvocatoriaPorId,
  mensajeDeErrorConvocatoria,
  textoFecha,
  type Convocatoria,
} from "@/lib/convocatorias"
import { useMisPerfiles } from "@/lib/convocatorias-sesion"
import { roleLabel, parseMusicianRoles } from "@/lib/musician-roles"
import { supabase } from "@/lib/supabase"

const CAJA = "vimbral-layer vimbral-surface rounded-2xl border border-border bg-card/50 p-4"
const PRIMARIO = "inline-flex min-h-11 items-center justify-center rounded-xl bg-foreground px-5 text-sm font-semibold text-background disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
const SECUNDARIO = "inline-flex min-h-11 items-center justify-center rounded-xl border border-border px-4 text-sm font-semibold hover:bg-accent disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-primary"

type MiConvocatoria = { id: string; titulo: string; tipo: string; estado: string; fecha_limite: string | null; autor_nombre: string; postulaciones: number; nuevas: number }
type Recibida = { id: string; profile_id: string; mensaje: string; estado: string; creada_at: string; username: string | null; nombre: string; perfil_tipo: string; roles: unknown }
type MiPostulacion = { id: string; convocatoria_id: string; estado: string; convocatoria_titulo: string; convocatoria_estado: string; autor_nombre: string; postulante_nombre: string; creada_at: string }

type Carga<T> = { estado: "cargando" } | { estado: "error" } | { estado: "ok"; datos: T }

function useRpc<T>(nombre: string, activo: boolean): [Carga<T[]>, () => void] {
  const [carga, setCarga] = useState<Carga<T[]>>({ estado: "cargando" })
  const [vuelta, setVuelta] = useState(0)
  useEffect(() => {
    if (!activo) return
    let vivo = true
    supabase.rpc(nombre).then(({ data, error }) => {
      if (!vivo) return
      setCarga(error || !Array.isArray(data) ? { estado: "error" } : { estado: "ok", datos: data as T[] })
    })
    return () => { vivo = false }
  }, [nombre, activo, vuelta])
  return [carga, useCallback(() => setVuelta(v => v + 1), [])]
}

export function PanelConvocatorias({ abrirNueva }: { abrirNueva: boolean }) {
  const sesion = useMisPerfiles()
  const lista = sesion.estado === "lista"
  const [pestana, setPestana] = useState<"publicadas" | "postulaciones">("publicadas")
  const [edicion, setEdicion] = useState<{ modo: "nueva" } | { modo: "editar"; convocatoria: Convocatoria } | null>(abrirNueva ? { modo: "nueva" } : null)
  const [aviso, setAviso] = useState("")
  const [mias, recargarMias] = useRpc<MiConvocatoria>("mis_convocatorias", lista)
  const [postulaciones, recargarPostulaciones] = useRpc<MiPostulacion>("mis_postulaciones", lista)

  if (sesion.estado === "cargando") return <p aria-busy="true" className="p-6 text-sm text-muted-foreground">Cargando…</p>
  if (sesion.estado === "sin-sesion") {
    return <div className={`${CAJA} m-6 max-w-md`}>
      <p className="text-sm">Inicia sesión para publicar convocatorias y ver tus postulaciones.</p>
      <Link href="/login?redirect=/perfil/convocatorias" className={`mt-3 ${PRIMARIO}`}>Iniciar sesión</Link>
    </div>
  }
  if (sesion.estado === "error") {
    return <div role="alert" className={`${CAJA} m-6 max-w-md text-sm`}>
      <p>No pudimos comprobar tu sesión.</p>
      <button type="button" onClick={sesion.recargar} className={`mt-3 ${SECUNDARIO}`}>Reintentar</button>
    </div>
  }

  async function editar(id: string) {
    setAviso("")
    try {
      const c = await leerConvocatoriaPorId(supabase, id)
      if (c) setEdicion({ modo: "editar", convocatoria: c })
      else setAviso("No pudimos abrir esa convocatoria.")
    } catch {
      setAviso("No pudimos abrir esa convocatoria. Vuelve a intentarlo.")
    }
  }

  async function cambiarEstado(id: string, estado: "abierta" | "cerrada") {
    setAviso("")
    const { error } = await supabase.rpc("cambiar_estado_convocatoria", { p_id: id, p_estado: estado })
    setAviso(error ? mensajeDeErrorConvocatoria(error, "estado") : estado === "cerrada" ? "Convocatoria cerrada." : "Convocatoria reabierta.")
    recargarMias()
  }

  async function retirar(id: string) {
    if (!window.confirm("¿Retirar tu postulación? Podrás volver a postular mientras siga abierta.")) return
    const { error } = await supabase.rpc("retirar_postulacion", { p_id: id })
    setAviso(error ? mensajeDeErrorConvocatoria(error, "estado") : "Retiraste tu postulación.")
    recargarPostulaciones()
  }

  const pestanaBoton = (id: typeof pestana, texto: string) => (
    <button type="button" aria-pressed={pestana === id} onClick={() => setPestana(id)}
      className={`min-h-11 rounded-xl px-4 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-primary ${pestana === id ? "bg-foreground text-background" : "border border-border hover:bg-accent"}`}>
      {texto}
    </button>
  )

  return (
    <main className="mx-auto w-full max-w-4xl space-y-5 p-4 text-foreground sm:p-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">Convocatorias</h1>
          <p className="mt-1 text-sm text-muted-foreground">Publica lo que buscas y revisa a quién le interesa.</p>
        </div>
        <Link href="/convocatorias" className={SECUNDARIO}>Ver el tablón</Link>
      </div>
      <div role="group" aria-label="Sección" className="flex flex-wrap gap-2">
        {pestanaBoton("publicadas", "Publicadas")}
        {pestanaBoton("postulaciones", "Mis postulaciones")}
      </div>
      <p role="status" className="text-sm empty:hidden">{aviso}</p>

      {pestana === "publicadas" && <section aria-label="Convocatorias publicadas" className="space-y-4">
        {edicion ? (
          <FormularioConvocatoria key={edicion.modo === "editar" ? edicion.convocatoria.id : "nueva"} perfiles={sesion.perfiles}
            inicial={edicion.modo === "editar" ? edicion.convocatoria : null}
            onCancelar={() => setEdicion(null)}
            onGuardada={() => { setAviso(edicion.modo === "editar" ? "Cambios guardados." : "Convocatoria publicada."); setEdicion(null); recargarMias() }} />
        ) : sesion.perfiles.length === 0 ? (
          <div className={CAJA}><p className="text-sm">Necesitas un perfil para publicar convocatorias.</p>
            <Link href="/dashboard" className={`mt-3 ${PRIMARIO}`}>Crear mi perfil</Link></div>
        ) : (
          <button type="button" onClick={() => setEdicion({ modo: "nueva" })} className={PRIMARIO}>Nueva convocatoria</button>
        )}

        {mias.estado === "cargando" && <p aria-busy="true" className="text-sm text-muted-foreground">Cargando tus convocatorias…</p>}
        {mias.estado === "error" && <div role="alert" className="text-sm">
          <p className="text-destructive">No pudimos cargar tus convocatorias.</p>
          <button type="button" onClick={recargarMias} className={`mt-2 ${SECUNDARIO}`}>Reintentar</button>
        </div>}
        {mias.estado === "ok" && mias.datos.length === 0 && !edicion && (
          <p className="text-sm text-muted-foreground">Aún no publicas convocatorias. Cuenta qué buscas: un bajista, una sesión, un show.</p>
        )}
        {mias.estado === "ok" && mias.datos.length > 0 && (
          <ul className="space-y-3">
            {mias.datos.map(c => <ConvocatoriaPropia key={c.id} c={c} onEditar={() => void editar(c.id)}
              onEstado={estado => void cambiarEstado(c.id, estado)} onCambio={recargarMias} />)}
          </ul>
        )}
      </section>}

      {pestana === "postulaciones" && <section aria-label="Mis postulaciones" className="space-y-3">
        {postulaciones.estado === "cargando" && <p aria-busy="true" className="text-sm text-muted-foreground">Cargando tus postulaciones…</p>}
        {postulaciones.estado === "error" && <div role="alert" className="text-sm">
          <p className="text-destructive">No pudimos cargar tus postulaciones.</p>
          <button type="button" onClick={recargarPostulaciones} className={`mt-2 ${SECUNDARIO}`}>Reintentar</button>
        </div>}
        {postulaciones.estado === "ok" && postulaciones.datos.length === 0 && (
          <p className="text-sm text-muted-foreground">Aún no postulas. <Link href="/convocatorias" className="font-semibold underline underline-offset-4">Mira las convocatorias abiertas</Link>.</p>
        )}
        {postulaciones.estado === "ok" && postulaciones.datos.length > 0 && <ul className="space-y-3">
          {postulaciones.datos.map(p => (
            <li key={p.id} className={`${CAJA} flex flex-wrap items-center justify-between gap-3`}>
              <div className="min-w-0">
                <Link href={`/convocatorias/${p.convocatoria_id}`} className="font-semibold underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-primary">{p.convocatoria_titulo}</Link>
                <p className="text-xs text-muted-foreground">{p.autor_nombre} · como {p.postulante_nombre}{p.convocatoria_estado === "cerrada" ? " · convocatoria cerrada" : ""}</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-secondary px-3 py-1 text-xs font-semibold">{etiquetaEstadoPostulacion(p.estado)}</span>
                {p.estado !== "retirada" && p.estado !== "rechazada" && (
                  <button type="button" onClick={() => void retirar(p.id)} className={SECUNDARIO}>Retirar</button>
                )}
              </div>
            </li>
          ))}
        </ul>}
      </section>}
    </main>
  )
}

function ConvocatoriaPropia({ c, onEditar, onEstado, onCambio }: {
  c: MiConvocatoria; onEditar: () => void; onEstado: (estado: "abierta" | "cerrada") => void; onCambio: () => void
}) {
  const [abierta, setAbierta] = useState(false)
  const [recibidas, setRecibidas] = useState<Carga<Recibida[]> | null>(null)
  const [error, setError] = useState("")
  const panel = `postulaciones-${c.id}`

  async function cargar() {
    setRecibidas({ estado: "cargando" })
    const { data, error: fallo } = await supabase.rpc("postulaciones_recibidas", { p_convocatoria_id: c.id })
    if (fallo || !Array.isArray(data)) { setRecibidas({ estado: "error" }); return }
    const filas = data as Recibida[]
    setRecibidas({ estado: "ok", datos: filas })
    // Abrir la lista marca como vistas las nuevas.
    const nuevas = filas.filter(f => f.estado === "enviada")
    if (nuevas.length) {
      await Promise.all(nuevas.map(f => supabase.rpc("revisar_postulacion", { p_id: f.id, p_estado: "vista" })))
      onCambio()
    }
  }

  async function revisar(id: string, estado: string) {
    if (!esEstadoPostulacion(estado)) return
    setError("")
    const { data, error: fallo } = await supabase.rpc("revisar_postulacion", { p_id: id, p_estado: estado })
    if (fallo) { setError(mensajeDeErrorConvocatoria(fallo, "estado")); return }
    setRecibidas(previo => previo?.estado === "ok"
      ? { estado: "ok", datos: previo.datos.map(f => f.id === id ? { ...f, estado: String(data) } : f) } : previo)
  }

  return (
    <li className={CAJA}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link href={`/convocatorias/${c.id}`} className="font-semibold underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-primary">{c.titulo}</Link>
          <p className="text-xs text-muted-foreground">
            {etiquetaTipo(c.tipo)} · {c.autor_nombre} · {c.estado === "cerrada" ? "Cerrada" : "Abierta"}
            {c.fecha_limite ? ` · hasta el ${textoFecha(c.fecha_limite)}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" aria-expanded={abierta} aria-controls={panel} className={SECUNDARIO}
            onClick={() => { const siguiente = !abierta; setAbierta(siguiente); if (siguiente) void cargar() }}>
            Postulaciones ({c.postulaciones}){c.nuevas > 0 ? ` · ${c.nuevas} nuevas` : ""}
          </button>
          <button type="button" onClick={onEditar} className={SECUNDARIO}>Editar</button>
          <button type="button" onClick={() => onEstado(c.estado === "cerrada" ? "abierta" : "cerrada")} className={SECUNDARIO}>
            {c.estado === "cerrada" ? "Reabrir" : "Cerrar"}
          </button>
        </div>
      </div>
      {abierta && <div id={panel} className="mt-4 border-t border-border pt-4">
        {error && <p role="alert" className="mb-2 text-sm text-destructive">{error}</p>}
        {recibidas?.estado === "cargando" && <p aria-busy="true" className="text-sm text-muted-foreground">Cargando postulaciones…</p>}
        {recibidas?.estado === "error" && <div role="alert" className="text-sm"><p className="text-destructive">No pudimos cargar las postulaciones.</p>
          <button type="button" onClick={() => void cargar()} className={`mt-2 ${SECUNDARIO}`}>Reintentar</button></div>}
        {recibidas?.estado === "ok" && recibidas.datos.length === 0 && <p className="text-sm text-muted-foreground">Todavía nadie postuló.</p>}
        {recibidas?.estado === "ok" && recibidas.datos.length > 0 && <ul className="space-y-4">
          {recibidas.datos.map(f => {
            const roles = parseMusicianRoles(f.roles).map(roleLabel).slice(0, 3)
            return (
              <li key={f.id} className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm">
                    {f.username ? <Link href={`/${f.username}`} className="font-semibold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-primary">{f.nombre}</Link>
                      : <span className="font-semibold">{f.nombre}</span>}
                    {f.perfil_tipo === "band" ? " · grupo" : ""}{roles.length ? ` · ${roles.join(" · ")}` : ""}
                  </p>
                  {f.estado === "retirada"
                    ? <span className="rounded-full border border-border px-3 py-1 text-xs">Retirada</span>
                    : <label className="flex items-center gap-2 text-xs font-medium">
                        <span>Estado</span>
                        <select value={f.estado === "enviada" ? "vista" : f.estado} onChange={e => void revisar(f.id, e.target.value)}
                          className="min-h-11 rounded-xl border border-input bg-background px-3 text-sm focus-visible:outline-2 focus-visible:outline-primary">
                          {(["vista", "preseleccionada", "rechazada", "aceptada"] as const).map(e => <option key={e} value={e}>{etiquetaEstadoPostulacion(e)}</option>)}
                        </select>
                      </label>}
                </div>
                <p className="whitespace-pre-line text-sm leading-relaxed">{f.mensaje}</p>
              </li>
            )
          })}
        </ul>}
      </div>}
    </li>
  )
}
