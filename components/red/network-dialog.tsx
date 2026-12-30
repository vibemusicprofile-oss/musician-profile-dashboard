"use client"

import { useEffect, useRef, useState } from "react"
import Link from "@/components/link"
import { X } from "lucide-react"
import { roleLabels } from "@/components/red/role-labels"
import { fetchNetwork, type NetworkProfile } from "@/lib/social-network"

const PAGE = 30

/** Lista de seguidores o seguidos. `<dialog>` nativo: atrapa el foco y cierra con Escape. */
export function NetworkDialog({ profileId, kind, onClose }: { profileId: string; kind: "followers" | "following"; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [people, setPeople] = useState<NetworkProfile[]>([])
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading")
  const [more, setMore] = useState(false)
  const lock = useRef(false)
  const title = kind === "followers" ? "Seguidores" : "Siguiendo"

  async function load(after?: NetworkProfile) {
    if (lock.current) return
    lock.current = true
    setStatus("loading")
    try {
      const page = await fetchNetwork(profileId, kind, after)
      setPeople(previous => after ? [...previous, ...page] : page)
      setMore(page.length === PAGE)
      setStatus("ready")
    } catch {
      setStatus("error")
    } finally {
      lock.current = false
    }
  }

  const start = useRef(() => load())
  useEffect(() => {
    ref.current?.showModal()
    queueMicrotask(() => void start.current())
  }, [])

  return <dialog ref={ref} aria-labelledby="network-title" onClose={onClose}
    onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close() }}
    className="m-auto max-h-[80dvh] w-[min(28rem,calc(100vw-2rem))] rounded-2xl border border-border bg-card p-0 text-foreground shadow-2xl backdrop:bg-black/60">
    <div className="sticky top-0 flex items-center justify-between border-b border-border bg-card px-5 py-3">
      <h2 id="network-title" className="text-base font-semibold">{title}</h2>
      <button type="button" aria-label="Cerrar" onClick={() => ref.current?.close()} className="flex size-11 items-center justify-center rounded-full hover:bg-accent"><X aria-hidden="true" className="size-5" /></button>
    </div>
    <div className="p-3">
      <ul>
        {people.map(person => <li key={person.id}>
          <Link href={`/${encodeURIComponent(person.username)}`} className="flex min-h-14 items-center gap-3 rounded-xl px-2 py-2 hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary">
            <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/15 font-bold text-primary">{person.name.charAt(0).toUpperCase()}</span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold">{person.name}</span>
              <span className="block truncate text-xs text-muted-foreground">{person.isGroup ? "Grupo musical" : roleLabels(person.roles) || `@${person.username}`}</span>
            </span>
          </Link>
        </li>)}
      </ul>
      {status === "loading" && <p role="status" className="p-4 text-center text-sm text-muted-foreground">Cargando…</p>}
      {status === "ready" && people.length === 0 && <p className="p-4 text-center text-sm text-muted-foreground">Todavía no hay nadie aquí.</p>}
      {status === "error" && <p role="alert" className="p-4 text-center text-sm">No pudimos cargar la lista. <button type="button" onClick={() => void load(people.at(-1))} className="min-h-11 underline">Reintentar</button></p>}
      {status === "ready" && more && <button type="button" onClick={() => void load(people.at(-1))} className="min-h-11 w-full rounded-xl border border-border text-sm font-semibold">Ver más</button>}
    </div>
  </dialog>
}
