import type { User } from "@supabase/supabase-js"
import { supabase } from "@/lib/supabase"
import { parseMusicianRoles } from "@/lib/musician-roles"
import { fetchFollowedIds } from "@/lib/social-network"
import type { WelcomeFacts } from "@/lib/editor-guide"

const TIMEOUT = 15_000
const claveLocal = (userId: string) => `vibe-bienvenida-oculta:${userId}`

/** Ocultar vale para la cuenta, no para el navegador: viaja en sus metadatos. */
export function bienvenidaOculta(user: User): boolean {
  if (user.user_metadata?.bienvenida_oculta === true) return true
  try { return window.localStorage.getItem(claveLocal(user.id)) === "1" } catch { return false }
}

/**
 * La copia local actúa al instante y cubre un fallo de red; la de la cuenta
 * evita que la lista vuelva en otro teléfono.
 */
export async function ocultarBienvenida(userId: string): Promise<void> {
  try { window.localStorage.setItem(claveLocal(userId), "1") } catch { /* queda la de la cuenta */ }
  const { data } = await supabase.auth.getSession()
  if (data.session?.user.id !== userId) return
  await supabase.auth.updateUser({ data: { bienvenida_oculta: true } })
}

/**
 * Lee lo que no está en el editor. Si algo no se pudo consultar, lanza: es
 * preferible no mostrar la lista a dar por pendiente un paso ya hecho.
 */
export async function leerDatosDeBienvenida(profileId: string): Promise<WelcomeFacts> {
  const signal = AbortSignal.timeout(TIMEOUT)
  const [perfil, seguidos, huellas] = await Promise.all([
    supabase.from("profiles").select("musician_roles").eq("id", profileId).abortSignal(signal).maybeSingle(),
    fetchFollowedIds(),
    supabase.from("author_certificates").select("id").eq("profile_id", profileId).limit(1).abortSignal(signal),
  ])
  if (perfil.error || !perfil.data || huellas.error) throw new Error("bienvenida")
  return {
    roles: parseMusicianRoles(perfil.data.musician_roles).length,
    following: seguidos.length,
    evidence: huellas.data.length,
  }
}
