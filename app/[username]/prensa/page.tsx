import type { Metadata } from "next"
import Image from "next/image"
import Link from "@/components/link"
import { notFound, redirect } from "next/navigation"
import type { ReactNode } from "react"
import { ArrowLeft, Download, Mail, MapPin } from "lucide-react"
import { CopyText, CreditsDownload } from "@/components/prensa/press-tools"
import { PublicPageUnavailable } from "@/components/profile/public-page-unavailable"
import { TrackButton } from "@/components/profile/track-button"
import { creditRows, isPressKitReady } from "@/lib/press-kit"
import { publicPressKit } from "@/lib/public-presentation"
import { hasReleasePage } from "@/lib/recordings"
import { SITE_NAME } from "@/lib/site"
import { fetchPublicProfilePage } from "@/lib/supabase-server"

// Kit de prensa. Se arma en cada visita con lo publicado en el perfil, así que
// hereda su suspensión, su caché y la aprobación de créditos.

export const revalidate = 300

type Props = { params: Promise<{ username: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const resultado = await fetchPublicProfilePage((await params).username)
  if (resultado.estado !== "ok") return { title: `Kit de prensa — ${SITE_NAME}`, robots: { index: false, follow: false } }
  const kit = publicPressKit(resultado.datos)
  const title = `Kit de prensa de ${kit.name} — ${SITE_NAME}`
  const description = kit.shortBio ?? `Música, créditos y contacto profesional de ${kit.name}.`
  const url = `/${kit.username}/prensa`
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { type: "profile", title, description, url, siteName: SITE_NAME, locale: "es_PE",
      images: kit.image ? [{ url: kit.image, alt: kit.name }] : undefined },
    twitter: { card: kit.image ? "summary_large_image" : "summary", title, description },
  }
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-4 border-t border-border py-8">
      <h2 className="font-display text-lg font-bold">{title}</h2>
      {children}
    </section>
  )
}

const ENLACE = "inline-flex min-h-11 items-center rounded-lg px-1 font-medium underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-primary"

export default async function PrensaPage({ params }: Props) {
  const { username } = await params
  const resultado = await fetchPublicProfilePage(username)
  if (resultado.estado === "redirigir") redirect(`/${resultado.username}/prensa`)
  if (resultado.estado === "no-encontrado") notFound()
  if (resultado.estado === "sin-servidor") return <PublicPageUnavailable what="el kit de prensa" />

  const kit = publicPressKit(resultado.datos)
  if (!isPressKitReady(kit)) notFound()
  const featured = kit.releases.find(release => release.kind === "single") ?? kit.releases[0]
  const track = featured?.tracks.find(item => item.audioUrl)
  const rows = creditRows(kit)

  return (
    <main className="mx-auto min-h-dvh w-full max-w-3xl px-4 py-5 text-foreground sm:px-6">
      <Link href={`/${kit.username}`} className={`gap-2 text-sm ${ENLACE}`}>
        <ArrowLeft aria-hidden="true" className="size-4" /> Ver el perfil completo
      </Link>

      <header className="flex flex-col gap-5 py-8 sm:flex-row sm:items-center">
        {kit.image && (
          <span className="relative size-28 shrink-0 overflow-hidden rounded-2xl border border-border sm:size-36">
            <Image src={kit.image} alt={`Retrato de ${kit.name}`} fill sizes="144px" unoptimized className="object-cover" />
          </span>
        )}
        <div className="min-w-0 space-y-2">
          <p className="text-sm text-muted-foreground">Kit de prensa</p>
          <h1 className="font-display text-3xl font-bold tracking-tight text-balance">{kit.name}</h1>
          {kit.tagline && <p className="text-sm">{kit.tagline}</p>}
          {kit.location && <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <MapPin aria-hidden="true" className="size-4" /> {kit.location}
          </p>}
          {kit.genres.length > 0 && <p className="text-sm text-muted-foreground">{kit.genres.join(" · ")}</p>}
          {kit.contact && (
            <a href={kit.contact.href} target="_blank" rel="noopener noreferrer"
              className="mt-2 inline-flex min-h-12 items-center gap-2 rounded-full bg-foreground px-6 text-sm font-semibold text-background hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
              <Mail aria-hidden="true" className="size-4" /> Contacto profesional
            </a>
          )}
        </div>
      </header>

      <Section title="Biografía breve">
        <p className="leading-relaxed">{kit.shortBio}</p>
        <CopyText text={kit.shortBio!} label="Copiar biografía breve" />
      </Section>

      {kit.longBio && kit.longBio !== kit.shortBio && (
        <Section title="Biografía completa">
          <p className="whitespace-pre-line leading-relaxed">{kit.longBio}</p>
          <CopyText text={kit.longBio} label="Copiar biografía completa" />
        </Section>
      )}

      {featured && track?.audioUrl && (
        <Section title="Música destacada">
          <div className="flex flex-wrap items-center gap-4">
            <TrackButton url={track.audioUrl}
              metadata={{ title: track.title, artist: kit.name, artwork: featured.cover }}
              className="inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-foreground text-background hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{track.title}</p>
              <p className="text-sm text-muted-foreground">
                {[featured.kind === "album" ? featured.title : null, featured.genre, featured.year].filter(Boolean).join(" · ")}
              </p>
            </div>
          </div>
        </Section>
      )}

      {kit.releases.some(hasReleasePage) && (
        <Section title="Lanzamientos">
          <ul>
            {kit.releases.filter(hasReleasePage).map(release => (
              <li key={release.id}><Link href={`/${kit.username}/lanzamiento/${release.id}`} className={ENLACE}>{release.title}</Link></li>
            ))}
          </ul>
        </Section>
      )}

      {kit.photos.length > 0 && (
        <Section title="Fotos para prensa">
          <p className="text-sm text-muted-foreground">El artista autorizó la descarga de estas fotos para publicaciones sobre su trabajo.</p>
          <ul className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2">
            {kit.photos.map((photo, index) => (
              <li key={photo.url} className="space-y-2">
                <span className="relative block aspect-[4/3] overflow-hidden rounded-xl border border-border bg-muted">
                  <Image src={photo.url} alt={photo.caption ?? `${kit.name}, foto de prensa ${index + 1}`} fill sizes="(max-width: 640px) 100vw, 360px" unoptimized className="object-contain" />
                </span>
                {photo.caption && <p className="text-sm text-muted-foreground">{photo.caption}</p>}
                <a href={photo.url} download aria-label={`Descargar foto ${index + 1}`} className={`gap-2 text-sm ${ENLACE}`}>
                  <Download aria-hidden="true" className="size-4" /> Descargar
                </a>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {rows.length > 0 && (
        <Section title="Créditos">
          {kit.credits.length > 0 && (
            <ul className="space-y-3">
              {kit.credits.map((credit, index) => (
                <li key={index}>
                  <p className="font-medium">{credit.title}</p>
                  <p className="text-sm text-muted-foreground">{[credit.artist, credit.role].filter(Boolean).join(" · ")}</p>
                </li>
              ))}
            </ul>
          )}
          <p className="text-sm text-muted-foreground">
            La descarga incluye las grabaciones propias y las colaboraciones. Los datos los declara el artista y no equivalen a un registro de derechos.
          </p>
          <CreditsDownload rows={rows} username={kit.username} />
        </Section>
      )}

      {kit.quotes.length > 0 && (
        <Section title="En los medios">
          <ul className="space-y-5">
            {kit.quotes.map((item, index) => (
              <li key={index}>
                <blockquote className="leading-relaxed">«{item.quote}»</blockquote>
                {item.source && (item.url
                  ? <a href={item.url} target="_blank" rel="noopener noreferrer" className={`text-sm ${ENLACE}`}>{item.source}</a>
                  : <p className="mt-1 text-sm text-muted-foreground">{item.source}</p>)}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {kit.awards.length > 0 && (
        <Section title="Reconocimientos">
          <ul className="space-y-2">
            {kit.awards.map((award, index) => (
              <li key={index}>{[award.title, award.org, award.year].filter(Boolean).join(" · ")}</li>
            ))}
          </ul>
        </Section>
      )}

      {kit.socials.length > 0 && (
        <Section title="Enlaces">
          <ul className="flex flex-wrap gap-x-5">
            {kit.socials.map((social, index) => (
              <li key={index}><a href={social.href} target="_blank" rel="noopener noreferrer" className={ENLACE}>{social.label}</a></li>
            ))}
          </ul>
        </Section>
      )}
    </main>
  )
}
