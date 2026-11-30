import { supabase } from "@/lib/supabase"
import { parseMusicianRoles, type MusicianRole } from "@/lib/musician-roles"

// Datos para el modo "descubrimiento" del feed (secciones Servicios y
// Productos + el filtro Tienda): perfiles agrupados que ofrecen servicios o
// venden productos. No es el feed vertical de canciones/publicaciones — son
// tarjetas de perfil que enlazan a la página /[username]/tienda.

export type DiscoveryProfile = {
  profileId: string
  displayName: string
  slug: string
  roles: MusicianRole[]
  isGroup: boolean
  count: number
  categories: string[]
  /** Posición en el sorteo del servidor; sirve de cursor. */
  order?: string
}

// La agregación la hace Postgres (P-16) ─────────────────────────────────────
//
// `descubrimiento_perfiles_filtrado` (migración 0073) devuelve UNA fila por perfil, con
// su conteo real y sus categorías, sin traer una sola fila de producto al
// proceso. Reemplaza la agregación sobre una muestra de 500 filas, que con
// volumen simplemente mentía: un artista cuyos productos quedaban fuera de esa
// muestra desaparecía del carrusel.
//
/** Filas tal como las devuelve el RPC. */
export type FilaDescubrimiento = {
  profile_id?: string | null
  username?: string | null
  display_name?: string | null
  profile_type?: string | null
  musician_roles?: unknown
  categorias?: unknown
  total?: number | string | null
  orden?: string | null
}

export function mapearFilasRpc(filas: FilaDescubrimiento[], keyName: string): DiscoveryProfile[] {
  const salida: DiscoveryProfile[] = []

  for (const fila of filas) {
    const username = (fila.username ?? "").trim()
    if (!username) continue

    const categorias = Array.isArray(fila.categorias)
      ? fila.categorias.filter((c): c is string => typeof c === "string" && c.length > 0)
      : []

    salida.push({
      profileId: fila.profile_id || `${keyName}-${username}`,
      displayName: (fila.display_name ?? "").trim() || username,
      slug: username,
      roles: parseMusicianRoles(fila.musician_roles),
      isGroup: fila.profile_type === "band",
      count: Number(fila.total ?? 0) || 0,
      categories: categorias,
      order: fila.orden ?? undefined,
    })
  }

  // Se respeta el orden de la base. Reordenar por cantidad de ofertas volvería
  // a favorecer el volumen y desalinearía el cursor de la paginación.
  return salida
}

/** Cuántos perfiles se muestran en el carrusel de descubrimiento. */
export const DISCOVERY_PROFILE_LIMIT = 60
export type DiscoveryKind = "productos" | "servicios"
export type DiscoveryQuery = {
  /** Fija el sorteo: todas las páginas de un recorrido usan la misma. */
  seed: string
  category?: string | null
  /** `order` del último perfil recibido. */
  after?: string
}

/** Una página de perfiles, ya filtrada por rubro en Postgres (0073). */
export async function fetchDiscovery(
  kind: DiscoveryKind, { seed, category, after }: DiscoveryQuery, signal?: AbortSignal,
): Promise<DiscoveryProfile[]> {
  const deadline = AbortSignal.timeout(15_000)
  const { data, error } = await supabase.rpc("descubrimiento_perfiles_filtrado", {
    p_tipo: kind,
    p_semilla: seed,
    p_limite: DISCOVERY_PROFILE_LIMIT,
    ...(category ? { p_categoria: category } : {}),
    ...(after ? { p_despues_orden: after } : {}),
  }).abortSignal(signal ? AbortSignal.any([signal, deadline]) : deadline)
  if (error) throw error
  if (!Array.isArray(data)) throw new Error("Respuesta inválida del descubrimiento")
  // Nunca sustituir la identidad real por el alias en la carga de producción:
  // los bloqueos del visitante se aplican por UUID, incluso al renombrar perfiles.
  if (data.some(row => !row || typeof row.profile_id !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(row.profile_id) ||
    typeof row.username !== "string" || !row.username.trim() ||
    typeof row.orden !== "string" || !row.orden ||
    !Number.isSafeInteger(Number(row.total)) || Number(row.total) < 1)) {
    throw new Error("No se pudieron identificar los perfiles del descubrimiento")
  }
  return mapearFilasRpc(data as FilaDescubrimiento[], kind)
}
