import { Suspense } from "react"
import LayoutAdmin from "@/components/LayoutAdmin"
import { Messenger } from "@/components/red/messenger"

export default function MensajesPage() {
  return <LayoutAdmin>
    <Suspense fallback={<p role="status" className="p-6 text-sm text-muted-foreground">Cargando mensajes…</p>}><Messenger /></Suspense>
  </LayoutAdmin>
}
