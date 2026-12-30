import type { Metadata } from "next"
import Image from "next/image"
import Link from "@/components/link"
import { notFound, redirect } from "next/navigation"
import { ExternalLink } from "lucide-react"
import { JsonLd } from "@/components/json-ld"
import { PublicPageUnavailable } from "@/components/profile/public-page-unavailable"
import { TrackButton } from "@/components/profile/track-button"
import { SOCIAL_PLATFORM_LABELS } from "@/lib/blocks"
import { publicPressKit } from "@/lib/public-presentation"
import { hasReleasePage } from "@/lib/recordings"
import { safeUrlOrNull } from "@/lib/safe-url"
import { SITE_NAME } from "@/lib/site"
import { releaseJsonLd } from "@/lib/structured-data"
import { fetchPublicProfilePage } from "@/lib/supabase-server"

// Ficha de un lanzamiento: un enlace para compartir con todas sus plataformas.
// No cuenta clics: medirlos requiere decidir antes qué se guarda y cuánto
// tiempo.

export const revalidate = 300

type Props = { params: Promise<{ username: string; id: string }> }

async function cargar({ params }: Props) {
  const { username, id } = await params
  const resultado = await fetchPublicProfilePage(username)
  if (resultado.estado !== "ok") return { resultado, id }
  const kit = publicPressKit(resultado.datos)
  return { resultado, id, kit, release: kit.releases.find(item => item.id === id && hasReleasePage(item)) }
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { kit, release } = await cargar(props)
  if (!kit || !release) return { title: `Lanzamiento — ${SITE_NAME}`, robots: { index: false, follow: false } }
  const title = `${release.title} — ${kit.name}`
  const description = `Escucha «${release.title}» de ${kit.name} en tu plataforma favorita.`
  const url = `/${kit.username}/lanzamiento/${release.id}`
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { type: release.kind === "single" ? "music.song" : "music.album", title, description, url,
      siteName: SITE_NAME, locale: "es_PE", images: release.cover ? [{ url: release.cover, alt: title }] : undefined },
    twitter: { card: release.cover ? "summary_large_image" : "summary", title, description },
  }
}

export default async function LanzamientoPage(props: Props) {
  const { resultado, id, kit, release } = await cargar(props)
  if (resultado.estado === "redirigir") redirect(`/${resultado.username}/lanzamiento/${encodeURIComponent(id)}`)
  if (resultado.estado === "sin-servidor") return <PublicPageUnavailable what="este lanzamiento" />
  if (!kit || !release) notFound()

  const links = release.links.flatMap(link => {
    const href = safeUrlOrNull(link.href)
    return href ? [{ href, label: link.label || SOCIAL_PLATFORM_LABELS[link.platform] }] : []
  })

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-6 px-4 py-10 text-foreground">
      <JsonLd data={releaseJsonLd(kit, release)} />
      {release.cover && (
        <span className="relative mx-auto block aspect-square w-full max-w-xs overflow-hidden rounded-2xl border border-border shadow-xl">
          <Image src={release.cover} alt={`Portada de ${release.title}`} fill priority sizes="320px" unoptimized className="object-cover" />
        </span>
      )}
      <header className="text-center">
        <h1 className="font-display text-2xl font-bold tracking-tight text-balance">{release.title}</h1>
        <p className="mt-1">
          <Link href={`/${kit.username}`} className="inline-flex min-h-11 items-center rounded-lg px-2 font-medium underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-primary">
            {kit.name}
          </Link>
        </p>
        {(release.genre || release.year) && (
          <p className="text-sm text-muted-foreground">{[release.genre, release.year].filter(Boolean).join(" · ")}</p>
        )}
      </header>

      <nav aria-label="Plataformas">
        <ul className="space-y-3">
          {links.map((link, index) => (
            <li key={index}>
              <a href={link.href} target="_blank" rel="noopener noreferrer"
                className="flex min-h-14 items-center justify-between gap-3 rounded-2xl border border-border bg-card px-5 font-semibold hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary">
                {link.label} <ExternalLink aria-hidden="true" className="size-4 shrink-0" />
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <section aria-labelledby="pistas" className="space-y-2">
        <h2 id="pistas" className="text-base font-semibold">Escuchar en {SITE_NAME}</h2>
        <ol className="space-y-1">
          {release.tracks.map((track, index) => (
            <li key={track.recordingId ?? index} className="flex flex-wrap items-center gap-3">
              {track.audioUrl && <TrackButton url={track.audioUrl}
                metadata={{ title: track.title, artist: kit.name, album: release.kind === "album" ? release.title : undefined, artwork: release.cover }}
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-border hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary" />}
              <span className="min-w-0 flex-1 text-sm">
                {track.title}
                {track.isrc && <span className="block text-xs text-muted-foreground">ISRC {track.isrc}</span>}
              </span>
              {track.duration && <span className="text-sm tabular-nums text-muted-foreground">{track.duration}</span>}
            </li>
          ))}
        </ol>
      </section>

      {release.description && <p className="whitespace-pre-line text-sm leading-relaxed">{release.description}</p>}
    </main>
  )
}
