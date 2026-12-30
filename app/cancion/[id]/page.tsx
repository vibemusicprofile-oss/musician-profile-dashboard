import { cache } from "react"
import type { Metadata } from "next"
import Link from "@/components/link"
import { notFound } from "next/navigation"
import { ArrowLeft } from "lucide-react"
import { JsonLd } from "@/components/json-ld"
import { Logo } from "@/components/logo"
import { SongActions, SongLyrics } from "@/components/musica/song-hero"
import { Cover, SongList } from "@/components/musica/song-list"
import { PublicPageUnavailable } from "@/components/profile/public-page-unavailable"
import { ReportDialog } from "@/components/report-dialog"
import { SITE_NAME } from "@/lib/site"
import { fetchSong, fetchSongsOf, formatCount, formatDuration, songPath } from "@/lib/songs"
import { songJsonLd } from "@/lib/structured-data"
import { createServerSupabase } from "@/lib/supabase-server"

type Props = { params: Promise<{ id: string }> }

// Metadatos y página comparten la misma lectura.
const load = cache(async (id: string) => {
  try { return await fetchSong(createServerSupabase(), id) } catch { return "unavailable" as const }
})

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = await load((await params).id)
  if (!found || found === "unavailable") return { title: `Canción — ${SITE_NAME}`, robots: { index: false, follow: false } }
  const { song } = found
  const title = `${song.title} — ${song.artist}`
  const description = `Escucha «${song.title}» de ${song.artist} completa en ${SITE_NAME}.`
  const url = songPath(song.id)
  return {
    title, description,
    alternates: { canonical: url },
    openGraph: { type: "music.song", title, description, url, siteName: SITE_NAME, locale: "es_PE", images: song.cover ? [{ url: song.cover, alt: title }] : undefined },
    twitter: { card: song.cover ? "summary_large_image" : "summary", title, description, images: song.cover ? [song.cover] : undefined },
  }
}

export default async function CancionPage({ params }: Props) {
  const found = await load((await params).id)
  if (found === "unavailable") return <PublicPageUnavailable what="esta canción" />
  if (!found) notFound()
  const { song, lyrics } = found
  // Sin las demás canciones, la página sigue siendo útil.
  const more = (await fetchSongsOf(createServerSupabase(), song.profileId, 11).catch(() => [])).filter(other => other.id !== song.id).slice(0, 10)
  const details = [song.plays > 0 && `${formatCount(song.plays)} ${song.plays === 1 ? "escucha" : "escuchas"}`, formatDuration(song.seconds)].filter(Boolean)

  return (
    <main className="mx-auto min-h-dvh w-full max-w-4xl px-4 py-5 text-foreground sm:px-6">
      <JsonLd data={songJsonLd(song)} />
      <header className="flex items-center justify-between gap-4">
        <Logo />
        <Link href="/musica" className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-medium hover:underline focus-visible:outline-2 focus-visible:outline-primary">
          <ArrowLeft aria-hidden="true" className="size-4" /> Más música
        </Link>
      </header>
      <article className="mt-8 flex flex-col gap-6 sm:flex-row sm:items-end">
        <Cover src={song.cover} className="aspect-square w-full max-w-64 rounded-2xl border border-border shadow-xl max-sm:mx-auto" />
        <div className="min-w-0 space-y-4">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-balance break-words sm:text-4xl">{song.title}</h1>
            <Link href={`/${encodeURIComponent(song.username)}`} className="mt-1 inline-flex min-h-11 items-center rounded-lg text-lg font-medium underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-primary">{song.artist}</Link>
            {details.length > 0 && <p className="text-sm text-muted-foreground">{details.join(" · ")}</p>}
          </div>
          <SongActions song={song} more={more} />
        </div>
      </article>
      <div className="mt-10 space-y-10 pb-16">
        <SongLyrics key={song.id} song={song} initial={lyrics} />
        {more.length > 0 && <section aria-labelledby="mas">
          <h2 id="mas" className="text-lg font-semibold">Más de {song.artist}</h2>
          <SongList songs={more} />
        </section>}
        <footer className="flex justify-center"><ReportDialog profileId={song.profileId} targetType="pista" targetId={song.id} /></footer>
      </div>
    </main>
  )
}
