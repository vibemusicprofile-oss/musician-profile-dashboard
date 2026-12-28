import { supabase } from "@/lib/supabase"
import type { User } from "@supabase/supabase-js"
import { slugifyUsername } from "@/lib/username"

// Garantiza que la cuenta autenticada tenga su fila en `profiles`.
//
// Antes, una cuenta nueva quedaba sin perfil propio y toda la app caía al
// perfil semilla PROFILE_ID — con dos usuarios reales eso colisionaba (o
// RLS lo bloqueaba). Ahora hay doble red: un trigger en la base de datos
// crea el perfil al registrarse (origen: supabase/legacy/setup_vibra.sql) y este helper
// lo repone desde el cliente si el trigger aún no está instalado.

export type OwnProfile = {
  id: string
  /** Identidad pública del perfil: es lo que va en la URL. Ver lib/username.ts. */
  username: string
  displayName: string
  unifiedProfile: boolean
}

/**
 * Devuelve el id de perfil del usuario autenticado, creándolo si hiciera
 * falta. Lanza si no se pudo resolver.
 *
 * Reemplaza al patrón `profile?.id ?? PROFILE_ID` que estaba repetido por
 * toda la app. Ese fallback al perfil semilla hacía que cualquier cuenta sin
 * fila propia —y, en las pantallas sin guard, cualquier visitante anónimo—
 * terminara leyendo y ESCRIBIENDO sobre el mismo perfil compartido. Ver
 * AUDITORIA.md §9.
 */
export async function resolveOwnProfileId(user: User): Promise<string> {
  const profile = await ensureOwnProfile(user)
  if (!profile) {
    throw new Error("No se pudo resolver tu perfil. Vuelve a iniciar sesión e inténtalo de nuevo.")
  }
  return profile.id
}

export async function ensureOwnProfile(user: User): Promise<OwnProfile | null> {
  const { data: existing, error: readError } = await supabase
    .from("profiles")
    .select("id, username, display_name, unified_profile")
    .eq("user_id", user.id)
    .maybeSingle()

  // No convertir un fallo de lectura en una cuenta nueva ni intentar insertar
  // otra fila mientras no se sabe si el perfil existente pudo consultarse.
  if (readError) return null
  if (existing) {
    return {
      id: existing.id,
      username: existing.username ?? "",
      displayName: existing.display_name || "",
      unifiedProfile: Boolean(existing.unified_profile),
    }
  }

  // Nunca se deriva del correo: nombre y username son públicos, y la parte local
  // del correo lo delataría. Google y otras redes traen el nombre; si no, queda
  // uno provisional que la portada reemplaza al publicarse (0085).
  const metadata = user.user_metadata as { full_name?: unknown; name?: unknown } | undefined
  const given = [metadata?.full_name, metadata?.name].find((value): value is string => typeof value === "string" && value.trim() !== "")
  const defaultName = given?.trim().slice(0, 80) ?? "Artista nuevo"
  // username es NOT NULL y único desde 0006_username.sql: el sufijo aleatorio
  // evita choques entre homónimos. Se cambia después desde configuración.
  const suffix = Array.from(crypto.getRandomValues(new Uint8Array(5)), byte => (byte % 36).toString(36)).join("")
  const defaultUsername = `${slugifyUsername(given ?? "").slice(0, 24) || "artista"}_${suffix}`

  const { data: created, error } = await supabase
    .from("profiles")
    .insert({
      user_id: user.id,
      profile_type: "artist",
      display_name: defaultName,
      username: defaultUsername,
    })
    .select("id, username, display_name, unified_profile")
    .single()

  if (error || !created) {
    // Carrera benigna: el trigger de la DB pudo haberla creado en paralelo.
    const { data: retry, error: retryError } = await supabase
      .from("profiles")
      .select("id, username, display_name, unified_profile")
      .eq("user_id", user.id)
      .maybeSingle()
    if (!retryError && retry) {
      return {
        id: retry.id,
        username: retry.username ?? "",
        displayName: retry.display_name || "",
        unifiedProfile: Boolean(retry.unified_profile),
      }
    }
    return null
  }

  return {
    id: created.id,
    username: created.username ?? "",
    displayName: created.display_name || "",
    unifiedProfile: Boolean(created.unified_profile),
  }
}
