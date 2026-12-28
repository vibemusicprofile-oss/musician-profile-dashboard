"use client"

import { Suspense } from "react"
import { useSearchParams } from "next/navigation"
import LayoutAdmin from "@/components/LayoutAdmin"
import { PanelConvocatorias } from "@/components/convocatorias/panel"

function Contenido() {
  const parametros = useSearchParams()
  return <PanelConvocatorias abrirNueva={parametros.get("nueva") === "1"} />
}

export default function ConvocatoriasPerfilPage() {
  return (
    <LayoutAdmin>
      <Suspense fallback={<p aria-busy="true" className="p-6 text-sm text-muted-foreground">Cargando…</p>}>
        <Contenido />
      </Suspense>
    </LayoutAdmin>
  )
}
