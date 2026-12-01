import { supabase } from "@/lib/supabase"
import { SERVICE_CATEGORIES } from "@/lib/catalog"
import { mediaUrl } from "@/lib/media-url"
import { GROUPS_FILTER_ID, isMusicianRole, isRoleFamily, parseMusicianRoles, type MusicianRole } from "@/lib/musician-roles"

// Directorio de músicos y servicios (/explorar). Los filtros viajan en la URL
// para poder compartir una búsqueda, y se aplican en Postgres (0073).

export const DIRECTORY_MODALITIES = [
  { id: "presencial", label: "Presencial" },
  { id: "online", label: "En línea" },
] as const

export type DirectoryFilters = {
  q: string
  rol: string
  ciudad: string
  genero: string
  servicio: string
  modalidad: string
}

export type DirectoryProfile = {
  profileId: string
  username: string
  displayName: string
  isGroup: boolean
  roles: MusicianRole[]
  tagline?: string
  location?: string
  image?: string
  genres: string[]
  categories: string[]
  modalities: string[]
}

export type DirectoryCursor = { puntaje: number; orden: string }
export type DirectoryPage = { profiles: DirectoryProfile[]; cursor: DirectoryCursor | null; more: boolean }

export const DIRECTORY_PAGE_SIZE = 24

const LIMITES = { q: 120, ciudad: 80, genero: 60 } as const

/** Lo que llega en la URL es texto libre: un valor desconocido no filtra. */
export function parseDirectoryFilters(params: Record<string, string | string[] | undefined>): DirectoryFilters {
  const leer = (nombre: string) => {
    const valor = params[nombre]
    return (Array.isArray(valor) ? valor[0] : valor)?.trim() ?? ""
  }
  const rol = leer("rol")
  const servicio = leer("servicio")
  const modalidad = leer("modalidad")
  return {
    q: leer("q").slice(0, LIMITES.q),
    ciudad: leer("ciudad").slice(0, LIMITES.ciudad),
    genero: leer("genero").slice(0, LIMITES.genero),
    rol: isMusicianRole(rol) || isRoleFamily(rol) || rol === GROUPS_FILTER_ID ? rol : "",
    servicio: SERVICE_CATEGORIES.some(categoria => categoria.id === servicio) ? servicio : "",
    modalidad: DIRECTORY_MODALITIES.some(opcion => opcion.id === modalidad) ? modalidad : "",
  }
}

export function hasDirectoryFilters(filters: DirectoryFilters): boolean {
  return Object.values(filters).some(Boolean)
}

/** Mismo orden para todos durante el día; cambia a diario para repartir visibilidad. */
export function discoverySeed(now = new Date()): string {
  return now.toISOString().slice(0, 10)
}

const textos = (valor: unknown) => Array.isArray(valor)
  ? valor.filter((item): item is string => typeof item === "string" && item.trim() !== "") : []
const opcional = (valor: unknown) => typeof valor === "string" && valor.trim() ? valor.trim() : undefined

export async function fetchDirectory(
  filters: DirectoryFilters, seed: string, cursor?: DirectoryCursor, signal?: AbortSignal,
): Promise<DirectoryPage> {
  const deadline = AbortSignal.timeout(15_000)
  const { data, error } = await supabase.rpc("buscar_directorio", {
    p_semilla: seed,
    p_texto: filters.q,
    p_rol: filters.rol,
    p_ciudad: filters.ciudad,
    p_genero: filters.genero,
    p_categoria: filters.servicio,
    p_modalidad: filters.modalidad,
    p_limite: DIRECTORY_PAGE_SIZE,
    ...(cursor ? { p_despues_puntaje: cursor.puntaje, p_despues_orden: cursor.orden } : {}),
  }).abortSignal(signal ? AbortSignal.any([signal, deadline]) : deadline)
  if (error) throw error
  if (!Array.isArray(data) || data.some(row => !row || typeof row.profile_id !== "string" ||
    typeof row.username !== "string" || !Number.isInteger(row.puntaje) || typeof row.orden !== "string")) {
    throw new Error("Respuesta inválida del directorio")
  }
  const ultima = data.at(-1)
  return {
    profiles: data.map(row => {
      const imagen = opcional(row.imagen)
      return {
        profileId: row.profile_id,
        username: row.username,
        displayName: opcional(row.display_name) ?? row.username,
        isGroup: row.profile_type === "band",
        roles: parseMusicianRoles(row.musician_roles),
        tagline: opcional(row.tagline),
        location: opcional(row.ubicacion),
        // El retrato de ejemplo del editor no es la foto de nadie.
        image: imagen && imagen !== "/hero-banner.png" ? mediaUrl(imagen) : undefined,
        genres: textos(row.generos),
        categories: textos(row.categorias),
        modalities: textos(row.modalidades),
      }
    }),
    cursor: ultima ? { puntaje: ultima.puntaje, orden: ultima.orden } : null,
    more: data.length === DIRECTORY_PAGE_SIZE,
  }
}
