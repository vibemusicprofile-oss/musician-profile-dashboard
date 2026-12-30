import type { Metadata } from "next"
import Form from "next/form"
import Link from "@/components/link"
import { ArrowLeft, Plus, Search } from "lucide-react"
import { ExploreNav } from "@/components/explorar/explore-nav"
import { ResultadosEventos } from "@/components/eventos/resultados"
import { Logo } from "@/components/logo"
import { buscarEventos, hayFiltros, leerFiltros, type PaginaEventos } from "@/lib/eventos"
import { logWarn } from "@/lib/log"
import { SITE_NAME } from "@/lib/site"
import { createServerSupabase } from "@/lib/supabase-server"

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> }

const TITULO = `Agenda de conciertos — ${SITE_NAME}`
const DESCRIPCION = "Próximos conciertos y eventos de músicos y bandas: fecha, lugar y entradas."

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  return {
    title: TITULO,
    description: DESCRIPCION,
    alternates: { canonical: "/eventos" },
    openGraph: { type: "website", title: TITULO, description: DESCRIPCION, url: "/eventos", siteName: SITE_NAME, locale: "es_PE" },
    ...(hayFiltros(leerFiltros(await searchParams)) ? { robots: { index: false, follow: true } } : {}),
  }
}

const CAMPO = "min-h-11 w-full rounded-xl border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-primary"

export default async function EventosPage({ searchParams }: Props) {
  const filtros = leerFiltros(await searchParams)
  let pagina: PaginaEventos | null = null
  try {
    pagina = await buscarEventos(createServerSupabase(), filtros)
  } catch {
    // Sin los filtros: son texto escrito por quien busca.
    logWarn("/eventos", "Eventos no disponibles", { resultado: "error" })
  }
  const clave = JSON.stringify(filtros)

  return (
    <main className="mx-auto min-h-dvh w-full max-w-6xl px-4 py-5 text-foreground sm:px-6">
      <header className="flex items-center justify-between gap-4">
        <Logo />
        <Link href="/" className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-medium hover:underline focus-visible:outline-2 focus-visible:outline-primary">
          <ArrowLeft aria-hidden="true" className="size-4" /> Volver a escuchar
        </Link>
      </header>
      <ExploreNav current="/eventos" />

      <div className="mt-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">Eventos</h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
            Los próximos conciertos de músicos y bandas, con fecha, lugar y enlace de entradas.
          </p>
        </div>
        <Link href="/perfil/agenda?nuevo=1" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border px-4 text-sm font-semibold hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary">
          <Plus aria-hidden="true" className="size-4" /> Publicar un evento
        </Link>
      </div>

      <Form prefetch={false} key={clave} action="/eventos" role="search" aria-label="Eventos" className="mt-6 space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row">
          <label className="flex-1">
            <span className="sr-only">Qué buscas</span>
            <input type="search" name="q" defaultValue={filtros.q} maxLength={120} autoComplete="off"
              placeholder="Banda, lugar, festival…" className={`${CAMPO} sm:min-h-12 sm:text-base`} />
          </label>
          <button type="submit" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-foreground px-6 text-sm font-semibold text-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
            <Search aria-hidden="true" className="size-4" /> Buscar
          </button>
        </div>
        <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 lg:max-w-xl">
          <label className="grid min-w-0 gap-1.5 text-xs font-medium">
            <span>Ciudad o país</span>
            <input name="ciudad" defaultValue={filtros.ciudad} maxLength={80} autoComplete="address-level2" placeholder="Lima" className={CAMPO} />
          </label>
          <label className="grid min-w-0 gap-1.5 text-xs font-medium">
            <span>Desde el día</span>
            <input type="date" name="desde" defaultValue={filtros.desde} className={CAMPO} />
          </label>
        </div>
      </Form>

      <ResultadosEventos key={`${clave}:${pagina ? "ok" : "error"}`} filtros={filtros} inicial={pagina} />
    </main>
  )
}
