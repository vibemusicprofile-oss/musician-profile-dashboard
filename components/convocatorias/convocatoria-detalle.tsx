import Link from "@/components/link"
import { CalendarClock, MapPin, Users, Wallet } from "lucide-react"
import { etiquetaModalidad, etiquetaTipo, textoFecha, textoPago, type Convocatoria } from "@/lib/convocatorias"
import { roleLabel } from "@/lib/musician-roles"

// Sin hooks: la renderiza el servidor (visitante) y el cliente (autor o
// postulante que ve una convocatoria ya cerrada).

export function ConvocatoriaDetalle({ convocatoria: c, children }: { convocatoria: Convocatoria; children?: React.ReactNode }) {
  const publicada = new Date(c.creadaAt)
  return (
    <article aria-labelledby="convocatoria-titulo" className="mt-8 grid gap-8 pb-16 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-full bg-secondary px-2.5 py-0.5 font-semibold">{etiquetaTipo(c.tipo)}</span>
          <span className="rounded-full border border-border px-2.5 py-0.5">{etiquetaModalidad(c.modalidad)}</span>
          {c.estado === "cerrada" && <span className="rounded-full bg-foreground px-2.5 py-0.5 font-semibold text-background">Cerrada</span>}
        </div>
        <h1 id="convocatoria-titulo" className="mt-3 font-display text-2xl font-bold tracking-tight sm:text-3xl">{c.titulo}</h1>
        <p className="mt-2 flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
          {c.autor.esGrupo && <Users role="img" aria-label="Grupo musical" className="size-4 shrink-0" />}
          <span>Publicada por</span>
          <Link href={`/${c.autor.username}`} className="inline-flex min-h-11 items-center font-semibold text-foreground underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-primary">
            {c.autor.nombre}
          </Link>
          {!Number.isNaN(publicada.getTime()) && <span>· <time dateTime={c.creadaAt}>{new Intl.DateTimeFormat("es-PE", { dateStyle: "long", timeZone: "America/Lima" }).format(publicada)}</time></span>}
        </p>
        <h2 className="mt-6 text-base font-semibold">Descripción</h2>
        <p className="mt-2 whitespace-pre-line text-sm leading-relaxed">{c.descripcion}</p>
        {c.roles.length > 0 && <>
          <h2 className="mt-6 text-base font-semibold">Roles que busca</h2>
          <ul className="mt-2 flex flex-wrap gap-1.5 text-sm">
            {c.roles.map(rol => <li key={rol} className="rounded-full border border-border px-3 py-1">{roleLabel(rol)}</li>)}
          </ul>
        </>}
      </div>
      <aside aria-label="Condiciones y postulación" className="space-y-4">
        <dl className="vimbral-layer vimbral-surface grid gap-3 rounded-2xl border border-border bg-card/50 p-4 text-sm">
          <div className="flex items-start gap-2"><Wallet aria-hidden="true" className="mt-0.5 size-4 shrink-0" /><div><dt className="text-xs text-muted-foreground">Pago</dt><dd className="font-semibold">{textoPago(c)}</dd></div></div>
          <div className="flex items-start gap-2"><MapPin aria-hidden="true" className="mt-0.5 size-4 shrink-0" /><div><dt className="text-xs text-muted-foreground">Lugar</dt><dd>{c.ciudad ? `${c.ciudad} · ${etiquetaModalidad(c.modalidad)}` : etiquetaModalidad(c.modalidad)}</dd></div></div>
          <div className="flex items-start gap-2"><CalendarClock aria-hidden="true" className="mt-0.5 size-4 shrink-0" /><div><dt className="text-xs text-muted-foreground">Fecha límite</dt><dd>{c.fechaLimite ? textoFecha(c.fechaLimite) : "Sin fecha límite"}</dd></div></div>
        </dl>
        {children}
      </aside>
    </article>
  )
}
