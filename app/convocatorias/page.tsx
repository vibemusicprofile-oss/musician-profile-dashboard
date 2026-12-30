import type { Metadata } from "next"
import Form from "next/form"
import Link from "@/components/link"
import { ArrowLeft, Plus, Search } from "lucide-react"
import { ExploreNav } from "@/components/explorar/explore-nav"
import { ResultadosConvocatorias } from "@/components/convocatorias/resultados"
import { Logo } from "@/components/logo"
import {
  MODALIDADES_CONVOCATORIA,
  PAGOS_CONVOCATORIA,
  TIPOS_CONVOCATORIA,
  buscarConvocatorias,
  hayFiltros,
  leerFiltros,
  type PaginaConvocatorias,
} from "@/lib/convocatorias"
import { logWarn } from "@/lib/log"
import { ROLE_FAMILIES, rolesOfFamily } from "@/lib/musician-roles"
import { SITE_NAME } from "@/lib/site"
import { createServerSupabase } from "@/lib/supabase-server"

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> }

const TITULO = `Convocatorias para músicos — ${SITE_NAME}`
const DESCRIPCION = "Encuentra bandas que buscan integrantes, sesiones, shows, clases, producción y colaboraciones."

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  return {
    title: TITULO,
    description: DESCRIPCION,
    alternates: { canonical: "/convocatorias" },
    openGraph: { type: "website", title: TITULO, description: DESCRIPCION, url: "/convocatorias", siteName: SITE_NAME, locale: "es_PE" },
    ...(hayFiltros(leerFiltros(await searchParams)) ? { robots: { index: false, follow: true } } : {}),
  }
}

const CAMPO = "min-h-11 w-full rounded-xl border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-primary"

export default async function ConvocatoriasPage({ searchParams }: Props) {
  const filtros = leerFiltros(await searchParams)
  let pagina: PaginaConvocatorias | null = null
  try {
    pagina = await buscarConvocatorias(createServerSupabase(), filtros)
  } catch {
    // Sin los filtros: son texto escrito por quien busca.
    logWarn("/convocatorias", "Convocatorias no disponibles", { resultado: "error" })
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
      <ExploreNav current="/convocatorias" />

      <div className="mt-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">Convocatorias</h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
            Bandas que buscan integrantes, sesiones, shows, clases y colaboraciones. Postula con tu perfil.
          </p>
        </div>
        <Link href="/perfil/convocatorias?nueva=1" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border px-4 text-sm font-semibold hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary">
          <Plus aria-hidden="true" className="size-4" /> Publicar convocatoria
        </Link>
      </div>

      <Form prefetch={false} key={clave} action="/convocatorias" role="search" aria-label="Convocatorias" className="mt-6 space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row">
          <label className="flex-1">
            <span className="sr-only">Qué buscas</span>
            <input type="search" name="q" defaultValue={filtros.q} maxLength={120} autoComplete="off"
              placeholder="Bajista, cumbia, grabación…" className={`${CAMPO} sm:min-h-12 sm:text-base`} />
          </label>
          <button type="submit" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-foreground px-6 text-sm font-semibold text-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
            <Search aria-hidden="true" className="size-4" /> Buscar
          </button>
        </div>
        <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 lg:grid-cols-5">
          <label className="grid min-w-0 gap-1.5 text-xs font-medium">
            <span>Tipo</span>
            <select name="tipo" defaultValue={filtros.tipo} className={CAMPO}>
              <option value="">Todos</option>
              {TIPOS_CONVOCATORIA.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
          </label>
          <label className="grid min-w-0 gap-1.5 text-xs font-medium">
            <span>Rol</span>
            <select name="rol" defaultValue={filtros.rol} className={CAMPO}>
              <option value="">Todos</option>
              {ROLE_FAMILIES.map(familia => <optgroup key={familia.id} label={familia.label}>
                <option value={familia.id}>{`Todo: ${familia.label}`}</option>
                {rolesOfFamily(familia.id).map(rol => <option key={rol.id} value={rol.id}>{rol.label}</option>)}
              </optgroup>)}
            </select>
          </label>
          <label className="grid min-w-0 gap-1.5 text-xs font-medium">
            <span>Ciudad o región</span>
            <input name="ciudad" defaultValue={filtros.ciudad} maxLength={80} autoComplete="address-level1" placeholder="Lima" className={CAMPO} />
          </label>
          <label className="grid min-w-0 gap-1.5 text-xs font-medium">
            <span>Modalidad</span>
            <select name="modalidad" defaultValue={filtros.modalidad} className={CAMPO}>
              <option value="">Todas</option>
              {MODALIDADES_CONVOCATORIA.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
            </select>
          </label>
          <label className="grid min-w-0 gap-1.5 text-xs font-medium">
            <span>Pago</span>
            <select name="pago" defaultValue={filtros.pago} className={CAMPO}>
              <option value="">Todos</option>
              {PAGOS_CONVOCATORIA.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
          </label>
        </div>
      </Form>

      <ResultadosConvocatorias key={`${clave}:${pagina ? "ok" : "error"}`} filtros={filtros} inicial={pagina} />
    </main>
  )
}
