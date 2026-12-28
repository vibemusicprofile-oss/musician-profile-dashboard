"use client"

import { useId, useRef, useState } from "react"
import { CURRENCIES } from "@/lib/catalog"
import {
  LIMITES_CONVOCATORIA,
  MODALIDADES_CONVOCATORIA,
  PAGOS_CONVOCATORIA,
  TIPOS_CONVOCATORIA,
  UNIDADES_PAGO,
  argumentosGuardar,
  borradorDesde,
  borradorVacio,
  hoyEnLima,
  mensajeDeErrorConvocatoria,
  validarConvocatoria,
  type BorradorConvocatoria,
  type Convocatoria,
  type ErroresConvocatoria,
} from "@/lib/convocatorias"
import type { MiPerfil } from "@/lib/convocatorias-sesion"
import { ROLE_FAMILIES, rolesOfFamily } from "@/lib/musician-roles"
import { supabase } from "@/lib/supabase"

const CAMPO = "min-h-11 w-full rounded-xl border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-primary aria-[invalid=true]:border-destructive"
const ETIQUETA = "grid min-w-0 gap-1.5 text-xs font-medium"
const ORDEN: (keyof BorradorConvocatoria)[] = ["titulo", "tipo", "roles", "descripcion", "modalidad", "ciudad", "pago", "monto", "moneda", "unidad", "fechaLimite"]

export function FormularioConvocatoria({ perfiles, inicial, onGuardada, onCancelar }: {
  perfiles: MiPerfil[]
  inicial: Convocatoria | null
  onGuardada: (id: string) => void
  onCancelar: () => void
}) {
  const [b, setB] = useState<BorradorConvocatoria>(() => inicial ? borradorDesde(inicial) : borradorVacio())
  const [perfil, setPerfil] = useState(perfiles[0]?.id ?? "")
  const [errores, setErrores] = useState<ErroresConvocatoria>({})
  const [falloGeneral, setFalloGeneral] = useState("")
  const [guardando, setGuardando] = useState(false)
  const base = useId()
  const formulario = useRef<HTMLFormElement>(null)
  const hoy = hoyEnLima()
  const id = (campo: string) => `${base}-${campo}`
  const cambiar = <K extends keyof BorradorConvocatoria>(campo: K, valor: BorradorConvocatoria[K]) => setB(previo => ({ ...previo, [campo]: valor }))
  const invalido = (campo: keyof BorradorConvocatoria) => ({
    "aria-invalid": Boolean(errores[campo]) || undefined,
    "aria-describedby": errores[campo] ? id(`${campo}-error`) : undefined,
  })
  const error = (campo: keyof BorradorConvocatoria) => errores[campo]
    ? <p id={id(`${campo}-error`)} className="text-xs font-normal text-destructive">{errores[campo]}</p> : null

  function alternarRol(rol: string) {
    setB(previo => ({ ...previo, roles: previo.roles.includes(rol) ? previo.roles.filter(r => r !== rol)
      : previo.roles.length >= LIMITES_CONVOCATORIA.roles[1] ? previo.roles : [...previo.roles, rol] }))
  }

  async function guardar(evento: React.FormEvent) {
    evento.preventDefault()
    const encontrados = validarConvocatoria(b, hoy, inicial?.fechaLimite)
    setErrores(encontrados)
    setFalloGeneral("")
    const primero = ORDEN.find(campo => encontrados[campo])
    if (primero) {
      formulario.current?.querySelector<HTMLElement>(`[data-campo="${primero}"]`)?.focus()
      return
    }
    if (!inicial && !perfil) { setFalloGeneral("Necesitas un perfil para publicar."); return }
    setGuardando(true)
    const { data, error: fallo } = await supabase.rpc("guardar_convocatoria", argumentosGuardar(b, inicial ? { id: inicial.id } : { profileId: perfil }))
    setGuardando(false)
    if (fallo || typeof data !== "string") { setFalloGeneral(mensajeDeErrorConvocatoria(fallo, "guardar")); return }
    onGuardada(data)
  }

  return (
    <form ref={formulario} onSubmit={guardar} noValidate aria-labelledby={id("titulo-form")}
      className="vimbral-layer vimbral-surface mt-4 space-y-4 rounded-2xl border border-border bg-card/50 p-4 sm:p-6">
      <h2 id={id("titulo-form")} className="text-lg font-semibold">{inicial ? "Editar convocatoria" : "Nueva convocatoria"}</h2>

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
        <input data-campo="titulo" value={b.titulo} onChange={e => cambiar("titulo", e.target.value)} maxLength={LIMITES_CONVOCATORIA.titulo[1]}
          placeholder="Busco bajista para banda de cumbia" className={CAMPO} {...invalido("titulo")} />
        {error("titulo")}
      </label>

      <label className={ETIQUETA}>
        <span>Tipo</span>
        <select data-campo="tipo" value={b.tipo} onChange={e => cambiar("tipo", e.target.value)} className={CAMPO} {...invalido("tipo")}>
          {TIPOS_CONVOCATORIA.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
        </select>
        {error("tipo")}
      </label>

      <fieldset className="space-y-2" aria-describedby={id("roles-ayuda")}>
        <legend className="text-xs font-medium">Roles que buscas</legend>
        <p id={id("roles-ayuda")} className="text-xs text-muted-foreground">Elige hasta {LIMITES_CONVOCATORIA.roles[1]}. Llevas {b.roles.length}.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {ROLE_FAMILIES.map((familia, indice) => (
            <div key={familia.id} className="rounded-xl border border-border p-3">
              <p className="text-xs font-semibold">{familia.label}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {rolesOfFamily(familia.id).map((rol, posicion) => {
                  const marcado = b.roles.includes(rol.id)
                  return (
                    <label key={rol.id} className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-border px-3 text-xs has-[:checked]:bg-foreground has-[:checked]:text-background has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary">
                      <input type="checkbox" className="sr-only" checked={marcado} onChange={() => alternarRol(rol.id)}
                        disabled={!marcado && b.roles.length >= LIMITES_CONVOCATORIA.roles[1]}
                        {...(indice === 0 && posicion === 0 ? { "data-campo": "roles", ...invalido("roles") } : {})} />
                      {rol.label}
                    </label>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
        {error("roles")}
      </fieldset>

      <label className={ETIQUETA}>
        <span>Descripción</span>
        <textarea data-campo="descripcion" value={b.descripcion} onChange={e => cambiar("descripcion", e.target.value)} rows={7}
          maxLength={LIMITES_CONVOCATORIA.descripcion[1]} placeholder="Qué proyecto es, qué esperas, ensayos, repertorio, fechas…"
          className={`${CAMPO} py-2`} {...invalido("descripcion")} />
        <span className="font-normal text-muted-foreground">{b.descripcion.trim().length}/{LIMITES_CONVOCATORIA.descripcion[1]} · mínimo {LIMITES_CONVOCATORIA.descripcion[0]}</span>
        {error("descripcion")}
      </label>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className={ETIQUETA}>
          <span>Modalidad</span>
          <select data-campo="modalidad" value={b.modalidad} onChange={e => cambiar("modalidad", e.target.value)} className={CAMPO} {...invalido("modalidad")}>
            {MODALIDADES_CONVOCATORIA.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
          </select>
          {error("modalidad")}
        </label>
        <label className={ETIQUETA}>
          <span>Ciudad o región{b.modalidad === "remota" ? " (opcional)" : ""}</span>
          <input data-campo="ciudad" value={b.ciudad} onChange={e => cambiar("ciudad", e.target.value)} maxLength={LIMITES_CONVOCATORIA.ciudad[1]}
            autoComplete="address-level1" placeholder="Lima" className={CAMPO} {...invalido("ciudad")} />
          {error("ciudad")}
        </label>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-xs font-medium">Pago</legend>
        <div className="flex flex-wrap gap-2">
          {PAGOS_CONVOCATORIA.map((p, indice) => (
            <label key={p.id} className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-border px-4 text-sm has-[:checked]:bg-foreground has-[:checked]:text-background has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary">
              <input type="radio" name={id("pago")} value={p.id} checked={b.pago === p.id} onChange={() => cambiar("pago", p.id)} className="sr-only"
                {...(indice === 0 ? { "data-campo": "pago" } : {})} />
              {p.label}
            </label>
          ))}
        </div>
        {error("pago")}
        {b.pago === "monto" && (
          <div className="grid gap-3 min-[360px]:grid-cols-3">
            <label className={ETIQUETA}>
              <span>Monto</span>
              <input data-campo="monto" inputMode="decimal" value={b.monto} onChange={e => cambiar("monto", e.target.value)} placeholder="150" className={CAMPO} {...invalido("monto")} />
              {error("monto")}
            </label>
            <label className={ETIQUETA}>
              <span>Moneda</span>
              <select data-campo="moneda" value={b.moneda} onChange={e => cambiar("moneda", e.target.value)} className={CAMPO} {...invalido("moneda")}>
                {CURRENCIES.map(m => <option key={m} value={m}>{m}</option>)}
              </select>
              {error("moneda")}
            </label>
            <label className={ETIQUETA}>
              <span>Se paga</span>
              <select data-campo="unidad" value={b.unidad} onChange={e => cambiar("unidad", e.target.value)} className={CAMPO} {...invalido("unidad")}>
                {UNIDADES_PAGO.map(u => <option key={u.id} value={u.id}>{u.label}</option>)}
              </select>
              {error("unidad")}
            </label>
          </div>
        )}
        {b.pago === "sin_pago" && <p className="text-xs text-muted-foreground">Quien postule sabrá desde el inicio que es una colaboración sin pago.</p>}
      </fieldset>

      <label className={`${ETIQUETA} sm:max-w-xs`}>
        <span>Fecha límite (opcional)</span>
        <input data-campo="fechaLimite" type="date" value={b.fechaLimite} min={hoy} onChange={e => cambiar("fechaLimite", e.target.value)} className={CAMPO} {...invalido("fechaLimite")} />
        {error("fechaLimite")}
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
