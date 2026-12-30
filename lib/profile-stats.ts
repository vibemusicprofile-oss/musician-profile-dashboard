import type { SupabaseClient } from "@supabase/supabase-js"
import { mediaUrl } from "@/lib/media-url"

// Estadísticas del artista (0086): totales por día, sin saber quién escuchó.

export const STATS_PERIODS = [7, 28, 90] as const
export type StatsPeriod = (typeof STATS_PERIODS)[number]
export type DayStat = { day: string; plays: number; visits: number }
export type SongStat = { id: string; title: string; cover?: string; plays: number; total: number; likes: number; inLists: number }
export type ProfileStats = {
  days: DayStat[]; plays: number; playsBefore: number; visits: number; visitsBefore: number
  followers: number; newFollowers: number; newLikes: number; songs: SongStat[]
}

const count = (value: unknown) => { const n = Number(value); return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0 }
const rows = (value: unknown) => (Array.isArray(value) ? value : []) as Record<string, unknown>[]

export function readStats(value: unknown): ProfileStats {
  if (!value || typeof value !== "object") throw new Error("Estadísticas incompletas.")
  const data = value as Record<string, unknown>
  const days = rows(data.dias).filter(row => /^\d{4}-\d{2}-\d{2}$/.test(String(row.dia)))
    .map(row => ({ day: String(row.dia), plays: count(row.escuchas), visits: count(row.visitas) }))
  if (days.length === 0) throw new Error("Estadísticas incompletas.")
  return {
    days,
    plays: days.reduce((sum, day) => sum + day.plays, 0), playsBefore: count(data.escuchas_antes),
    visits: days.reduce((sum, day) => sum + day.visits, 0), visitsBefore: count(data.visitas_antes),
    followers: count(data.seguidores), newFollowers: count(data.seguidores_nuevos), newLikes: count(data.me_gusta_nuevos),
    songs: rows(data.canciones).filter(row => typeof row.id === "string" && typeof row.title === "string").map(row => ({
      id: row.id as string, title: row.title as string, cover: typeof row.cover_image_url === "string" && row.cover_image_url ? mediaUrl(row.cover_image_url) : undefined,
      plays: count(row.escuchas), total: count(row.total), likes: count(row.me_gusta), inLists: count(row.en_listas),
    })),
  }
}

/** Comparación con el período anterior. Sin nada antes no hay porcentaje que dar. */
export function change(now: number, before: number): string {
  if (before === 0) return now === 0 ? "Sin actividad todavía" : "Sin datos del período anterior"
  const percent = Math.round(((now - before) / before) * 100)
  return percent === 0 ? "Igual que el período anterior" : `${Math.abs(percent)} % ${percent > 0 ? "más" : "menos"} que el período anterior`
}

/** Tope del eje: un número redondo por encima del máximo. */
export function niceMax(max: number): number {
  if (max <= 4) return 4
  const unit = 10 ** Math.floor(Math.log10(max))
  return [1, 2, 4, 5, 10].map(step => step * unit).find(top => top >= max) ?? max
}

export async function fetchStats(client: SupabaseClient, profileId: string, days: StatsPeriod, signal?: AbortSignal): Promise<ProfileStats> {
  const { data, error } = await client.rpc("estadisticas_perfil", { p_profile_id: profileId, p_dias: days })
    .abortSignal(signal ? AbortSignal.any([signal, AbortSignal.timeout(15_000)]) : AbortSignal.timeout(15_000))
  if (error) throw new Error("No se pudieron cargar las estadísticas.")
  return readStats(data)
}
