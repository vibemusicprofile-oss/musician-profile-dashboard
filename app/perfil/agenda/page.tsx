"use client"

import { Suspense } from "react"
import { useSearchParams } from "next/navigation"
import LayoutAdmin from "@/components/LayoutAdmin"
import { PanelAgenda } from "@/components/eventos/panel"

function Contenido() {
  const parametros = useSearchParams()
  return <PanelAgenda abrirNuevo={parametros.get("nuevo") === "1"} />
}

export default function AgendaPerfilPage() {
  return (
    <LayoutAdmin>
      <Suspense fallback={<p aria-busy="true" className="p-6 text-sm text-muted-foreground">Cargando…</p>}>
        <Contenido />
      </Suspense>
    </LayoutAdmin>
  )
}
