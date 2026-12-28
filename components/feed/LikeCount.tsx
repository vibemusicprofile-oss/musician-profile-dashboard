"use client"

const compact = new Intl.NumberFormat("es-PE", { notation: "compact" })

/** Total de me gusta. En cero no se muestra: no hay nada que contar todavía. */
export function LikeCount({ total, className = "" }: { total: number; className?: string }) {
  if (total < 1) return null
  return <span className={`text-xs font-semibold tabular-nums text-foreground ${className}`}>
    {compact.format(total)}<span className="sr-only"> me gusta</span>
  </span>
}
