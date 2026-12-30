import Link from "@/components/link"
import { CalendarClock, MapPin, Users, Wallet } from "lucide-react"
import { etiquetaModalidad, etiquetaTipo, textoFecha, textoPago, type Convocatoria } from "@/lib/convocatorias"
import { roleLabel } from "@/lib/musician-roles"

// Sin hooks: la usan el listado del servidor y el del cliente.

export function ConvocatoriaCard({ convocatoria: c }: { convocatoria: Convocatoria }) {
  return (
    <li className="vimbral-layer vimbral-surface relative flex flex-col gap-3 rounded-2xl border border-border bg-card/50 p-4 focus-within:outline-2 focus-within:outline-primary">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-full bg-secondary px-2.5 py-0.5 font-semibold">{etiquetaTipo(c.tipo)}</span>
        <span className="rounded-full border border-border px-2.5 py-0.5">{etiquetaModalidad(c.modalidad)}</span>
      </div>
      <h3 className="text-base font-semibold leading-snug">
        {/* El enlace cubre la tarjeta entera; el foco se ve en el borde. */}
        <Link href={`/convocatorias/${c.id}`} className="after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none">
          {c.titulo}
        </Link>
      </h3>
      <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
        {c.autor.esGrupo && <Users role="img" aria-label="Grupo musical" className="size-4 shrink-0" />}
        <span className="truncate">{c.autor.nombre}</span>
      </p>
      <p className="line-clamp-3 whitespace-pre-line text-sm leading-relaxed">{c.descripcion}</p>
      {c.roles.length > 0 && (
        <ul aria-label="Roles que busca" className="flex flex-wrap gap-1.5 text-xs">
          {c.roles.map(rol => <li key={rol} className="rounded-full border border-border px-2.5 py-0.5">{roleLabel(rol)}</li>)}
        </ul>
      )}
      <dl className="mt-auto grid gap-1 text-xs text-muted-foreground">
        <div className="flex items-center gap-1.5"><dt className="sr-only">Pago</dt><Wallet aria-hidden="true" className="size-3.5 shrink-0" /><dd>{textoPago(c)}</dd></div>
        {c.ciudad && <div className="flex items-center gap-1.5"><dt className="sr-only">Ciudad</dt><MapPin aria-hidden="true" className="size-3.5 shrink-0" /><dd className="truncate">{c.ciudad}</dd></div>}
        {c.fechaLimite && <div className="flex items-center gap-1.5"><dt className="sr-only">Fecha límite</dt><CalendarClock aria-hidden="true" className="size-3.5 shrink-0" /><dd>Hasta el {textoFecha(c.fechaLimite)}</dd></div>}
      </dl>
    </li>
  )
}
