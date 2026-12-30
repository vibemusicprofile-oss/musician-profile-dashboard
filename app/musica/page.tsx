import type { Metadata } from "next"
import Form from "next/form"
import Link from "@/components/link"
import { ArrowLeft, Search } from "lucide-react"
import { ExploreNav } from "@/components/explorar/explore-nav"
import { Logo } from "@/components/logo"
import { SongResults } from "@/components/musica/song-results"
import { logWarn } from "@/lib/log"
import { SITE_NAME } from "@/lib/site"
import { searchSongs, type SongOrder, type SongPage } from "@/lib/songs"
import { createServerSupabase } from "@/lib/supabase-server"

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> }

const TITLE = `Música de artistas independientes — ${SITE_NAME}`
const DESCRIPTION = "Escucha completas las canciones que publican los artistas, busca por título o nombre y arma tus listas."

async function readFilters({ searchParams }: Props): Promise<{ query: string; order: SongOrder }> {
  const { q, orden } = await searchParams
  return { query: (typeof q === "string" ? q : "").trim().slice(0, 120), order: orden === "populares" ? "populares" : "recientes" }
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { query } = await readFilters(props)
  return {
    title: TITLE,
    description: DESCRIPTION,
    alternates: { canonical: "/musica" },
    openGraph: { type: "website", title: TITLE, description: DESCRIPTION, url: "/musica", siteName: SITE_NAME, locale: "es_PE" },
    ...(query ? { robots: { index: false, follow: true } } : {}),
  }
}

export default async function MusicaPage(props: Props) {
  const { query, order } = await readFilters(props)
  let initial: SongPage | null = null
  try {
    initial = await searchSongs(createServerSupabase(), query, order)
  } catch {
    // Sin la búsqueda: es texto escrito por quien visita.
    logWarn("/musica", "Canciones no disponibles", { resultado: "error" })
  }
  const orders = [["recientes", "Lo más nuevo"], ["populares", "Lo más escuchado"]] as const

  return (
    <main className="mx-auto min-h-dvh w-full max-w-4xl px-4 py-5 text-foreground sm:px-6">
      <header className="flex items-center justify-between gap-4">
        <Logo />
        <Link href="/" className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-medium hover:underline focus-visible:outline-2 focus-visible:outline-primary">
          <ArrowLeft aria-hidden="true" className="size-4" /> Volver al feed
        </Link>
      </header>
      <ExploreNav current="/musica" />
      <h1 className="mt-6 font-display text-2xl font-bold tracking-tight sm:text-3xl">Música</h1>
      <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">Canciones completas, subidas por los propios artistas.</p>
      <Form prefetch={false} key={query} action="/musica" role="search" aria-label="Canciones" className="mt-6 flex gap-2">
        {order === "populares" && <input type="hidden" name="orden" value="populares" />}
        <label className="min-w-0 flex-1">
          <span className="sr-only">Título o artista</span>
          <input type="search" name="q" defaultValue={query} maxLength={120} autoComplete="off" placeholder="Título o artista…"
            className="min-h-12 w-full rounded-xl border border-input bg-background px-3 text-base focus-visible:outline-2 focus-visible:outline-primary" />
        </label>
        <button type="submit" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-foreground px-5 text-sm font-semibold text-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
          <Search aria-hidden="true" className="size-4" /> Buscar
        </button>
      </Form>
      <nav aria-label="Orden" className="mt-4 flex flex-wrap gap-x-4">
        {orders.map(([id, label]) => (
          <Link key={id} aria-current={id === order ? "true" : undefined}
            href={{ pathname: "/musica", query: { ...(query ? { q: query } : {}), ...(id === "populares" ? { orden: id } : {}) } }}
            className="inline-flex min-h-11 items-center border-b-2 border-transparent text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary aria-[current=true]:border-primary aria-[current=true]:text-foreground">
            {label}
          </Link>
        ))}
      </nav>
      <SongResults key={`${order}:${query}:${initial ? "ok" : "error"}`} query={query} order={order} initial={initial} />
    </main>
  )
}
