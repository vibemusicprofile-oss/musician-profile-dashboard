"use client"

import { useEffect, useState } from "react"
import Link from "@/components/link"
import { CalendarDays } from "lucide-react"
import { Cover } from "@/components/musica/song-list"
import { fetchNews, markNewsSeen, type NewsItem } from "@/lib/news"
import { NOTIFICATIONS_CHANGED } from "@/lib/use-notification-count"

const when = (item: NewsItem) => {
  if (!item.event) return "Canción nueva"
  try {
    const date = new Intl.DateTimeFormat("es-PE", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: item.event.zone }).format(new Date(item.event.startsAt))
    return [date, item.event.place].filter(Boolean).join(" · ")
  } catch { return item.event.place || "Concierto nuevo" }
}

/** Canciones y conciertos nuevos de quienes sigues. Verlos aquí los marca como vistos. */
export function NewsFeed() {
  const [news, setNews] = useState<NewsItem[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [round, setRound] = useState(0)
  useEffect(() => {
    let active = true
    fetchNews().then(items => {
      if (!active) return
      setNews(items)
      setFailed(false)
      // La marca «Nueva» se queda hasta salir; la campana se actualiza ya.
      if (items.some(item => item.isNew)) void markNewsSeen().then(() => window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED))).catch(() => {})
    }).catch(() => { if (active) setFailed(true) })
    return () => { active = false }
  }, [round])

  if (failed) return <p role="alert" className="text-sm">No pudimos cargar las novedades de quienes sigues. <button type="button" onClick={() => setRound(value => value + 1)} className="min-h-11 underline">Reintentar</button></p>
  if (!news?.length) return null
  return <section aria-labelledby="novedades" className="space-y-3">
    <h2 id="novedades" className="text-lg font-semibold">Novedades de quienes sigues</h2>
    <ul className="grid gap-2 sm:grid-cols-2">
      {news.map(item => <li key={`${item.kind}-${item.id}`}>
        <Link href={item.href} className="flex items-center gap-3 rounded-xl border border-border bg-card p-3 hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary">
          {item.kind === "cancion" ? <Cover src={item.image} className="size-12 shrink-0 rounded-lg" />
            : <span className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-muted"><CalendarDays aria-hidden="true" className="size-5" /></span>}
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold">{item.title}</span>
            <span className="block truncate text-xs text-muted-foreground">{item.author} · {when(item)}</span>
          </span>
          {item.isNew && <span className="shrink-0 rounded-full border border-primary px-2 py-0.5 text-xs font-semibold">Nueva</span>}
        </Link>
      </li>)}
    </ul>
  </section>
}
