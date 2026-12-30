"use client"

import { useEffect, useState } from "react"
import Link from "@/components/link"
import { DailyChart } from "@/components/estadisticas/daily-chart"
import { Cover } from "@/components/musica/song-list"
import { useMisPerfiles } from "@/lib/convocatorias-sesion"
import { STATS_PERIODS, change, fetchStats, type ProfileStats, type StatsPeriod } from "@/lib/profile-stats"
import { songPath } from "@/lib/songs"
import { supabase } from "@/lib/supabase"

const number = new Intl.NumberFormat("es-PE")
const CHOICE = "min-h-11 rounded-full border border-border px-4 text-sm font-semibold hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary aria-pressed:border-foreground aria-pressed:bg-foreground aria-pressed:text-background"

export function StatsPanel() {
  const mine = useMisPerfiles()
  // Primero el perfil personal; después, los grupos.
  const profiles = mine.estado === "lista" ? [...mine.perfiles].sort((a, b) => Number(a.esGrupo) - Number(b.esGrupo)) : []
  const [selected, setSelected] = useState<string | null>(null)
  const [period, setPeriod] = useState<StatsPeriod>(28)
  const [metric, setMetric] = useState<"plays" | "visits">("plays")
  const [retry, setRetry] = useState(0)
  const [result, setResult] = useState<{ key: string; stats: ProfileStats | null } | null>(null)
  const profileId = selected ?? profiles[0]?.id
  const key = `${profileId}:${period}:${retry}`

  useEffect(() => {
    if (!profileId) return
    const control = new AbortController()
    fetchStats(supabase, profileId, period, control.signal)
      .then(stats => { if (!control.signal.aborted) setResult({ key, stats }) })
      .catch(() => { if (!control.signal.aborted) setResult({ key, stats: null }) })
    return () => control.abort()
  }, [profileId, period, key])

  const current = result?.key === key ? result : null
  // Al cambiar de período se conserva lo anterior a la vista hasta tener lo nuevo.
  const stats = current ? current.stats : result?.key.startsWith(`${profileId}:`) ? result.stats : null
  const tiles = stats && [
    { id: "plays" as const, label: "Escuchas", value: stats.plays, note: change(stats.plays, stats.playsBefore) },
    { id: "visits" as const, label: "Visitas al perfil", value: stats.visits, note: change(stats.visits, stats.visitsBefore) },
  ]

  return <div className="mx-auto max-w-5xl space-y-8 p-4 sm:p-8">
    <header>
      <h1 className="text-2xl font-bold sm:text-3xl">Estadísticas</h1>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">Cuánto se escucha tu música y cuántas visitas recibe tu perfil. Contamos totales, nunca personas.</p>
    </header>
    <div className="flex flex-wrap items-center gap-2">
      {profiles.length > 1 && <label className="mr-2 text-sm"><span className="sr-only">Perfil</span>
        <select value={profileId} onChange={event => setSelected(event.target.value)} className="min-h-11 rounded-xl border border-input bg-background px-3 focus-visible:outline-2 focus-visible:outline-primary">
          {profiles.map(profile => <option key={profile.id} value={profile.id}>{profile.nombre}</option>)}
        </select></label>}
      <div role="group" aria-label="Período" className="flex gap-2">
        {STATS_PERIODS.map(days => <button key={days} type="button" aria-pressed={period === days} onClick={() => setPeriod(days)} className={CHOICE}>{days} días</button>)}
      </div>
    </div>

    {mine.estado === "error" && <div role="alert" className="rounded-xl border border-border bg-card p-4 text-sm"><p>No pudimos cargar tus perfiles.</p><button type="button" onClick={mine.recargar} className="mt-2 min-h-11 underline">Reintentar</button></div>}
    {mine.estado === "lista" && profiles.length === 0 && <p className="text-sm">Crea tu perfil para ver sus estadísticas. <Link href="/dashboard" className="underline underline-offset-4">Ir al editor</Link></p>}
    {current?.stats === null && <div role="alert" className="rounded-xl border border-border bg-card p-4 text-sm"><p>No pudimos cargar tus estadísticas.</p><button type="button" onClick={() => setRetry(value => value + 1)} className="mt-2 min-h-11 underline">Reintentar</button></div>}
    {!stats && !current && (mine.estado === "cargando" || profileId) && <p role="status" className="py-12 text-center text-sm text-muted-foreground">Cargando tus estadísticas…</p>}

    {stats && tiles && <div aria-busy={!current} className={`space-y-8 transition-opacity ${current ? "" : "opacity-60"}`}>
      <section aria-label="Resumen" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map(tile => <button key={tile.id} type="button" aria-pressed={metric === tile.id} onClick={() => setMetric(tile.id)}
          className="rounded-xl border border-border bg-card p-4 text-left hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary aria-pressed:border-primary">
          <span className="block text-sm text-muted-foreground">{tile.label}</span>
          <span className="mt-1 block text-3xl font-bold">{number.format(tile.value)}</span>
          <span className="mt-1 block text-xs text-muted-foreground">{tile.note}</span>
        </button>)}
        <div className="rounded-xl border border-border bg-card p-4"><p className="text-sm text-muted-foreground">Seguidores</p><p className="mt-1 text-3xl font-bold">{number.format(stats.followers)}</p><p className="mt-1 text-xs text-muted-foreground">{stats.newFollowers} en este período</p></div>
        <div className="rounded-xl border border-border bg-card p-4"><p className="text-sm text-muted-foreground">Me gusta nuevos</p><p className="mt-1 text-3xl font-bold">{number.format(stats.newLikes)}</p><p className="mt-1 text-xs text-muted-foreground">En tus canciones</p></div>
      </section>
      <section aria-labelledby="por-dia" className="rounded-xl border border-border bg-card p-4 sm:p-6">
        <h2 id="por-dia" className="mb-2 text-lg font-semibold">{metric === "plays" ? "Escuchas" : "Visitas al perfil"} por día</h2>
        <DailyChart key={`${metric}:${stats.days.length}`} label={metric === "plays" ? "Escuchas" : "Visitas"} days={stats.days.map(day => ({ day: day.day, value: day[metric] }))} />
      </section>
      <section aria-labelledby="por-cancion" className="space-y-3">
        <h2 id="por-cancion" className="text-lg font-semibold">Tus canciones</h2>
        {stats.songs.length === 0 ? <p className="text-sm text-muted-foreground">Publica una canción en tu perfil y aquí verás cómo le va. <Link href="/dashboard" className="underline underline-offset-4">Ir al editor</Link></p>
          : <div className="overflow-x-auto" tabIndex={0} role="group" aria-label="Tabla de canciones"><table className="w-full min-w-[32rem] text-left text-sm">
            <thead className="text-muted-foreground"><tr>
              <th scope="col" className="py-2 font-medium">Canción</th>
              {["Período", "Total", "Me gusta", "En listas"].map(title => <th key={title} scope="col" className="px-2 py-2 text-right font-medium">{title}</th>)}
            </tr></thead>
            <tbody>{stats.songs.map(song => <tr key={song.id} className="border-t border-border/60">
              <th scope="row" className="py-2 font-medium"><Link href={songPath(song.id)} className="flex min-h-11 items-center gap-3 rounded hover:underline focus-visible:outline-2 focus-visible:outline-primary"><Cover src={song.cover} className="size-10 shrink-0 rounded-md" /><span className="line-clamp-2">{song.title}</span></Link></th>
              {[song.plays, song.total, song.likes, song.inLists].map((value, index) => <td key={index} className="px-2 py-2 text-right tabular-nums">{number.format(value)}</td>)}
            </tr>)}</tbody>
          </table></div>}
      </section>
      <p className="text-xs leading-relaxed text-muted-foreground">Una escucha cuenta cuando alguien oye al menos 30 segundos, o la mitad si la canción es más corta. Repetirla suma recién a la media hora. No contamos lo que tú escuchas con tu sesión abierta, ni guardamos quién fue. El conteo empezó el 30 de diciembre de 2026.</p>
    </div>}
  </div>
}
