// Roles profesionales de Vibe, agrupados en familias. Un perfil puede tener
// varios (profiles.musician_roles text[]).
//
// Dos reglas que conviene no romper:
//  · Los 8 ids y etiquetas originales no cambian. Los ids están guardados en
//    los perfiles y las ETIQUETAS en la frase del hero (RoleTagPicker).
//  · Un rol nuevo se agrega aquí Y en la base (0074 o posterior): el check y
//    `roles_que_abarca`. lib/musician-roles.test.ts compara las dos listas.

export const ROLE_FAMILIES = [
  { id: "familia-creacion", label: "Creación", description: "Letra, melodía y arreglos" },
  { id: "familia-interpretacion", label: "Interpretación", description: "Voces, instrumentos y DJ" },
  { id: "familia-sonido", label: "Producción y sonido", description: "Del beat al máster y al vivo" },
  { id: "familia-direccion", label: "Dirección y gestión", description: "Dirigir, enseñar y mover proyectos" },
  { id: "familia-visual", label: "Visual y digital", description: "Imagen, video, 3D y web para música" },
] as const

export type RoleFamilyId = (typeof ROLE_FAMILIES)[number]["id"]

type RoleDefinition = {
  id: string
  label: string
  description: string
  family: RoleFamilyId
  /** Roles más específicos que también aparecen al filtrar por éste. */
  includes?: readonly string[]
}

const ROLE_DEFINITIONS = [
  { id: "autores", family: "familia-creacion", label: "Autor", description: "Letrista y creador de la palabra" },
  { id: "compositores", family: "familia-creacion", label: "Compositor", description: "Creador de la música y la melodía" },
  { id: "arreglistas", family: "familia-creacion", label: "Arreglista", description: "Da forma y color a cada versión" },
  { id: "topliners", family: "familia-creacion", label: "Topliner", description: "Melodía y letra sobre una base" },

  { id: "musicos", family: "familia-interpretacion", label: "Músico", description: "Intérprete, vocalista o músico de sesión", includes: ["cantantes", "instrumentistas", "djs"] },
  { id: "cantantes", family: "familia-interpretacion", label: "Cantante", description: "Voz principal, coros o doblajes" },
  { id: "instrumentistas", family: "familia-interpretacion", label: "Instrumentista", description: "Grabaciones, sesiones y shows" },
  { id: "djs", family: "familia-interpretacion", label: "DJ", description: "Sets, remixes y selección musical" },

  { id: "productores", family: "familia-sonido", label: "Productor", description: "Dirige el sonido de una canción", includes: ["beatmakers"] },
  { id: "beatmakers", family: "familia-sonido", label: "Beatmaker", description: "Beats e instrumentales" },
  { id: "grabacion", family: "familia-sonido", label: "Grabación", description: "Captura y edición en estudio" },
  { id: "mezclas", family: "familia-sonido", label: "Mezcla", description: "Ingeniero de grabación y mezcla" },
  { id: "masters", family: "familia-sonido", label: "Master", description: "Ingeniero de masterización" },
  { id: "sonido-vivo", family: "familia-sonido", label: "Sonido en vivo", description: "Sala, monitores y backline" },

  { id: "directores", family: "familia-direccion", label: "Director", description: "Director de orquesta, coro o ensamble" },
  { id: "docentes", family: "familia-direccion", label: "Docente", description: "Clases, talleres y mentoría" },
  { id: "managers", family: "familia-direccion", label: "Mánager", description: "Carrera, equipo y proyectos" },
  { id: "booking", family: "familia-direccion", label: "Booking", description: "Contratación de fechas y giras" },

  { id: "diseno-grafico", family: "familia-visual", label: "Diseño gráfico", description: "Portadas, identidad y piezas" },
  { id: "foto-video", family: "familia-visual", label: "Foto y video", description: "Sesiones, videoclips y en vivo" },
  { id: "motion", family: "familia-visual", label: "Motion design", description: "Visualizers y animación" },
  { id: "xr-3d", family: "familia-visual", label: "3D, AR y VR", description: "Escenas, filtros y experiencias" },
  { id: "web-creativa", family: "familia-visual", label: "Web y código creativo", description: "Sitios y visuales interactivos" },
] as const satisfies readonly RoleDefinition[]

export type MusicianRole = (typeof ROLE_DEFINITIONS)[number]["id"]

export const MUSICIAN_ROLES: readonly (RoleDefinition & { id: MusicianRole })[] = ROLE_DEFINITIONS

// Filtro extra del feed que no es un rol de persona: las páginas de grupos
// musicales (profiles.profile_type = 'band').
export const GROUPS_FILTER_ID = "grupos" as const

export type FeedFilterId = MusicianRole | RoleFamilyId | typeof GROUPS_FILTER_ID

export function isMusicianRole(value: unknown): value is MusicianRole {
  return typeof value === "string" && MUSICIAN_ROLES.some((r) => r.id === value)
}

export function isRoleFamily(value: unknown): value is RoleFamilyId {
  return typeof value === "string" && ROLE_FAMILIES.some((f) => f.id === value)
}

export function rolesOfFamily(family: RoleFamilyId) {
  return MUSICIAN_ROLES.filter((r) => r.family === family)
}

export function roleLabel(id: string): string {
  return MUSICIAN_ROLES.find((r) => r.id === id)?.label ?? id
}

/**
 * Roles que cuentan como coincidencia para un filtro. Una familia abarca todos
 * sus roles y un rol general abarca sus especialidades, nunca al revés: quien
 * busca un DJ no quiere ver a todos los músicos.
 */
export function rolesCoveredBy(filter: string): string[] {
  if (isRoleFamily(filter)) return rolesOfFamily(filter).map((r) => r.id)
  const role = MUSICIAN_ROLES.find((r) => r.id === filter)
  return role ? [role.id, ...(role.includes ?? [])] : []
}

export function matchesRoleFilter(roles: readonly string[], filter: string): boolean {
  const covered = rolesCoveredBy(filter)
  return roles.some((role) => covered.includes(role))
}

/**
 * Normaliza lo que venga de la DB (text[] nuevo, o el string viejo de
 * musician_category si la migración aún no corrió) a una lista de roles
 * válidos, sin duplicados y en el orden canónico de MUSICIAN_ROLES.
 */
export function parseMusicianRoles(value: unknown): MusicianRole[] {
  const raw: unknown[] = Array.isArray(value) ? value : typeof value === "string" ? [value] : []
  const mapped = raw.map((v) => LEGACY_CATEGORY_MAP[String(v)] ?? v).filter(isMusicianRole)
  return MUSICIAN_ROLES.map((r) => r.id).filter((id) => mapped.includes(id))
}

// Equivalencia de las 5 categorías viejas → roles nuevos (para datos ya
// guardados con musician_category antes de correr la migración).
const LEGACY_CATEGORY_MAP: Record<string, MusicianRole> = {
  autores: "autores",
  productores: "productores",
  directores: "directores",
  interpretes: "musicos",
  tecnicos: "mezclas",
}
