"use client"

import { useId, useRef, useState } from "react"
import {
  LIMITES_EVENTO,
  MODALIDADES_EVENTO,
  ZONAS_EVENTO,
  argumentosGuardar,
  borradorDesde,
  borradorVacio,
  hoyEnZona,
  mensajeDeErrorEvento,
  validarEvento,
  type BorradorEvento,
  type ErroresEvento,
  type Evento,
} from "@/lib/eventos"
import type { MiPerfil } from "@/lib/convocatorias-sesion"
import { supabase } from "@/lib/supabase"

const CAMPO = "min-h-11 w-full rounded-xl border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-primary aria-[invalid=true]:border-destructive"
const ETIQUETA = "grid min-w-0 gap-1.5 text-xs font-medium"
const ORDEN: (keyof BorradorEvento)[] = ["titulo", "modalidad", "fecha", "hora", "zona", "lugar", "direccion", "ciudad", "pais", "urlEntradas", "precio", "descripcion"]

export function FormularioEvento({ perfiles, inicial, onGuardado, onCancelar }: {
  perfiles: MiPerfil[]
  inicial: Evento | null
  onGuardado: (id: string) => void
  onCancelar: () => void
}) {
  const [b, setB] = useState<BorradorEvento>(() => inicial ? borradorDesde(inicial) : borradorVacio())
  const [perfil, setPerfil] = useState(perfiles[0]?.id ?? "")
  const [errores, setErrores] = useState<ErroresEvento>({})
  const [falloGeneral, setFalloGeneral] = useState("")
  const [guardando, setGuardando] = useState(false)
  const base = useId()
  const formulario = useRef<HTMLFormElement>(null)
  const id = (campo: string) => `${base}-${campo}`
  const cambiar = <K extends keyof BorradorEvento>(campo: K, valor: BorradorEvento[K]) => setB(previo => ({ ...previo, [campo]: valor }))
  const invalido = (campo: keyof BorradorEvento) => ({
    "aria-invalid": Boolean(errores[campo]) || undefined,
    "aria-describedby": errores[campo] ? id(`${campo}-error`) : undefined,
  })
  const error = (campo: keyof BorradorEvento) => errores[campo]
    ? <p id={id(`${campo}-error`)} className="text-xs font-normal text-destructive">{errores[campo]}</p> : null
  const enLinea = b.modalidad === "en_linea"
  // La zona del evento puede ser una que la lista no ofrece (un evento ya guardado).
  const zonas = ZONAS_EVENTO.some(z => z.id === b.zona) ? ZONAS_EVENTO : [...ZONAS_EVENTO, { id: b.zona, label: b.zona }]

  async function guardar(evento: React.FormEvent) {
    evento.preventDefault()
    const encontrados = validarEvento(b, new Date(), inicial?.iniciaAt)
    setErrores(encontrados)
    setFalloGeneral("")
    const primero = ORDEN.find(campo => encontrados[campo])
    if (primero) {
      formulario.current?.querySelector<HTMLElement>(`[data-campo="${primero}"]`)?.focus()
      return
    }
    if (!inicial && !perfil) { setFalloGeneral("Necesitas un perfil para publicar."); return }
    setGuardando(true)
    const { data, error: fallo } = await supabase.rpc("guardar_evento", argumentosGuardar(b, inicial ? { id: inicial.id } : { profileId: perfil }))
    setGuardando(false)
    if (fallo || typeof data !== "string") { setFalloGeneral(mensajeDeErrorEvento(fallo)); return }
    onGuardado(data)
  }

  return (
    <form ref={formulario} onSubmit={guardar} noValidate aria-labelledby={id("titulo-form")}
      className="vimbral-layer vimbral-surface mt-4 space-y-4 rounded-2xl border border-border bg-card/50 p-4 sm:p-6">
      <h2 id={id("titulo-form")} className="text-lg font-semibold">{inicial ? "Editar evento" : "Nuevo evento"}</h2>

      {!inicial && perfiles.length > 1 && (
        <label className={ETIQUETA}>
          <span>Publicar como</span>
          <select value={perfil} onChange={e => setPerfil(e.target.value)} className={CAMPO}>
            {perfiles.map(p => <option key={p.id} value={p.id}>{p.esGrupo ? `${p.nombre} (grupo)` : p.nombre}</option>)}
          </select>
        </label>
      )}

      <label className={ETIQUETA}>
        <span>Título</span>
        <input data-campo="titulo" value={b.titulo} onChange={e => cambiar("titulo", e.target.value)} maxLength={LIMITES_EVENTO.titulo[1]}
          placeholder="Concierto de aniversario" className={CAMPO} {...invalido("titulo")} />
        {error("titulo")}
      </label>

      <fieldset className="space-y-2">
        <legend className="text-xs font-medium">Modalidad</legend>
        <div className="flex flex-wrap gap-2">
          {MODALIDADES_EVENTO.map((m, indice) => (
            <label key={m.id} className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-border px-4 text-sm has-[:checked]:bg-foreground has-[:checked]:text-background has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary">
              <input type="radio" name={id("modalidad")} value={m.id} checked={b.modalidad === m.id} onChange={() => cambiar("modalidad", m.id)} className="sr-only"
                {...(indice === 0 ? { "data-campo": "modalidad" } : {})} />
              {m.label}
            </label>
          ))}
        </div>
        {error("modalidad")}
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-3">
        <label className={ETIQUETA}>
          <span>Fecha</span>
          <input data-campo="fecha" type="date" value={b.fecha} min={inicial ? undefined : hoyEnZona(b.zona)} onChange={e => cambiar("fecha", e.target.value)} className={CAMPO} {...invalido("fecha")} />
          {error("fecha")}
        </label>
        <label className={ETIQUETA}>
          <span>Hora de inicio</span>
          <input data-campo="hora" type="time" value={b.hora} onChange={e => cambiar("hora", e.target.value)} className={CAMPO} {...invalido("hora")} />
          {error("hora")}
        </label>
        <label className={ETIQUETA}>
          <span>Zona horaria</span>
          <select data-campo="zona" value={b.zona} onChange={e => cambiar("zona", e.target.value)} className={CAMPO} {...invalido("zona")}>
            {zonas.map(z => <option key={z.id} value={z.id}>{z.label}</option>)}
          </select>
          {error("zona")}
        </label>
      </div>
      <p className="-mt-2 text-xs text-muted-foreground">La hora es la del lugar del evento; quien lo vea sabrá en qué zona es.</p>

      <label className={ETIQUETA}>
        <span>{enLinea ? "Plataforma" : "Lugar"}</span>
        <input data-campo="lugar" value={b.lugar} onChange={e => cambiar("lugar", e.target.value)} maxLength={LIMITES_EVENTO.lugar[1]}
          placeholder={enLinea ? "YouTube, Instagram Live…" : "Teatro Municipal"} className={CAMPO} {...invalido("lugar")} />
        {error("lugar")}
      </label>

      {!enLinea && (
        <label className={ETIQUETA}>
          <span>Dirección (opcional)</span>
          <input data-campo="direccion" value={b.direccion} onChange={e => cambiar("direccion", e.target.value)} maxLength={LIMITES_EVENTO.direccion[1]}
            autoComplete="street-address" placeholder="Jr. de la Unión 1000" className={CAMPO} {...invalido("direccion")} />
          {error("direccion")}
        </label>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <label className={ETIQUETA}>
          <span>Ciudad{enLinea ? " (opcional)" : ""}</span>
          <input data-campo="ciudad" value={b.ciudad} onChange={e => cambiar("ciudad", e.target.value)} maxLength={LIMITES_EVENTO.ciudad[1]}
            autoComplete="address-level2" placeholder="Lima" className={CAMPO} {...invalido("ciudad")} />
          {error("ciudad")}
        </label>
        <label className={ETIQUETA}>
          <span>País</span>
          <input data-campo="pais" value={b.pais} onChange={e => cambiar("pais", e.target.value)} maxLength={LIMITES_EVENTO.pais[1]}
            autoComplete="country-name" className={CAMPO} {...invalido("pais")} />
          {error("pais")}
        </label>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className={ETIQUETA}>
          <span>Enlace de entradas (opcional)</span>
          <input data-campo="urlEntradas" type="url" inputMode="url" value={b.urlEntradas} onChange={e => cambiar("urlEntradas", e.target.value)}
            maxLength={LIMITES_EVENTO.url} placeholder="https://" className={CAMPO} {...invalido("urlEntradas")} />
          {error("urlEntradas")}
        </label>
        <label className={ETIQUETA}>
          <span>Precio (opcional)</span>
          <input data-campo="precio" value={b.precio} onChange={e => cambiar("precio", e.target.value)} maxLength={LIMITES_EVENTO.precio[1]}
            placeholder="Entrada libre, S/ 40…" className={CAMPO} {...invalido("precio")} />
          {error("precio")}
        </label>
      </div>

      <label className={ETIQUETA}>
        <span>Descripción (opcional)</span>
        <textarea data-campo="descripcion" value={b.descripcion} onChange={e => cambiar("descripcion", e.target.value)} rows={5}
          maxLength={LIMITES_EVENTO.descripcion[1]} placeholder="Repertorio, invitados, hora de puertas…" className={`${CAMPO} py-2`} {...invalido("descripcion")} />
        <span className="font-normal text-muted-foreground">{b.descripcion.trim().length}/{LIMITES_EVENTO.descripcion[1]}</span>
        {error("descripcion")}
      </label>

      {falloGeneral && <p role="alert" className="text-sm text-destructive">{falloGeneral}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={guardando} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-foreground px-5 text-sm font-semibold text-background disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
          {guardando ? "Guardando…" : inicial ? "Guardar cambios" : "Publicar"}
        </button>
        <button type="button" onClick={onCancelar} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border px-5 text-sm font-semibold hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary">
          Cancelar
        </button>
      </div>
    </form>
  )
}
