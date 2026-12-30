import { supabase } from "@/lib/supabase"
import { mediaUrl } from "@/lib/media-url"
import { songPath } from "@/lib/songs"

// Novedades de quienes sigue la cuenta (0089).

export type NewsItem = {
  kind: "cancion" | "evento"; id: string; title: string; author: string; image?: string
  href: string; at: string; isNew: boolean
  event?: { startsAt: string; zone: string; place: string }
}

export function readNews(value: unknown): NewsItem | null {
  if (!value || typeof value !== "object") return null
  const row = value as Record<string, unknown>
  if ((row.tipo !== "cancion" && row.tipo !== "evento") || typeof row.id !== "string" || typeof row.titulo !== "string"
    || typeof row.autor !== "string" || typeof row.fecha !== "string") return null
  const event = row.tipo === "evento"
  if (event && (typeof row.ocurre_at !== "string" || typeof row.zona !== "string")) return null
  const image = typeof row.imagen === "string" && row.imagen ? mediaUrl(row.imagen) : undefined
  return {
    kind: row.tipo, id: row.id, title: row.titulo, author: row.autor, at: row.fecha, isNew: row.nueva === true,
    image: image && /^(https:\/\/|\/api\/media\/)/.test(image) ? image : undefined,
    href: event ? `/eventos/${row.id}` : songPath(row.id),
    ...(event ? { event: { startsAt: row.ocurre_at as string, zone: row.zona as string, place: typeof row.lugar === "string" ? row.lugar : "" } } : {}),
  }
}

export async function fetchNews(): Promise<NewsItem[]> {
  const { data, error } = await supabase.rpc("mis_novedades").abortSignal(AbortSignal.timeout(15_000))
  if (error || !Array.isArray(data)) throw new Error("No se pudieron cargar las novedades.")
  return data.map(readNews).filter((item): item is NewsItem => item !== null)
}

export async function markNewsSeen(): Promise<void> {
  const { error } = await supabase.rpc("marcar_novedades_vistas").abortSignal(AbortSignal.timeout(15_000))
  if (error) throw new Error("No se pudieron marcar las novedades.")
}

/** Para la campana, con la sesión ya comprobada por quien llama. */
export async function fetchUnseenNews(accessToken: string): Promise<number> {
  const { data, error } = await supabase.rpc("mis_novedades_nuevas").setHeader("Authorization", `Bearer ${accessToken}`).abortSignal(AbortSignal.timeout(15_000))
  const total = Number(data)
  if (error || !Number.isInteger(total) || total < 0) throw new Error("No se pudo consultar cuántas novedades hay.")
  return total
}
