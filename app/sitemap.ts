import type { MetadataRoute } from "next"
import { createServerSupabase } from "@/lib/supabase-server"
import { SITE_URL } from "@/lib/site"
import { logError, logWarn } from "@/lib/log"
import { songPath } from "@/lib/songs"

// PostgREST corta cada respuesta en `max_rows` (1000) aunque se pida más y sin
// avisar, así que se recorre por páginas. El tope deja margen bajo las 50.000
// direcciones que admite un archivo de sitemap.
const PERFILES_POR_PAGINA = 1000
const MAXIMO_PERFILES = 45_000
// Las más recientes; el resto se descubre desde cada perfil.
const CANCIONES_EN_SITEMAP = 1000

// Sitemap dinámico: lista los perfiles públicos para que Google los descubra
// sin tener que rastrear enlace por enlace. Se consulta en cada petición para
// no anunciar durante una hora un perfil suspendido.
export const dynamic = "force-dynamic"

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const estaticas: MetadataRoute.Sitemap = [
    { url: SITE_URL, changeFrequency: "daily", priority: 1 },
    { url: `${SITE_URL}/musica`, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE_URL}/eventos`, changeFrequency: "daily", priority: 0.8 },
    { url: `${SITE_URL}/explorar`, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE_URL}/convocatorias`, changeFrequency: "daily", priority: 0.8 },
    { url: `${SITE_URL}/proteger`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${SITE_URL}/verificar`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${SITE_URL}/legal`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${SITE_URL}/legal/terminos`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${SITE_URL}/legal/privacidad`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${SITE_URL}/legal/copyright`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${SITE_URL}/legal/comunidad`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${SITE_URL}/legal/cookies`, changeFrequency: "yearly", priority: 0.2 },
  ]

  const vistos = new Set<string>()
  const dinamicas: MetadataRoute.Sitemap = []

  try {
    const supabase = createServerSupabase()

    // Solo perfiles que de verdad tienen contenido publicado: un perfil vacío
    // indexado es una página de error para Google y perjudica al dominio.
    //
    // `is_suspended` se pide y se filtra en el código (P-34): un perfil
    // suspendido listado en el sitemap es una invitación a que Google lo
    // rastree justo después de haberlo bajado. Si la columna no estuviera
    // disponible, el `select` falla entero y se cae al `catch` de abajo, que
    // sirve las rutas estáticas — nunca perfiles sin filtrar.
    //
    // supabase-js NO lanza cuando la consulta falla: devuelve `error` con
    // `data: null`. Sin mirarlo, el sitemap perdía todos los perfiles y nadie
    // se enteraba.
    let ultimo: string | undefined
    while (vistos.size < MAXIMO_PERFILES) {
      let consulta = supabase
        .from("profiles")
        .select("username, is_suspended, profile_blocks!inner(id)")
        .not("username", "is", null)
        .order("username", { ascending: true })
        .limit(PERFILES_POR_PAGINA)
      if (ultimo) consulta = consulta.gt("username", ultimo)
      const { data: perfiles, error } = await consulta
      if (error) throw error

      // Se avanza hasta una página vacía y no hasta una "incompleta": el
      // servidor puede tener configurado un tope menor al que se pide.
      const siguiente = (perfiles?.at(-1) as { username?: string } | undefined)?.username
      if (!siguiente || siguiente === ultimo) break
      ultimo = siguiente

      for (const fila of perfiles ?? []) {
        const { username, is_suspended: suspendido } = fila as { username?: string; is_suspended?: boolean }
        if (!username || vistos.has(username) || suspendido === true) continue
        vistos.add(username)

        dinamicas.push({
          url: `${SITE_URL}/${username}`,
          changeFrequency: "weekly",
          priority: 0.8,
        })
      }
    }
    if (vistos.size >= MAXIMO_PERFILES) {
      logWarn("sitemap", "se alcanzó el tope de perfiles; hace falta dividir el sitemap", { total: vistos.size })
    }
  } catch (error) {
    // Un sitemap parcial es mucho mejor que un 500: se sirven las rutas
    // estáticas y los perfiles que sí se pudieron leer.
    logError("sitemap", "no se pudieron listar todos los perfiles", error, { total: vistos.size })
  }

  // Aparte: que falten las canciones no debe quitar los perfiles, ni al revés.
  try {
    const { data, error } = await createServerSupabase().from("music_feed")
      .select("id, profiles!inner(is_suspended)").eq("profiles.is_suspended", false)
      .order("created_at", { ascending: false }).limit(CANCIONES_EN_SITEMAP)
    if (error) throw error
    for (const fila of data ?? []) dinamicas.push({ url: `${SITE_URL}${songPath(fila.id)}`, changeFrequency: "monthly", priority: 0.6 })
  } catch (error) {
    logError("sitemap", "no se pudieron listar las canciones", error)
  }
  return [...estaticas, ...dinamicas]
}
