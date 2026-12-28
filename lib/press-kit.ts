import {
  CREDIT_ROLE_LABELS,
  SOCIAL_PLATFORM_LABELS,
  type Block,
  type CreditsData,
  type HeroData,
  type LegadoData,
} from "@/lib/blocks"
import { resolveContactChannel, type ResolvedContact } from "@/lib/contact-url"
import { listReleases, type Release } from "@/lib/recordings"
import { safeUrlOrNull } from "@/lib/safe-url"

// Kit de prensa: otra vista de lo que el artista YA publicó en su perfil. No
// guarda copias, así que no puede quedar desactualizado.

export type PressProfile = { username: string; displayName: string; bio: string; profileType: string }

export type PressKit = {
  username: string
  name: string
  isGroup: boolean
  location?: string
  tagline?: string
  image?: string
  shortBio?: string
  longBio?: string
  genres: string[]
  /** Sólo las fotos que el artista marcó como descargables. */
  photos: { url: string; caption?: string }[]
  releases: Release[]
  credits: { title: string; artist: string; role: string }[]
  quotes: { quote: string; source: string; url?: string }[]
  awards: { title: string; org: string; year: string }[]
  contact: ResolvedContact | null
  socials: { label: string; href: string }[]
}

const MAX_BIO_CORTA = 280

/** Corta en el final de una frase; si no hay, en una palabra. */
export function shortenBio(text: string, max = MAX_BIO_CORTA): string {
  const clean = text.replace(/\s+/g, " ").trim()
  if (clean.length <= max) return clean
  const slice = clean.slice(0, max)
  const sentence = /^.*[.!?…](?=\s|$)/.exec(slice)?.[0]
  if (sentence && sentence.length >= max / 3) return sentence
  const space = slice.lastIndexOf(" ", max - 2)
  return `${slice.slice(0, space > 0 ? space : max - 1).trimEnd()}…`
}

const opcional = (value: unknown) => typeof value === "string" && value.trim() ? value.trim() : undefined

export function buildPressKit(profile: PressProfile, blocks: Block[]): PressKit {
  const dataOf = <T,>(type: Block["type"]) => blocks.filter(block => block.type === type).map(block => block.data as T)
  const hero = dataOf<HeroData>("hero")[0]
  const legado = dataOf<LegadoData>("legado")
  const longBio = legado.map(data => opcional(data.bio)).find(Boolean)
  const shortBio = opcional(profile.bio) ?? longBio
  const contact = hero?.contactUrl ? resolveContactChannel(hero.contactUrl) : null
  const contactHref = contact ? safeUrlOrNull(contact.href) : null

  return {
    username: profile.username,
    name: opcional(hero?.name) ?? opcional(profile.displayName) ?? profile.username,
    isGroup: profile.profileType === "band",
    location: opcional(hero?.location),
    tagline: opcional(hero?.tagline),
    image: hero?.image && hero.image !== "/hero-banner.png" ? hero.image : undefined,
    shortBio: shortBio ? shortenBio(shortBio) : undefined,
    longBio,
    genres: [...new Set(legado.flatMap(data => data.genres.map(genre => genre.trim()).filter(Boolean)))],
    photos: legado.flatMap(data => data.gallery
      .filter(photo => photo.pressDownload === true && photo.url)
      .map(photo => ({ url: photo.url, caption: opcional(photo.caption) }))),
    releases: listReleases(blocks),
    // Las internas sin aceptar no son créditos, y las externas las declara
    // el propio artista. Los bloques llegan ya cotejados con las aprobaciones.
    credits: dataOf<CreditsData>("credits").flatMap(data => data.credits)
      .filter(credit => credit.status === "accepted" && credit.title.trim())
      .map(credit => ({ title: credit.title, artist: credit.mainArtist, role: CREDIT_ROLE_LABELS[credit.role] })),
    quotes: legado.flatMap(data => data.press).filter(item => item.quote.trim())
      .map(item => ({ quote: item.quote, source: item.source, url: safeUrlOrNull(item.url) ?? undefined })),
    awards: legado.flatMap(data => data.awards).filter(award => award.title.trim())
      .map(({ title, org, year }) => ({ title, org, year })),
    contact: contact && contactHref ? { channel: contact.channel, href: contactHref } : null,
    socials: (hero?.socials ?? []).flatMap(social => {
      const href = safeUrlOrNull(social.href)
      return href ? [{ label: social.label || SOCIAL_PLATFORM_LABELS[social.platform], href }] : []
    }),
  }
}

/** Una presentación y al menos algo que mostrar. Sin eso, el enlace no ayuda. */
export function isPressKitReady(kit: PressKit): boolean {
  return Boolean(kit.shortBio) &&
    [kit.releases, kit.credits, kit.photos, kit.quotes].some(section => section.length > 0)
}

export type CreditRow = {
  tipo: "grabacion_propia" | "colaboracion"
  titulo: string
  lanzamiento: string
  artista: string
  rol: string
  isrc: string
  id_grabacion: string
}

export function creditRows(kit: PressKit): CreditRow[] {
  return [
    ...kit.releases.flatMap(release => release.tracks.map((track): CreditRow => ({
      tipo: "grabacion_propia", titulo: track.title, lanzamiento: release.title, artista: kit.name,
      rol: "Artista principal", isrc: track.isrc ?? "", id_grabacion: track.recordingId ?? "",
    }))),
    ...kit.credits.map((credit): CreditRow => ({
      tipo: "colaboracion", titulo: credit.title, lanzamiento: "", artista: credit.artist,
      rol: credit.role, isrc: "", id_grabacion: "",
    })),
  ]
}

/**
 * CSV para hojas de cálculo. Un valor que empieza con =, +, -, @, tabulador o
 * retorno se ejecutaría como fórmula al abrirlo: se antepone un apóstrofo.
 */
export function creditsToCsv(rows: CreditRow[]): string {
  const columns: (keyof CreditRow)[] = ["tipo", "titulo", "lanzamiento", "artista", "rol", "isrc", "id_grabacion"]
  const cell = (value: string) => `"${(/^[=+\-@\t\r]/.test(value) ? `'${value}` : value).replace(/"/g, '""')}"`
  return [columns.join(","), ...rows.map(row => columns.map(column => cell(row[column])).join(","))].join("\r\n")
}
