import type { SupabaseClient } from "@supabase/supabase-js"
import { CURRENCIES } from "@/lib/catalog"
import { isMusicianRole, isRoleFamily, parseMusicianRoles, type MusicianRole } from "@/lib/musician-roles"
import { SITE_URL } from "@/lib/site"

// Tablón de convocatorias (0079): lo que un perfil busca y quién postula.
// Las reglas viven en dos capas: la base (constraints + RPC + RLS) y aquí
// (validación al guardar y lectura defensiva al renderizar). Si cambia un
// límite, cambia en los dos lugares.

export const TIPOS_CONVOCATORIA = [
  { id: "integrante", label: "Integrante de banda" },
  { id: "sesion", label: "Músico de sesión" },
  { id: "show", label: "Show o evento" },
  { id: "clases", label: "Clases" },
  { id: "produccion", label: "Producción" },
  { id: "colaboracion", label: "Colaboración" },
  { id: "otro", label: "Otro" },
] as const

export const MODALIDADES_CONVOCATORIA = [
  { id: "presencial", label: "Presencial" },
  { id: "remota", label: "Remota" },
  { id: "mixta", label: "Mixta" },
] as const

export const PAGOS_CONVOCATORIA = [
  { id: "monto", label: "Pagada" },
  { id: "a_convenir", label: "Pago a convenir" },
  { id: "sin_pago", label: "Colaboración sin pago" },
] as const

export const UNIDADES_PAGO = [
  { id: "total", label: "en total" },
  { id: "hora", label: "por hora" },
  { id: "fecha", label: "por fecha" },
  { id: "mes", label: "al mes" },
] as const

export const ESTADOS_POSTULACION = [
  { id: "enviada", label: "Enviada" },
  { id: "vista", label: "Vista" },
  { id: "preseleccionada", label: "Preseleccionada" },
  { id: "rechazada", label: "No seleccionada" },
  { id: "aceptada", label: "Aceptada" },
  { id: "retirada", label: "Retirada" },
] as const

export type TipoConvocatoria = (typeof TIPOS_CONVOCATORIA)[number]["id"]
export type ModalidadConvocatoria = (typeof MODALIDADES_CONVOCATORIA)[number]["id"]
export type PagoConvocatoria = (typeof PAGOS_CONVOCATORIA)[number]["id"]
export type UnidadPago = (typeof UNIDADES_PAGO)[number]["id"]
export type EstadoPostulacion = (typeof ESTADOS_POSTULACION)[number]["id"]

export const LIMITES_CONVOCATORIA = {
  titulo: [6, 120],
  descripcion: [30, 4000],
  ciudad: [2, 80],
  mensaje: [20, 2000],
  roles: [1, 5],
  montoMaximo: 1_000_000,
  diasMaximos: 366,
} as const

export const CONVOCATORIAS_POR_PAGINA = 20

const enLista = <T extends string>(lista: readonly { id: T }[], valor: unknown): valor is T =>
  typeof valor === "string" && lista.some(opcion => opcion.id === valor)
export const esTipo = (valor: unknown) => enLista(TIPOS_CONVOCATORIA, valor)
export const esModalidad = (valor: unknown) => enLista(MODALIDADES_CONVOCATORIA, valor)
export const esPago = (valor: unknown) => enLista(PAGOS_CONVOCATORIA, valor)
export const esUnidadPago = (valor: unknown) => enLista(UNIDADES_PAGO, valor)
export const esEstadoPostulacion = (valor: unknown) => enLista(ESTADOS_POSTULACION, valor)

const etiqueta = (lista: readonly { id: string; label: string }[], id: string) =>
  lista.find(opcion => opcion.id === id)?.label ?? id
export const etiquetaTipo = (id: string) => etiqueta(TIPOS_CONVOCATORIA, id)
export const etiquetaModalidad = (id: string) => etiqueta(MODALIDADES_CONVOCATORIA, id)
export const etiquetaEstadoPostulacion = (id: string) => etiqueta(ESTADOS_POSTULACION, id)

// ─── Modelo ───────────────────────────────────────────────────────────────

export type Convocatoria = {
  id: string
  profileId: string
  titulo: string
  descripcion: string
  tipo: TipoConvocatoria
  roles: MusicianRole[]
  ciudad?: string
  modalidad: ModalidadConvocatoria
  pago: PagoConvocatoria
  monto?: number
  moneda?: string
  unidad?: UnidadPago
  fechaLimite?: string
  creadaAt: string
  estado: "abierta" | "cerrada"
  autor: { username: string; nombre: string; esGrupo: boolean }
}

const texto = (valor: unknown) => typeof valor === "string" && valor.trim() ? valor.trim() : undefined
const FECHA = /^\d{4}-\d{2}-\d{2}$/

/**
 * Lectura defensiva de una fila (RPC o tabla con el autor embebido). Devuelve
 * null si falta algo esencial: se omite la tarjeta, no se rompe la página.
 */
export function leerConvocatoria(fila: unknown): Convocatoria | null {
  if (!fila || typeof fila !== "object") return null
  const f = fila as Record<string, unknown>
  const autor = (f.autor && typeof f.autor === "object" ? f.autor : {}) as Record<string, unknown>
  const username = texto(f.autor_username) ?? texto(autor.username)
  // Segunda capa de la suspensión: la RLS ya la oculta al visitante.
  if (autor.is_suspended === true) return null
  const titulo = texto(f.titulo)
  const descripcion = texto(f.descripcion)
  if (typeof f.id !== "string" || typeof f.profile_id !== "string" || !username || !titulo || !descripcion
    || !esTipo(f.tipo) || !esModalidad(f.modalidad) || !esPago(f.pago) || typeof f.creada_at !== "string") return null
  const monto = typeof f.monto === "number" ? f.monto : typeof f.monto === "string" ? Number(f.monto) : NaN
  const pagada = f.pago === "monto" && Number.isFinite(monto) && monto > 0 && typeof f.moneda === "string" && esUnidadPago(f.pago_unidad)
  return {
    id: f.id,
    profileId: f.profile_id,
    titulo: titulo.slice(0, LIMITES_CONVOCATORIA.titulo[1]),
    descripcion: descripcion.slice(0, LIMITES_CONVOCATORIA.descripcion[1]),
    tipo: f.tipo,
    roles: parseMusicianRoles(f.roles),
    ciudad: texto(f.ciudad)?.slice(0, LIMITES_CONVOCATORIA.ciudad[1]),
    modalidad: f.modalidad,
    // Un monto incompleto no se inventa: se muestra como "a convenir".
    pago: f.pago === "monto" && !pagada ? "a_convenir" : f.pago,
    ...(pagada ? { monto, moneda: f.moneda as string, unidad: f.pago_unidad as UnidadPago } : {}),
    fechaLimite: typeof f.fecha_limite === "string" && FECHA.test(f.fecha_limite) ? f.fecha_limite : undefined,
    creadaAt: f.creada_at,
    estado: f.estado === "cerrada" ? "cerrada" : "abierta",
    autor: {
      username,
      nombre: texto(f.autor_nombre) ?? texto(autor.display_name) ?? username,
      esGrupo: (f.autor_tipo ?? autor.profile_type) === "band",
    },
  }
}

export function textoPago(c: Pick<Convocatoria, "pago" | "monto" | "moneda" | "unidad">): string {
  if (c.pago === "monto" && c.monto && c.moneda) {
    const unidad = c.unidad ? ` ${etiqueta(UNIDADES_PAGO, c.unidad)}` : ""
    const cifra = Number.isInteger(c.monto) ? String(c.monto) : c.monto.toFixed(2)
    return `${c.moneda} ${cifra}${unidad}`
  }
  return c.pago === "sin_pago" ? "Colaboración sin pago" : "Pago a convenir"
}

/** "2026-12-31" → "31 de diciembre de 2026", sin depender de la zona del servidor. */
export function textoFecha(fecha: string): string {
  const [anio, mes, dia] = fecha.split("-").map(Number)
  return new Intl.DateTimeFormat("es-PE", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })
    .format(new Date(Date.UTC(anio, mes - 1, dia)))
}

/** Fecha de hoy en Lima, la misma referencia que usa la base. */
export function hoyEnLima(ahora = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima", year: "numeric", month: "2-digit", day: "2-digit" }).format(ahora)
}

// ─── Filtros del listado (viajan en la URL) ───────────────────────────────

export type FiltrosConvocatorias = { q: string; tipo: string; rol: string; ciudad: string; modalidad: string; pago: string }

export function leerFiltros(params: Record<string, string | string[] | undefined>): FiltrosConvocatorias {
  const leer = (nombre: string) => {
    const valor = params[nombre]
    return (Array.isArray(valor) ? valor[0] : valor)?.trim() ?? ""
  }
  const tipo = leer("tipo"), rol = leer("rol"), modalidad = leer("modalidad"), pago = leer("pago")
  return {
    q: leer("q").slice(0, 120),
    ciudad: leer("ciudad").slice(0, 80),
    tipo: esTipo(tipo) ? tipo : "",
    rol: isMusicianRole(rol) || isRoleFamily(rol) ? rol : "",
    modalidad: esModalidad(modalidad) ? modalidad : "",
    pago: esPago(pago) ? pago : "",
  }
}

export const hayFiltros = (filtros: FiltrosConvocatorias) => Object.values(filtros).some(Boolean)

export type CursorConvocatorias = { creadaAt: string; id: string }
export type PaginaConvocatorias = { convocatorias: Convocatoria[]; cursor: CursorConvocatorias | null; mas: boolean }

export async function buscarConvocatorias(
  cliente: SupabaseClient, filtros: FiltrosConvocatorias, cursor?: CursorConvocatorias | null, signal?: AbortSignal,
): Promise<PaginaConvocatorias> {
  const plazo = AbortSignal.timeout(15_000)
  const { data, error } = await cliente.rpc("buscar_convocatorias", {
    p_texto: filtros.q, p_tipo: filtros.tipo, p_rol: filtros.rol, p_ciudad: filtros.ciudad,
    p_modalidad: filtros.modalidad, p_pago: filtros.pago, p_limite: CONVOCATORIAS_POR_PAGINA,
    ...(cursor ? { p_antes_creada: cursor.creadaAt, p_antes_id: cursor.id } : {}),
  }).abortSignal(signal ? AbortSignal.any([signal, plazo]) : plazo)
  if (error) throw error
  if (!Array.isArray(data)) throw new Error("Respuesta inválida de convocatorias")
  const ultima = data.at(-1) as { id?: unknown; creada_at?: unknown } | undefined
  return {
    convocatorias: data.map(leerConvocatoria).filter((c): c is Convocatoria => c !== null),
    cursor: ultima && typeof ultima.id === "string" && typeof ultima.creada_at === "string"
      ? { creadaAt: ultima.creada_at, id: ultima.id } : null,
    mas: data.length === CONVOCATORIAS_POR_PAGINA,
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const esIdConvocatoria = (valor: string) => UUID.test(valor)

const COLUMNAS = "id, profile_id, titulo, descripcion, tipo, roles, ciudad, modalidad, pago, monto, moneda, pago_unidad, fecha_limite, creada_at, estado, autor:profiles!convocatorias_profile_id_fkey(username, display_name, profile_type, is_suspended)"

/** null = no existe o la RLS de quien consulta no la deja ver. */
export async function leerConvocatoriaPorId(cliente: SupabaseClient, id: string): Promise<Convocatoria | null> {
  if (!esIdConvocatoria(id)) return null
  const { data, error } = await cliente.from("convocatorias").select(COLUMNAS).eq("id", id).maybeSingle()
  if (error) throw error
  return leerConvocatoria(data)
}

// ─── Validación al guardar (misma regla que la base) ──────────────────────

export type BorradorConvocatoria = {
  titulo: string; descripcion: string; tipo: string; roles: string[]; ciudad: string
  modalidad: string; pago: string; monto: string; moneda: string; unidad: string; fechaLimite: string
}

export type ErroresConvocatoria = Partial<Record<keyof BorradorConvocatoria, string>>

export function borradorVacio(): BorradorConvocatoria {
  return { titulo: "", descripcion: "", tipo: "integrante", roles: [], ciudad: "", modalidad: "presencial",
    pago: "a_convenir", monto: "", moneda: "PEN", unidad: "fecha", fechaLimite: "" }
}

export function borradorDesde(c: Convocatoria): BorradorConvocatoria {
  return { titulo: c.titulo, descripcion: c.descripcion, tipo: c.tipo, roles: [...c.roles], ciudad: c.ciudad ?? "",
    modalidad: c.modalidad, pago: c.pago, monto: c.monto ? String(c.monto) : "", moneda: c.moneda ?? "PEN",
    unidad: c.unidad ?? "fecha", fechaLimite: c.fechaLimite ?? "" }
}

const largo = (valor: string) => valor.trim().length

export function validarConvocatoria(b: BorradorConvocatoria, hoy = hoyEnLima(), fechaOriginal?: string): ErroresConvocatoria {
  const e: ErroresConvocatoria = {}
  const L = LIMITES_CONVOCATORIA
  if (largo(b.titulo) < L.titulo[0] || largo(b.titulo) > L.titulo[1]) e.titulo = `Escribe un título de ${L.titulo[0]} a ${L.titulo[1]} caracteres.`
  if (largo(b.descripcion) < L.descripcion[0] || largo(b.descripcion) > L.descripcion[1]) {
    e.descripcion = `Describe la convocatoria en ${L.descripcion[0]} a ${L.descripcion[1]} caracteres.`
  }
  if (!esTipo(b.tipo)) e.tipo = "Elige qué tipo de convocatoria es."
  const roles = new Set(b.roles)
  if (roles.size < L.roles[0] || roles.size > L.roles[1] || [...roles].some(rol => !isMusicianRole(rol))) {
    e.roles = `Elige de ${L.roles[0]} a ${L.roles[1]} roles.`
  }
  if (!esModalidad(b.modalidad)) e.modalidad = "Elige la modalidad."
  const ciudad = largo(b.ciudad)
  if (ciudad > 0 && (ciudad < L.ciudad[0] || ciudad > L.ciudad[1])) e.ciudad = `La ciudad debe tener de ${L.ciudad[0]} a ${L.ciudad[1]} caracteres.`
  else if (b.modalidad !== "remota" && ciudad === 0) e.ciudad = "Indica la ciudad: es presencial o mixta."
  if (!esPago(b.pago)) e.pago = "Elige cómo se paga."
  if (b.pago === "monto") {
    const monto = Number(b.monto.replace(",", "."))
    if (!b.monto.trim() || !Number.isFinite(monto) || monto <= 0 || monto > L.montoMaximo) e.monto = "Escribe un monto mayor que cero."
    if (!(CURRENCIES as readonly string[]).includes(b.moneda)) e.moneda = "Elige la moneda."
    if (!esUnidadPago(b.unidad)) e.unidad = "Elige si es por hora, por fecha, al mes o en total."
  }
  if (b.fechaLimite && b.fechaLimite !== fechaOriginal) {
    const limite = new Date(Date.parse(`${hoy}T00:00:00Z`) + L.diasMaximos * 86_400_000).toISOString().slice(0, 10)
    if (!FECHA.test(b.fechaLimite) || b.fechaLimite < hoy || b.fechaLimite > limite) e.fechaLimite = "La fecha límite debe ser de hoy en adelante y dentro de un año."
  }
  return e
}

/** Argumentos de `guardar_convocatoria` a partir de un borrador ya validado. */
export function argumentosGuardar(b: BorradorConvocatoria, ids: { id?: string; profileId?: string }) {
  const pagada = b.pago === "monto"
  return {
    p_id: ids.id ?? null,
    p_profile_id: ids.profileId ?? null,
    p_titulo: b.titulo.trim(),
    p_descripcion: b.descripcion.trim(),
    p_tipo: b.tipo,
    p_roles: [...new Set(b.roles)],
    p_ciudad: b.ciudad.trim(),
    p_modalidad: b.modalidad,
    p_pago: b.pago,
    p_monto: pagada ? Number(b.monto.replace(",", ".")) : null,
    p_moneda: pagada ? b.moneda : null,
    p_pago_unidad: pagada ? b.unidad : null,
    p_fecha_limite: b.fechaLimite || null,
  }
}

export function validarMensaje(mensaje: string): string | null {
  const [min, max] = LIMITES_CONVOCATORIA.mensaje
  return largo(mensaje) < min || largo(mensaje) > max ? `Tu mensaje debe tener de ${min} a ${max} caracteres.` : null
}

/** Nunca muestra el texto de Postgres: traduce por código y marca estable. */
export function mensajeDeErrorConvocatoria(error: unknown, accion: "guardar" | "postular" | "estado"): string {
  const e = (error ?? {}) as { code?: string; message?: string }
  const m = typeof e.message === "string" ? e.message : ""
  if (m.includes("limite_de_escritura")) return "Hiciste muchos cambios seguidos o tienes demasiadas convocatorias abiertas. Espera un rato."
  if (m.includes("cuenta_en_eliminacion")) return "Tu cuenta se está cerrando: ya no puede hacer cambios."
  if (m.includes("fecha_limite_invalida")) return "La fecha límite ya pasó. Cambia la fecha para volver a abrirla."
  if (m.includes("ya_postulaste") || e.code === "23505") return "Ya postulaste a esta convocatoria con ese perfil."
  if (m.includes("postulacion_no_editable")) return "Esta postulación ya no se puede cambiar."
  if (m.includes("convocatoria_retirada")) return "Moderación cerró esta convocatoria. Puedes pedir una revisión en «Decisiones y revisiones»."
  if (m.includes("convocatoria_no_disponible")) return "Esta convocatoria ya no recibe postulaciones."
  if (e.code === "23514" || e.code === "22023") return "Revisa los campos marcados e inténtalo otra vez."
  if (e.code === "42501") return accion === "postular" ? "No puedes postular con ese perfil." : "No tienes permiso para hacer esto."
  return "No se pudo completar. Vuelve a intentarlo en unos minutos."
}

// ─── Datos estructurados ──────────────────────────────────────────────────

const TIPO_EMPLEO: Record<TipoConvocatoria, string> = {
  integrante: "OTHER", sesion: "CONTRACTOR", show: "CONTRACTOR", clases: "PART_TIME",
  produccion: "CONTRACTOR", colaboracion: "OTHER", otro: "OTHER",
}
const UNIDAD_SCHEMA: Partial<Record<UnidadPago, string>> = { hora: "HOUR", fecha: "DAY", mes: "MONTH" }

/**
 * JobPosting sólo cuando hay un pago concreto: una colaboración sin pago o "a
 * convenir" no es un empleo para Google y anunciarla así sería engañoso.
 */
export function jobPostingJsonLd(c: Convocatoria) {
  if (c.pago !== "monto" || !c.monto || !c.moneda) return null
  const url = new URL(`/convocatorias/${c.id}`, SITE_URL).href
  const remota = c.modalidad === "remota"
  return {
    "@context": "https://schema.org",
    "@type": "JobPosting",
    title: c.titulo,
    description: c.descripcion,
    datePosted: c.creadaAt.slice(0, 10),
    ...(c.fechaLimite ? { validThrough: `${c.fechaLimite}T23:59:59-05:00` } : {}),
    employmentType: TIPO_EMPLEO[c.tipo],
    url,
    hiringOrganization: {
      "@type": c.autor.esGrupo ? "MusicGroup" : "Person",
      name: c.autor.nombre,
      url: new URL(`/${c.autor.username}`, SITE_URL).href,
    },
    ...(remota ? { jobLocationType: "TELECOMMUTE" } : {}),
    ...(c.ciudad ? {
      [remota ? "applicantLocationRequirements" : "jobLocation"]: remota
        ? { "@type": "AdministrativeArea", name: c.ciudad }
        : { "@type": "Place", address: { "@type": "PostalAddress", addressLocality: c.ciudad } },
    } : {}),
    baseSalary: {
      "@type": "MonetaryAmount",
      currency: c.moneda,
      value: { "@type": "QuantitativeValue", value: c.monto, ...(c.unidad && UNIDAD_SCHEMA[c.unidad] ? { unitText: UNIDAD_SCHEMA[c.unidad] } : {}) },
    },
    directApply: true,
  }
}
