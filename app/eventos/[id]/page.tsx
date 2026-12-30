import type { Metadata } from "next"
import Link from "@/components/link"
import { notFound } from "next/navigation"
import { cache } from "react"
import { ArrowLeft } from "lucide-react"
import { EventoDetalle } from "@/components/eventos/evento-detalle"
import { JsonLd } from "@/components/json-ld"
import { Logo } from "@/components/logo"
import { esIdEvento, eventoJsonLd, leerEventoPorId, textoFechaHora, textoLugar, type Evento } from "@/lib/eventos"
import { logWarn } from "@/lib/log"
import { SITE_NAME } from "@/lib/site"
import { createServerSupabase } from "@/lib/supabase-server"

type Props = { params: Promise<{ id: string }> }

/**
 * undefined = Supabase no respondió; null = no existe o el visitante no lo ve.
 * `cache`: metadatos y página comparten una sola lectura por petición.
 */
const cargar = cache(async (id: string): Promise<Evento | null | undefined> => {
  try {
    return await leerEventoPorId(createServerSupabase(), id)
  } catch {
    logWarn("/eventos/[id]", "Evento no disponible", { resultado: "error" })
    return undefined
  }
})

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params
  const e = esIdEvento(id) ? await cargar(id) : null
  if (!e) return { title: `Evento — ${SITE_NAME}`, robots: { index: false, follow: true } }
  const titulo = `${e.titulo} — ${e.autor.nombre} — ${SITE_NAME}`
  const descripcion = `${textoFechaHora(e.iniciaAt, e.zona)} · ${textoLugar(e)}${e.descripcion ? `. ${e.descripcion}` : ""}`.slice(0, 160)
  return {
    title: titulo,
    description: descripcion,
    alternates: { canonical: `/eventos/${e.id}` },
    openGraph: { type: "website", title: titulo, description: descripcion, url: `/eventos/${e.id}`, siteName: SITE_NAME, locale: "es_PE" },
  }
}

export default async function EventoPage({ params }: Props) {
  const { id } = await params
  if (!esIdEvento(id)) notFound()
  const e = await cargar(id)

  return (
    <main className="mx-auto min-h-dvh w-full max-w-5xl px-4 py-5 text-foreground sm:px-6">
      <header className="flex items-center justify-between gap-4">
        <Logo />
        <Link href="/eventos" className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-medium hover:underline focus-visible:outline-2 focus-visible:outline-primary">
          <ArrowLeft aria-hidden="true" className="size-4" /> Toda la agenda
        </Link>
      </header>
      {e ? <>
        <JsonLd data={eventoJsonLd(e)} />
        <EventoDetalle evento={e} />
      </> : (
        <div role={e === undefined ? "alert" : undefined} className="mx-auto mt-12 max-w-sm text-center">
          <h1 className="font-display text-xl font-bold">{e === undefined ? "No pudimos cargar el evento" : "Este evento no está disponible"}</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {e === undefined ? "Revisa tu conexión e inténtalo otra vez." : "Puede que el artista lo haya borrado o que el enlace no sea correcto."}
          </p>
          <Link href="/eventos" className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-foreground px-5 text-sm font-semibold text-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">Ver próximos eventos</Link>
        </div>
      )}
    </main>
  )
}
