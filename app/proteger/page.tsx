import type { Metadata } from "next"
import Link from "@/components/link"
import { ArrowLeft, ArrowUpRight, FileSignature, Fingerprint, Landmark, Radio } from "lucide-react"
import { Logo } from "@/components/logo"
import { SplitSheetForm } from "@/components/proteger/split-sheet-form"
import { SITE_NAME } from "@/lib/site"

const TITULO = `Protege tu música — ${SITE_NAME}`
const DESCRIPCION = "Registra la huella de tus canciones, acuerda porcentajes con tus coautores y conoce los trámites oficiales en Perú."

export const metadata: Metadata = {
  title: TITULO, description: DESCRIPCION, alternates: { canonical: "/proteger" },
  openGraph: { type: "website", title: TITULO, description: DESCRIPCION, url: "/proteger", siteName: SITE_NAME, locale: "es_PE" },
}

const ENLACE = "inline-flex min-h-11 items-center gap-1 text-sm font-semibold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-primary"

function Externo({ href, children }: { href: string; children: React.ReactNode }) {
  return <a href={href} target="_blank" rel="noopener noreferrer" className={ENLACE}>{children}<ArrowUpRight aria-hidden="true" className="size-4" /><span className="sr-only"> (abre en otra pestaña)</span></a>
}

// Sólo enlaces oficiales y sin montos ni plazos: cambian con cada TUPA y aquí
// quedarían desactualizados sin que nadie lo note.
export default function ProtegerPage() {
  return <main className="mx-auto min-h-dvh w-full max-w-4xl px-4 py-5 text-foreground sm:px-6">
    <header className="flex items-center justify-between gap-4">
      <Logo />
      <Link href="/" className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-medium hover:underline"><ArrowLeft aria-hidden="true" className="size-4" /> Volver a escuchar</Link>
    </header>
    <h1 className="mt-10 font-display text-3xl font-bold tracking-tight sm:text-4xl">Protege tu música</h1>
    <p className="mt-3 max-w-2xl leading-relaxed text-muted-foreground">Tus derechos nacen cuando creas la obra. Lo que sigue te ayuda a demostrar qué hiciste, cuándo y con quién.</p>

    <ol className="mt-10 grid gap-4 sm:grid-cols-2">
      <li className="rounded-3xl border border-border bg-card p-6">
        <Fingerprint aria-hidden="true" className="size-6 text-primary" />
        <h2 className="mt-3 text-lg font-semibold">1. Registra la huella</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{SITE_NAME} calcula la huella de tu archivo y la anota con fecha en un registro que no se puede reescribir. Cualquiera puede comprobarla.</p>
        <div className="mt-2 flex flex-wrap gap-x-5"><Link href="/perfil/legal" className={ENLACE}>Registrar una canción</Link><Link href="/verificar" className={ENLACE}>Verificar un archivo</Link></div>
      </li>
      <li className="rounded-3xl border border-border bg-card p-6">
        <FileSignature aria-hidden="true" className="size-6 text-primary" />
        <h2 className="mt-3 text-lg font-semibold">2. Acuerda los porcentajes</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Si la hiciste con alguien, firmen quién hizo qué antes de publicarla. Después es mucho más difícil ponerse de acuerdo.</p>
        <a href="#reparto" className={`${ENLACE} mt-2`}>Preparar la hoja de reparto</a>
      </li>
      <li className="rounded-3xl border border-border bg-card p-6">
        <Landmark aria-hidden="true" className="size-6 text-primary" />
        <h2 className="mt-3 text-lg font-semibold">3. Regístrala en Indecopi</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Es la prueba oficial en Perú. Se puede pedir en línea o en persona. Revisa el costo y los formatos vigentes antes de pagar.</p>
        <div className="mt-2 flex flex-wrap gap-x-5"><Externo href="https://www.gob.pe/83358-registrar-una-obra-en-el-indecopi">Ver el trámite</Externo><Externo href="https://www.gob.pe/institucion/indecopi/colecciones/6604-formatos-tupa-derechos-de-autor">Formatos</Externo></div>
      </li>
      <li className="rounded-3xl border border-border bg-card p-6">
        <Radio aria-hidden="true" className="size-6 text-primary" />
        <h2 className="mt-3 text-lg font-semibold">4. Prepárala para cobrar</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">El código ISRC identifica tu grabación; pregunta primero a tu distribuidora, que suele asignarlo. APDAYC gestiona los derechos de autores y compositores que se afilian.</p>
        <div className="mt-2 flex flex-wrap gap-x-5"><Externo href="https://isrc.ifpi.org/en/contact/national-agency-contacts">Agencias ISRC</Externo><Externo href="https://apdayc.org.pe/">APDAYC</Externo></div>
      </li>
    </ol>

    <section id="reparto" aria-labelledby="reparto-titulo" className="mt-14 scroll-mt-6">
      <h2 id="reparto-titulo" className="font-display text-2xl font-bold tracking-tight">Hoja de reparto</h2>
      <p className="mb-5 mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">Anota a cada persona, su aporte y su porcentaje. Descarga el PDF, impriman una copia para cada quien y fírmenla.</p>
      <SplitSheetForm />
    </section>
    <p className="my-10 text-xs leading-relaxed text-muted-foreground">Esta página es informativa y no reemplaza la asesoría de un abogado. {SITE_NAME} no está afiliada a Indecopi, APDAYC ni a las agencias ISRC.</p>
  </main>
}
