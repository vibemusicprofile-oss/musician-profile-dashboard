"use client"

import { useEffect, useState } from "react"
import Link from "@/components/link"
import { ConvocatoriaDetalle } from "@/components/convocatorias/convocatoria-detalle"
import { Postular } from "@/components/convocatorias/postular"
import { ReportDialog } from "@/components/report-dialog"
import { leerConvocatoriaPorId, type Convocatoria } from "@/lib/convocatorias"
import { supabase } from "@/lib/supabase"

// El servidor lee como visitante. Si no encontró la convocatoria, puede que
// esté cerrada y quien mira sea su autor o alguien que postuló: se vuelve a
// leer con la sesión del navegador, y la RLS decide.

type Estado = { tipo: "cargando" } | { tipo: "error" } | { tipo: "no-disponible" } | { tipo: "ok"; convocatoria: Convocatoria }

export function DetalleConSesion({ id }: { id: string }) {
  const [estado, setEstado] = useState<Estado>({ tipo: "cargando" })
  const [vuelta, setVuelta] = useState(0)
  useEffect(() => {
    let activo = true
    leerConvocatoriaPorId(supabase, id)
      .then(c => { if (activo) setEstado(c ? { tipo: "ok", convocatoria: c } : { tipo: "no-disponible" }) })
      .catch(() => { if (activo) setEstado({ tipo: "error" }) })
    return () => { activo = false }
  }, [id, vuelta])

  if (estado.tipo === "ok") {
    return <>
      <ConvocatoriaDetalle convocatoria={estado.convocatoria}><Postular convocatoria={estado.convocatoria} /></ConvocatoriaDetalle>
      <footer className="mt-8 flex justify-center"><ReportDialog profileId={estado.convocatoria.profileId} targetType="convocatoria" targetId={estado.convocatoria.id} /></footer>
    </>
  }
  if (estado.tipo === "cargando") return <p aria-busy="true" className="mt-12 text-center text-sm text-muted-foreground">Cargando convocatoria…</p>
  return (
    <div role={estado.tipo === "error" ? "alert" : undefined} className="mx-auto mt-12 max-w-sm text-center">
      <h1 className="font-display text-xl font-bold">{estado.tipo === "error" ? "No pudimos cargar la convocatoria" : "Esta convocatoria no está disponible"}</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {estado.tipo === "error" ? "Revisa tu conexión e inténtalo otra vez." : "Puede que se haya cerrado o que el enlace no sea correcto."}
      </p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        {estado.tipo === "error" && <button type="button" onClick={() => { setEstado({ tipo: "cargando" }); setVuelta(v => v + 1) }}
          className="min-h-11 rounded-xl border border-border px-5 text-sm font-semibold hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary">Reintentar</button>}
        <Link href="/convocatorias" className="inline-flex min-h-11 items-center rounded-xl bg-foreground px-5 text-sm font-semibold text-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">Ver convocatorias abiertas</Link>
      </div>
    </div>
  )
}
