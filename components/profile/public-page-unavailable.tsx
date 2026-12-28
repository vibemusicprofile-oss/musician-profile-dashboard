"use client"

import { useTransition } from "react"
import { useRouter } from "next/navigation"

/** Un corte de la base no es un 404: el contenido puede existir. */
export function PublicPageUnavailable({ what }: { what: string }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  return (
    <main className="flex min-h-dvh items-center justify-center px-6 text-center text-foreground">
      <div className="max-w-sm space-y-4" aria-busy={pending}>
        <h1 className="text-xl font-semibold">No pudimos cargar {what}</h1>
        <p role="alert" className="text-sm text-muted-foreground">Es un problema temporal de conexión. Vuelve a intentarlo.</p>
        <button type="button" disabled={pending} onClick={() => startTransition(() => router.refresh())}
          className="min-h-11 rounded-xl border border-border px-5 font-semibold hover:bg-accent disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-primary">
          {pending ? "Cargando…" : "Reintentar"}
        </button>
      </div>
    </main>
  )
}
