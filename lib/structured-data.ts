import type { PressKit } from "@/lib/press-kit"
import type { Release } from "@/lib/recordings"
import { SITE_URL } from "@/lib/site"
import { songPath, type Song } from "@/lib/songs"

// Datos estructurados (schema.org) con lo que el artista publicó. No se emite
// `Event`: hoy las fechas de conciertos no tienen página propia ni fecha
// exacta, y Google exige ambas.

const absoluta = (value: string) => new URL(value, SITE_URL).href
const enlacesWeb = (hrefs: string[]) => hrefs.filter(href => /^https?:/.test(href))

function grabacion(track: Release["tracks"][number]) {
  return {
    "@type": "MusicRecording",
    name: track.title,
    ...(track.isrc ? { isrcCode: track.isrc } : {}),
  }
}

export function songJsonLd(song: Song) {
  return {
    "@context": "https://schema.org",
    "@type": "MusicRecording",
    name: song.title,
    url: absoluta(songPath(song.id)),
    byArtist: { "@type": song.isGroup ? "MusicGroup" : "Person", name: song.artist, url: absoluta(`/${song.username}`) },
    ...(song.cover ? { image: absoluta(song.cover) } : {}),
    ...(song.seconds ? { duration: `PT${Math.floor(song.seconds / 60)}M${song.seconds % 60}S` } : {}),
  }
}

export function profileJsonLd(kit: PressKit) {
  const url = absoluta(`/${kit.username}`)
  const sameAs = enlacesWeb(kit.socials.map(social => social.href))
  return {
    "@context": "https://schema.org",
    "@type": "ProfilePage",
    url,
    mainEntity: {
      "@type": kit.isGroup ? "MusicGroup" : "Person",
      "@id": `${url}#artista`,
      name: kit.name,
      url,
      ...(kit.shortBio ? { description: kit.shortBio } : {}),
      ...(kit.image ? { image: absoluta(kit.image) } : {}),
      ...(sameAs.length > 0 ? { sameAs } : {}),
      // `genre` y `track` sólo existen en MusicGroup, no en Person.
      ...(kit.isGroup && kit.genres.length > 0 ? { genre: kit.genres } : {}),
      ...(kit.isGroup && kit.releases.length > 0
        ? { track: kit.releases.flatMap(release => release.tracks).slice(0, 20).map(grabacion) } : {}),
    },
  }
}

export function releaseJsonLd(kit: PressKit, release: Release) {
  const url = absoluta(`/${kit.username}/lanzamiento/${release.id}`)
  const comun = {
    "@context": "https://schema.org",
    name: release.title,
    url,
    byArtist: {
      "@type": kit.isGroup ? "MusicGroup" : "Person",
      "@id": `${absoluta(`/${kit.username}`)}#artista`,
      name: kit.name,
    },
    ...(release.cover ? { image: absoluta(release.cover) } : {}),
    ...(release.genre ? { genre: release.genre } : {}),
    ...(/^\d{4}$/.test(release.year ?? "") ? { datePublished: release.year } : {}),
  }
  return release.kind === "single"
    ? { ...comun, ...grabacion(release.tracks[0]) }
    : { ...comun, "@type": "MusicAlbum", numTracks: release.tracks.length, track: release.tracks.map(grabacion) }
}

/** JSON seguro dentro de un <script>: ningún texto del artista puede cerrarlo. */
export function serializeJsonLd(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c")
}
