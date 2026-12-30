import type { SupabaseClient } from "@supabase/supabase-js"
import { safeUrlOrNull } from "@/lib/safe-url"
import { SITE_NAME, SITE_URL } from "@/lib/site"

// Agenda de conciertos (0087). Las reglas viven en dos capas: la base
// (constraints + RPC + RLS) y aquí (validación al guardar y lectura defensiva
// al renderizar). Si cambia un límite, cambia en los dos lugares.

export const MODALIDADES_EVENTO = [
  { id: "presencial", label: "Presencial" },
  { id: "en_linea", label: "En línea" },
] as const

export type ModalidadEvento = (typeof MODALIDADES_EVENTO)[number]["id"]
export type EstadoEvento = "programado" | "cancelado"

export const LIMITES_EVENTO = {
  titulo: [4, 120],
  descripcion: [10, 2000],
  lugar: [2, 120],
  direccion: [3, 200],
  ciudad: [2, 80],
  pais: [2, 80],
  precio: [1, 60],
  url: 500,
  anosMaximos: 3,
} as const

export const EVENTOS_POR_PAGINA = 20
export const EVENTOS_EN_PERFIL = 5
export const ZONA_PREDETERMINADA = "America/Lima"

/** Zonas que ofrece el formulario. La base acepta cualquier nombre IANA. */
export const ZONAS_EVENTO = [
  { id: "America/Lima", label: "Perú (Lima)" },
  { id: "America/Bogota", label: "Colombia (Bogotá)" },
  { id: "America/Guayaquil", label: "Ecuador (Guayaquil)" },
  { id: "America/La_Paz", label: "Bolivia (La Paz)" },
  { id: "America/Santiago", label: "Chile (Santiago)" },
  { id: "America/Argentina/Buenos_Aires", label: "Argentina (Buenos Aires)" },
  { id: "America/Montevideo", label: "Uruguay (Montevideo)" },
  { id: "America/Caracas", label: "Venezuela (Caracas)" },
  { id: "America/Mexico_City", label: "México (Ciudad de México)" },
  { id: "America/New_York", label: "Este de EE. UU. (Nueva York)" },
  { id: "America/Los_Angeles", label: "Pacífico de EE. UU. (Los Ángeles)" },
  { id: "Europe/Madrid", label: "España (Madrid)" },
] as const

const enLista = <T extends string>(lista: readonly { id: T }[], valor: unknown): valor is T =>
  typeof valor === "string" && lista.some(opcion => opcion.id === valor)
export const esModalidadEvento = (valor: unknown): valor is ModalidadEvento => enLista(MODALIDADES_EVENTO, valor)
export const etiquetaModalidadEvento = (id: string) => MODALIDADES_EVENTO.find(m => m.id === id)?.label ?? id

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const esIdEvento = (valor: string) => UUID.test(valor)

// ─── Fechas en la zona del evento ─────────────────────────────────────────

/** ¿Conoce este entorno la zona? Un nombre inválido hace lanzar a Intl. */
export function zonaValida(zona: unknown): zona is string {
  if (typeof zona !== "string" || !zona) return false
  try {
    new Intl.DateTimeFormat("es-PE", { timeZone: zona })
    return true
  } catch {
    return false
  }
}

const zonaSegura = (zona: unknown) => (zonaValida(zona) ? zona : ZONA_PREDETERMINADA)

type Partes = { anio: number; mes: number; dia: number; hora: number; minuto: number; segundo: number }

function partesEnZona(instante: number, zona: string): Partes {
  const formato = new Intl.DateTimeFormat("en-US", {
    timeZone: zona, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric",
    hour: "numeric", minute: "numeric", second: "numeric",
  })
  const valores: Record<string, number> = {}
  for (const parte of formato.formatToParts(new Date(instante))) {
    if (parte.type !== "literal") valores[parte.type] = Number(parte.value)
  }
  return { anio: valores.year, mes: valores.month, dia: valores.day, hora: valores.hour, minuto: valores.minute, segundo: valores.second }
}

/** Milisegundos que la zona se adelanta (o atrasa) respecto de UTC en ese instante. */
function desfase(instante: number, zona: string): number {
  const p = partesEnZona(instante, zona)
  return Date.UTC(p.anio, p.mes - 1, p.dia, p.hora, p.minuto, p.segundo) - Math.floor(instante / 1000) * 1000
}

const FECHA = /^(\d{4})-(\d{2})-(\d{2})$/
const HORA = /^([01]\d|2[0-3]):([0-5]\d)$/

/**
 * "2027-01-12" + "20:00" en America/Lima → el instante UTC. Null si la fecha o
 * la hora no existen (30 de febrero, o la hora que un cambio de horario se salta).
 */
export function instanteDesdeLocal(fecha: string, hora: string, zona: string): Date | null {
  const f = FECHA.exec(fecha), h = HORA.exec(hora)
  if (!f || !h || !zonaValida(zona)) return null
  const [anio, mes, dia, horas, minutos] = [Number(f[1]), Number(f[2]), Number(f[3]), Number(h[1]), Number(h[2])]
  const ingenuo = Date.UTC(anio, mes - 1, dia, horas, minutos)
  // Dos pasadas: el desfase depende del propio instante (horario de verano).
  const primero = ingenuo - desfase(ingenuo, zona)
  const instante = ingenuo - desfase(primero, zona)
  const comprobado = partesEnZona(instante, zona)
  if (comprobado.anio !== anio || comprobado.mes !== mes || comprobado.dia !== dia
    || comprobado.hora !== horas || comprobado.minuto !== minutos) return null
  return new Date(instante)
}

/** Lo inverso: el instante visto en la zona, en el formato de los campos de fecha y hora. */
export function localDesdeInstante(iso: string, zona: string): { fecha: string; hora: string } | null {
  const instante = Date.parse(iso)
  if (Number.isNaN(instante) || !zonaValida(zona)) return null
  const p = partesEnZona(instante, zona)
  const dos = (n: number) => String(n).padStart(2, "0")
  return { fecha: `${String(p.anio).padStart(4, "0")}-${dos(p.mes)}-${dos(p.dia)}`, hora: `${dos(p.hora)}:${dos(p.minuto)}` }
}

/** "martes, 12 de enero de 2027". */
export function textoDia(iso: string, zona: string): string {
  const fecha = new Date(iso)
  if (Number.isNaN(fecha.getTime())) return ""
  return new Intl.DateTimeFormat("es-PE", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: zonaSegura(zona) }).format(fecha)
}

/** "20:00 GMT-5": siempre con la zona, porque quien mira puede estar en otra. */
export function textoHora(iso: string, zona: string): string {
  const fecha = new Date(iso)
  if (Number.isNaN(fecha.getTime())) return ""
  return new Intl.DateTimeFormat("es-PE", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZoneName: "short", timeZone: zonaSegura(zona) }).format(fecha)
}

export function textoFechaHora(iso: string, zona: string): string {
  return `${textoDia(iso, zona)}, ${textoHora(iso, zona)}`
}

/** Para la insignia de una tarjeta: día y mes abreviado en la zona del evento. */
export function insigniaFecha(iso: string, zona: string): { dia: string; mes: string } {
  const fecha = new Date(iso)
  if (Number.isNaN(fecha.getTime())) return { dia: "", mes: "" }
  const z = zonaSegura(zona)
  return {
    dia: new Intl.DateTimeFormat("es-PE", { day: "numeric", timeZone: z }).format(fecha),
    mes: new Intl.DateTimeFormat("es-PE", { month: "short", timeZone: z }).format(fecha).replace(".", "").toLowerCase(),
  }
}

/** Fecha de hoy ("2026-12-30") en la zona dada: la referencia del campo de fecha del formulario. */
export function hoyEnZona(zona: string, ahora = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: zonaSegura(zona), year: "numeric", month: "2-digit", day: "2-digit" }).format(ahora)
}

// ─── Enlaces ──────────────────────────────────────────────────────────────

/** Sólo https: una entrada se paga, y un http o un esquema raro no se enlaza. */
export function urlHttps(valor: unknown): string | null {
  const segura = safeUrlOrNull(valor)
  if (!segura || segura.length > LIMITES_EVENTO.url) return null
  try {
    const url = new URL(segura)
    return url.protocol === "https:" && url.hostname.includes(".") ? url.href : null
  } catch {
    return null
  }
}

// ─── Modelo ───────────────────────────────────────────────────────────────

export type Evento = {
  id: string
  profileId: string
  titulo: string
  descripcion?: string
  iniciaAt: string
  zona: string
  lugar: string
  direccion?: string
  ciudad?: string
  pais: string
  modalidad: ModalidadEvento
  urlEntradas?: string
  precio?: string
  estado: EstadoEvento
  creadaAt?: string
  autor: { username: string; nombre: string; esGrupo: boolean }
}

const texto = (valor: unknown) => typeof valor === "string" && valor.trim() ? valor.trim() : undefined

/**
 * Lectura defensiva de una fila (RPC o tabla con el autor embebido). Devuelve
 * null si falta algo esencial: se omite la tarjeta, no se rompe la página.
 */
export function leerEvento(fila: unknown): Evento | null {
  if (!fila || typeof fila !== "object") return null
  const f = fila as Record<string, unknown>
  const autor = (f.autor && typeof f.autor === "object" ? f.autor : {}) as Record<string, unknown>
  const username = texto(f.autor_username) ?? texto(autor.username)
  // Segunda capa de la suspensión: la RLS ya la oculta al visitante.
  if (autor.is_suspended === true) return null
  const titulo = texto(f.titulo)
  const lugar = texto(f.lugar)
  if (typeof f.id !== "string" || typeof f.profile_id !== "string" || !username || !titulo || !lugar
    || typeof f.inicia_at !== "string" || Number.isNaN(Date.parse(f.inicia_at)) || !esModalidadEvento(f.modalidad)) return null
  const L = LIMITES_EVENTO
  return {
    id: f.id,
    profileId: f.profile_id,
    titulo: titulo.slice(0, L.titulo[1]),
    descripcion: texto(f.descripcion)?.slice(0, L.descripcion[1]),
    iniciaAt: new Date(f.inicia_at).toISOString(),
    zona: zonaSegura(texto(f.zona)),
    lugar: lugar.slice(0, L.lugar[1]),
    direccion: texto(f.direccion)?.slice(0, L.direccion[1]),
    ciudad: texto(f.ciudad)?.slice(0, L.ciudad[1]),
    pais: (texto(f.pais) ?? "").slice(0, L.pais[1]),
    modalidad: f.modalidad,
    // Una URL que no pase el filtro no se enlaza, aunque la base la haya aceptado.
    urlEntradas: urlHttps(f.url_entradas) ?? undefined,
    precio: texto(f.precio)?.slice(0, L.precio[1]),
    estado: f.estado === "cancelado" ? "cancelado" : "programado",
    creadaAt: typeof f.creada_at === "string" ? f.creada_at : undefined,
    autor: {
      username,
      nombre: texto(f.autor_nombre) ?? texto(autor.display_name) ?? username,
      esGrupo: (f.autor_tipo ?? autor.profile_type) === "band",
    },
  }
}

/** "Teatro Municipal · Lima, Perú" o "En línea · YouTube". */
export function textoLugar(e: Pick<Evento, "lugar" | "ciudad" | "pais" | "modalidad">): string {
  const donde = [e.ciudad, e.pais].filter(Boolean).join(", ")
  return e.modalidad === "en_linea" ? `En línea · ${e.lugar}` : donde ? `${e.lugar} · ${donde}` : e.lugar
}

export const haPasado = (e: Pick<Evento, "iniciaAt">, ahora = new Date()) => Date.parse(e.iniciaAt) < ahora.getTime()

// ─── Filtros del listado (viajan en la URL) ───────────────────────────────

export type FiltrosEventos = { q: string; ciudad: string; desde: string }

function fechaReal(valor: string): boolean {
  const m = FECHA.exec(valor)
  if (!m) return false
  const [anio, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const d = new Date(Date.UTC(anio, mes - 1, dia))
  return d.getUTCFullYear() === anio && d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia
}

export function leerFiltros(params: Record<string, string | string[] | undefined>): FiltrosEventos {
  const leer = (nombre: string) => {
    const valor = params[nombre]
    return (Array.isArray(valor) ? valor[0] : valor)?.trim() ?? ""
  }
  const desde = leer("desde")
  return { q: leer("q").slice(0, 120), ciudad: leer("ciudad").slice(0, 80), desde: fechaReal(desde) ? desde : "" }
}

export const hayFiltros = (filtros: FiltrosEventos) => Object.values(filtros).some(Boolean)

export type CursorEventos = { iniciaAt: string; id: string }
export type PaginaEventos = { eventos: Evento[]; cursor: CursorEventos | null; mas: boolean }

export async function buscarEventos(
  cliente: SupabaseClient, filtros: FiltrosEventos, cursor?: CursorEventos | null, signal?: AbortSignal,
): Promise<PaginaEventos> {
  const plazo = AbortSignal.timeout(15_000)
  const { data, error } = await cliente.rpc("buscar_eventos", {
    p_texto: filtros.q, p_ciudad: filtros.ciudad, p_desde: filtros.desde || null, p_limite: EVENTOS_POR_PAGINA,
    ...(cursor ? { p_despues_inicia: cursor.iniciaAt, p_despues_id: cursor.id } : {}),
  }).abortSignal(signal ? AbortSignal.any([signal, plazo]) : plazo)
  if (error) throw error
  if (!Array.isArray(data)) throw new Error("Respuesta inválida de eventos")
  const ultima = data.at(-1) as { id?: unknown; inicia_at?: unknown } | undefined
  return {
    eventos: data.map(leerEvento).filter((e): e is Evento => e !== null),
    cursor: ultima && typeof ultima.id === "string" && typeof ultima.inicia_at === "string"
      ? { iniciaAt: ultima.inicia_at, id: ultima.id } : null,
    mas: data.length === EVENTOS_POR_PAGINA,
  }
}

const COLUMNAS = "id, profile_id, titulo, descripcion, inicia_at, zona, lugar, direccion, ciudad, pais, modalidad, url_entradas, precio, estado, creada_at, autor:profiles!eventos_profile_id_fkey(username, display_name, profile_type, is_suspended)"

/** null = no existe o la RLS de quien consulta no lo deja ver. */
export async function leerEventoPorId(cliente: SupabaseClient, id: string): Promise<Evento | null> {
  if (!esIdEvento(id)) return null
  const { data, error } = await cliente.from("eventos").select(COLUMNAS).eq("id", id).maybeSingle()
  if (error) throw error
  return leerEvento(data)
}

/** Próximos eventos programados de un perfil, del más cercano al más lejano. */
export async function proximosEventosDePerfil(
  cliente: SupabaseClient, profileId: string, limite = EVENTOS_EN_PERFIL, signal?: AbortSignal,
): Promise<Evento[]> {
  const plazo = AbortSignal.timeout(15_000)
  const { data, error } = await cliente.from("eventos").select(COLUMNAS)
    .eq("profile_id", profileId).eq("estado", "programado").gte("inicia_at", new Date().toISOString())
    .order("inicia_at", { ascending: true }).order("id", { ascending: true }).limit(limite)
    .abortSignal(signal ? AbortSignal.any([signal, plazo]) : plazo)
  if (error) throw error
  if (!Array.isArray(data)) throw new Error("Respuesta inválida de eventos")
  return data.map(leerEvento).filter((e): e is Evento => e !== null)
}

// ─── Validación al guardar (misma regla que la base) ──────────────────────

export type BorradorEvento = {
  titulo: string; descripcion: string; fecha: string; hora: string; zona: string; lugar: string
  direccion: string; ciudad: string; pais: string; modalidad: string; urlEntradas: string; precio: string
}

export type ErroresEvento = Partial<Record<keyof BorradorEvento, string>>

export function borradorVacio(): BorradorEvento {
  return { titulo: "", descripcion: "", fecha: "", hora: "20:00", zona: ZONA_PREDETERMINADA, lugar: "", direccion: "",
    ciudad: "", pais: "Perú", modalidad: "presencial", urlEntradas: "", precio: "" }
}

export function borradorDesde(e: Evento): BorradorEvento {
  const local = localDesdeInstante(e.iniciaAt, e.zona)
  return { titulo: e.titulo, descripcion: e.descripcion ?? "", fecha: local?.fecha ?? "", hora: local?.hora ?? "20:00",
    zona: e.zona, lugar: e.lugar, direccion: e.direccion ?? "", ciudad: e.ciudad ?? "", pais: e.pais,
    modalidad: e.modalidad, urlEntradas: e.urlEntradas ?? "", precio: e.precio ?? "" }
}

const largo = (valor: string) => valor.trim().length
const fueraDe = (valor: string, [min, max]: readonly number[]) => largo(valor) < min || largo(valor) > max

/**
 * `iniciaOriginal` es la fecha ya guardada: corregir el lugar de un concierto
 * que pasó no exige una fecha futura, igual que en la base.
 */
export function validarEvento(b: BorradorEvento, ahora = new Date(), iniciaOriginal?: string): ErroresEvento {
  const e: ErroresEvento = {}
  const L = LIMITES_EVENTO
  if (fueraDe(b.titulo, L.titulo)) e.titulo = `Escribe un título de ${L.titulo[0]} a ${L.titulo[1]} caracteres.`
  if (largo(b.descripcion) > 0 && fueraDe(b.descripcion, L.descripcion)) {
    e.descripcion = `Si añades una descripción, que tenga de ${L.descripcion[0]} a ${L.descripcion[1]} caracteres.`
  }
  if (!esModalidadEvento(b.modalidad)) e.modalidad = "Elige si es presencial o en línea."
  if (fueraDe(b.lugar, L.lugar)) {
    e.lugar = `${b.modalidad === "en_linea" ? "Indica la plataforma" : "Indica el lugar"} (${L.lugar[0]} a ${L.lugar[1]} caracteres).`
  }
  if (largo(b.direccion) > 0 && fueraDe(b.direccion, L.direccion)) e.direccion = `La dirección debe tener de ${L.direccion[0]} a ${L.direccion[1]} caracteres.`
  const ciudad = largo(b.ciudad)
  if (ciudad > 0 && fueraDe(b.ciudad, L.ciudad)) e.ciudad = `La ciudad debe tener de ${L.ciudad[0]} a ${L.ciudad[1]} caracteres.`
  else if (b.modalidad !== "en_linea" && ciudad === 0) e.ciudad = "Indica la ciudad: es un evento presencial."
  if (fueraDe(b.pais, L.pais)) e.pais = `Indica el país (${L.pais[0]} a ${L.pais[1]} caracteres).`
  if (largo(b.precio) > 0 && fueraDe(b.precio, L.precio)) e.precio = `El precio es un texto corto, hasta ${L.precio[1]} caracteres.`
  if (largo(b.urlEntradas) > 0 && !urlHttps(b.urlEntradas)) e.urlEntradas = "Pega un enlace que empiece con https://."
  if (!zonaValida(b.zona)) e.zona = "Elige la zona horaria."

  const instante = zonaValida(b.zona) ? instanteDesdeLocal(b.fecha, b.hora, b.zona) : null
  if (!b.fecha) e.fecha = "Elige la fecha."
  else if (!instante) e.fecha = "Esa fecha u hora no existe en la zona elegida."
  else if (instante.toISOString() !== (iniciaOriginal ? new Date(iniciaOriginal).toISOString() : "")) {
    const limite = new Date(ahora)
    limite.setUTCFullYear(limite.getUTCFullYear() + L.anosMaximos)
    if (instante.getTime() <= ahora.getTime() || instante.getTime() > limite.getTime()) {
      e.fecha = `La fecha debe ser futura y de los próximos ${L.anosMaximos} años.`
    }
  }
  if (!b.hora) e.hora = "Elige la hora."
  else if (!HORA.test(b.hora)) e.hora = "Escribe la hora como 20:00."
  return e
}

/** Argumentos de `guardar_evento` a partir de un borrador ya validado. */
export function argumentosGuardar(b: BorradorEvento, ids: { id?: string; profileId?: string }) {
  const instante = instanteDesdeLocal(b.fecha, b.hora, b.zona)
  return {
    p_id: ids.id ?? null,
    p_profile_id: ids.profileId ?? null,
    p_titulo: b.titulo.trim(),
    p_descripcion: b.descripcion.trim(),
    p_inicia_at: instante ? instante.toISOString() : null,
    p_zona: b.zona,
    p_lugar: b.lugar.trim(),
    p_direccion: b.direccion.trim(),
    p_ciudad: b.ciudad.trim(),
    p_pais: b.pais.trim(),
    p_modalidad: b.modalidad,
    p_url_entradas: urlHttps(b.urlEntradas) ?? "",
    p_precio: b.precio.trim(),
  }
}

/** Nunca muestra el texto de Postgres: traduce por código y marca estable. */
export function mensajeDeErrorEvento(error: unknown): string {
  const e = (error ?? {}) as { code?: string; message?: string }
  const m = typeof e.message === "string" ? e.message : ""
  if (m.includes("limite_de_escritura")) return "Hiciste muchos cambios seguidos o tienes demasiados eventos por venir. Espera un rato."
  if (m.includes("cuenta_en_eliminacion")) return "Tu cuenta se está cerrando: ya no puede hacer cambios."
  if (m.includes("fecha_invalida")) return "La fecha debe ser futura y de los próximos tres años."
  if (m.includes("zona_invalida")) return "La zona horaria no es válida."
  if (e.code === "23514" || e.code === "22023") return "Revisa los campos marcados e inténtalo otra vez."
  if (e.code === "42501") return "No tienes permiso para hacer esto."
  return "No se pudo completar. Vuelve a intentarlo en unos minutos."
}

// ─── Calendario (.ics, RFC 5545) ──────────────────────────────────────────

/** Duración que se asume: la agenda sólo guarda la hora de inicio. */
export const DURACION_ASUMIDA_MS = 3 * 60 * 60 * 1000

/** Escapa un valor TEXT: barra, punto y coma, coma y saltos de línea. */
export function escaparIcs(valor: string): string {
  return valor.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r\n|\r|\n/g, "\\n")
}

/** "2027-01-13T01:00:00.000Z" → "20270113T010000Z". */
export const fechaIcs = (fecha: Date) => fecha.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z")

/** Líneas de más de 75 octetos se parten con CRLF + espacio, sin cortar un carácter UTF-8 a la mitad. */
export function plegarLineaIcs(linea: string): string {
  const codificador = new TextEncoder()
  if (codificador.encode(linea).length <= 75) return linea
  const partes: string[] = []
  let actual = ""
  let octetos = 0
  // En las continuaciones el espacio inicial cuenta como un octeto.
  let tope = 75
  for (const caracter of linea) {
    const peso = codificador.encode(caracter).length
    if (octetos + peso > tope) {
      partes.push(actual)
      actual = ""
      octetos = 1
      tope = 75
    }
    actual += caracter
    octetos += peso
  }
  partes.push(actual)
  return partes.join("\r\n ")
}

/** Un evento como archivo de calendario. `ahora` fija DTSTAMP (pruebas deterministas). */
export function generarIcs(e: Evento, ahora = new Date()): string {
  const inicio = new Date(e.iniciaAt)
  const fin = new Date(inicio.getTime() + DURACION_ASUMIDA_MS)
  const url = new URL(`/eventos/${e.id}`, SITE_URL).href
  const ubicacion = [e.lugar, e.direccion, e.ciudad, e.pais].filter(Boolean).join(", ")
  const descripcion = [e.descripcion, e.precio ? `Precio: ${e.precio}` : "", e.urlEntradas ? `Entradas: ${e.urlEntradas}` : "", `Más información: ${url}`]
    .filter(Boolean).join("\n\n")
  const cancelado = e.estado === "cancelado"
  const lineas = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:-//${SITE_NAME}//Agenda//ES`,
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${e.id}@${new URL(SITE_URL).hostname}`,
    `DTSTAMP:${fechaIcs(ahora)}`,
    `DTSTART:${fechaIcs(inicio)}`,
    `DTEND:${fechaIcs(fin)}`,
    `SUMMARY:${escaparIcs(cancelado ? `Cancelado: ${e.titulo}` : e.titulo)}`,
    `LOCATION:${escaparIcs(e.modalidad === "en_linea" ? `En línea · ${e.lugar}` : ubicacion)}`,
    `DESCRIPTION:${escaparIcs(descripcion)}`,
    // URL es un valor URI, no TEXT: no se escapa.
    `URL:${url}`,
    `STATUS:${cancelado ? "CANCELLED" : "CONFIRMED"}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ]
  return `${lineas.map(plegarLineaIcs).join("\r\n")}\r\n`
}

/** "Concierto de Los Ficticios" → "concierto-de-los-ficticios.ics". */
export function nombreArchivoIcs(titulo: string): string {
  const base = titulo.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60)
  return `${base || "evento"}.ics`
}

// ─── Datos estructurados ──────────────────────────────────────────────────

/**
 * MusicEvent con fecha exacta y página propia, que es lo que Google exige.
 * Un evento cancelado conserva el marcado con su estado: así el buscador
 * muestra "cancelado" en vez de seguir anunciando la fecha.
 */
export function eventoJsonLd(e: Evento) {
  const url = new URL(`/eventos/${e.id}`, SITE_URL).href
  const enLinea = e.modalidad === "en_linea"
  const ubicacion = enLinea
    ? { "@type": "VirtualLocation", url: e.urlEntradas ?? url }
    : {
        "@type": "Place",
        name: e.lugar,
        address: {
          "@type": "PostalAddress",
          ...(e.direccion ? { streetAddress: e.direccion } : {}),
          ...(e.ciudad ? { addressLocality: e.ciudad } : {}),
          addressCountry: e.pais,
        },
      }
  const artista = {
    "@type": e.autor.esGrupo ? "MusicGroup" : "Person",
    name: e.autor.nombre,
    url: new URL(`/${e.autor.username}`, SITE_URL).href,
  }
  return {
    "@context": "https://schema.org",
    "@type": "MusicEvent",
    name: e.titulo,
    ...(e.descripcion ? { description: e.descripcion } : {}),
    startDate: e.iniciaAt,
    endDate: new Date(Date.parse(e.iniciaAt) + DURACION_ASUMIDA_MS).toISOString(),
    eventStatus: e.estado === "cancelado" ? "https://schema.org/EventCancelled" : "https://schema.org/EventScheduled",
    eventAttendanceMode: enLinea ? "https://schema.org/OnlineEventAttendanceMode" : "https://schema.org/OfflineEventAttendanceMode",
    location: ubicacion,
    performer: artista,
    organizer: artista,
    url,
    ...(e.urlEntradas ? { offers: { "@type": "Offer", url: e.urlEntradas } } : {}),
  }
}
