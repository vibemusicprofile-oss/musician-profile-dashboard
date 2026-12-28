import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { cache } from "react"
import { ArrowLeft } from "lucide-react"
import { ConvocatoriaDetalle } from "@/components/convocatorias/convocatoria-detalle"
import { DetalleConSesion } from "@/components/convocatorias/detalle-con-sesion"
import { Postular } from "@/components/convocatorias/postular"
import { JsonLd } from "@/components/json-ld"
import { Logo } from "@/components/logo"
import { ReportDialog } from "@/components/report-dialog"
import { esIdConvocatoria, etiquetaTipo, jobPostingJsonLd, leerConvocatoriaPorId, type Convocatoria } from "@/lib/convocatorias"
import { logWarn } from "@/lib/log"
import { SITE_NAME } from "@/lib/site"
import { createServerSupabase } from "@/lib/supabase-server"

type Props = { params: Promise<{ id: string }> }

/**
 * undefined = Supabase no respondió; null = el visitante no la puede ver.
 * `cache`: metadatos y página comparten una sola lectura por petición.
 */
const cargar = cache(async (id: string): Promise<Convocatoria | null | undefined> => {
  try {
    return await leerConvocatoriaPorId(createServerSupabase(), id)
  } catch {
    logWarn("/convocatorias/[id]", "Convocatoria no disponible", { resultado: "error" })
    return undefined
  }
})

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params
  const c = esIdConvocatoria(id) ? await cargar(id) : null
  if (!c) return { title: `Convocatoria — ${SITE_NAME}`, robots: { index: false, follow: true } }
  const titulo = `${c.titulo} — ${SITE_NAME}`
  const descripcion = `${etiquetaTipo(c.tipo)} · ${c.autor.nombre}. ${c.descripcion}`.slice(0, 160)
  return {
    title: titulo,
    description: descripcion,
    alternates: { canonical: `/convocatorias/${c.id}` },
    openGraph: { type: "website", title: titulo, description: descripcion, url: `/convocatorias/${c.id}`, siteName: SITE_NAME, locale: "es_PE" },
  }
}

export default async function ConvocatoriaPage({ params }: Props) {
  const { id } = await params
  if (!esIdConvocatoria(id)) notFound()
  const c = await cargar(id)
  const jsonLd = c ? jobPostingJsonLd(c) : null

  return (
    <main className="mx-auto min-h-dvh w-full max-w-5xl px-4 py-5 text-foreground sm:px-6">
      <header className="flex items-center justify-between gap-4">
        <Logo />
        <Link href="/convocatorias" className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-medium hover:underline focus-visible:outline-2 focus-visible:outline-primary">
          <ArrowLeft aria-hidden="true" className="size-4" /> Todas las convocatorias
        </Link>
      </header>
      {c ? <>
        {jsonLd && <JsonLd data={jsonLd} />}
        <ConvocatoriaDetalle convocatoria={c}><Postular convocatoria={c} /></ConvocatoriaDetalle>
        <footer className="mt-8 flex justify-center"><ReportDialog profileId={c.profileId} targetType="perfil" targetId={`convocatoria:${c.id}`} /></footer>
      </> : <DetalleConSesion id={id} />}
    </main>
  )
}
