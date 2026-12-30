import { cache } from "react"
import type { Metadata } from "next"
import Link from "@/components/link"
import { notFound } from "next/navigation"
import { ArrowLeft } from "lucide-react"
import { Logo } from "@/components/logo"
import { PlaylistView } from "@/components/musica/playlist-view"
import { SITE_NAME } from "@/lib/site"
import { UUID, fetchPlaylist, playlistPath } from "@/lib/songs"
import { createServerSupabase } from "@/lib/supabase-server"

type Props = { params: Promise<{ id: string }> }

// Sin sesión en el servidor: aquí sólo se ven las públicas.
const load = cache((id: string) => fetchPlaylist(createServerSupabase(), id).catch(() => null))

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const list = await load((await params).id)
  if (!list) return { title: `Lista — ${SITE_NAME}`, robots: { index: false, follow: false } }
  const title = `${list.name}${list.author ? ` — ${list.author.name}` : ""}`
  const description = list.description ?? `Una lista de ${list.songs.length} canciones para escuchar en ${SITE_NAME}.`
  const url = playlistPath(list.id)
  const cover = list.songs.find(song => song.cover)?.cover
  return {
    title, description, alternates: { canonical: url },
    openGraph: { type: "music.playlist", title, description, url, siteName: SITE_NAME, locale: "es_PE", images: cover ? [{ url: cover, alt: title }] : undefined },
    twitter: { card: cover ? "summary_large_image" : "summary", title, description },
    // Las listas son de personas: se comparten por enlace, no se ofrecen a los buscadores.
    robots: { index: false, follow: true },
  }
}

export default async function ListaPage({ params }: Props) {
  const { id } = await params
  if (!UUID.test(id)) notFound()
  const list = await load(id)
  return (
    <main className="mx-auto min-h-dvh w-full max-w-4xl px-4 py-5 text-foreground sm:px-6">
      <div className="flex items-center justify-between gap-4">
        <Logo />
        <Link href="/musica" className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-medium hover:underline focus-visible:outline-2 focus-visible:outline-primary">
          <ArrowLeft aria-hidden="true" className="size-4" /> Más música
        </Link>
      </div>
      <PlaylistView key={id} id={id} initial={list} />
    </main>
  )
}
