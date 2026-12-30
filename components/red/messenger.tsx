"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "@/components/link"
import { useSearchParams } from "next/navigation"
import { ArrowLeft, Ban, Send } from "lucide-react"
import { ReportDialog } from "@/components/report-dialog"
import { listenForMessages } from "@/lib/message-signal"
import { bloquearPerfil, desbloquearPerfil } from "@/lib/moderation"
import {
  MESSAGE_MAX, fetchConversations, fetchMessages, markConversationRead, mergeMessages, sendMessage,
  type Conversation, type Message,
} from "@/lib/social-network"
import { NOTIFICATIONS_CHANGED } from "@/lib/use-notification-count"
import { PROFILE_BLOCKS_CHANGED, useProfileBlocks } from "@/lib/use-profile-blocks"
import { resolveProfileByUsername } from "@/lib/username"

const POLL_MS = 20_000
const PAGE = 50
/** Con quién se habla: una conversación existente o alguien a quien todavía no se escribió. */
type Target = { profileId: string; username: string; name: string; conversationId: string | null }
const time = new Intl.DateTimeFormat("es-PE", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })

export function Messenger() {
  const requested = useSearchParams().get("con")
  const [conversations, setConversations] = useState<Conversation[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [target, setTarget] = useState<Target | null>(null)
  const [notice, setNotice] = useState("")
  const generation = useRef(0)

  const refresh = useCallback(async () => {
    const current = ++generation.current
    try {
      const next = await fetchConversations()
      if (current !== generation.current) return null
      setConversations(next)
      setFailed(false)
      return next
    } catch {
      if (current === generation.current) setFailed(true)
      return null
    }
  }, [])

  // Al volver a la pestaña y cada 20 s mientras se ve: sin gastar con ella oculta.
  // El aviso en vivo sólo adelanta esta misma consulta; si falla, queda el reloj.
  useEffect(() => {
    const counter = generation
    const visible = () => { if (!document.hidden) void refresh() }
    const timer = setInterval(visible, POLL_MS)
    const stopListening = listenForMessages(visible)
    document.addEventListener("visibilitychange", visible)
    return () => { counter.current += 1; clearInterval(timer); stopListening(); document.removeEventListener("visibilitychange", visible) }
  }, [refresh])

  useEffect(() => {
    let active = true
    async function open() {
      const list = await refresh()
      if (!active || !requested) return
      const known = list?.find(item => item.username === requested.toLowerCase())
      if (known) { setTarget({ ...known, conversationId: known.id }); return }
      const profile = await resolveProfileByUsername(requested).catch(() => null)
      if (!active) return
      if (profile && profile.profileType === "artist") {
        setTarget({ profileId: profile.id, username: profile.username, name: profile.displayName || profile.username, conversationId: null })
      } else setNotice("Ese perfil no está disponible para recibir mensajes.")
    }
    queueMicrotask(() => { if (active) void open() })
    return () => { active = false }
  }, [requested, refresh])

  const selected = target && (conversations?.find(item => item.id === target.conversationId || item.profileId === target.profileId) ?? null)
  return <div className="mx-auto w-full max-w-5xl p-4 sm:p-6">
    <h1 className="text-2xl font-bold">Mensajes</h1>
    {notice && <p role="alert" className="mt-3 text-sm">{notice}</p>}
    <div className="mt-5 grid h-[calc(100dvh-14rem)] min-h-96 overflow-hidden rounded-2xl border border-border bg-card md:grid-cols-[18rem_1fr]">
      <nav aria-label="Conversaciones" className={`${target ? "hidden md:block" : ""} overflow-y-auto border-border md:border-r`}>
        {failed && <p role="alert" className="p-4 text-sm">No pudimos cargar tus conversaciones. <button type="button" onClick={() => void refresh()} className="min-h-11 underline">Reintentar</button></p>}
        {!conversations && !failed && <p role="status" className="p-4 text-sm text-muted-foreground">Cargando conversaciones…</p>}
        {conversations?.length === 0 && <p className="p-4 text-sm leading-relaxed text-muted-foreground">Todavía no tienes conversaciones. Abre un perfil y toca «Mensaje», o <Link href="/explorar" className="font-semibold text-foreground underline">busca músicos</Link>.</p>}
        <ul>{conversations?.map(item => <li key={item.id}>
          <button type="button" aria-current={item.id === selected?.id ? "true" : undefined} onClick={() => setTarget({ ...item, conversationId: item.id })}
            className={`flex w-full items-center gap-3 border-b border-border/60 p-3 text-left hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary ${item.id === selected?.id ? "bg-accent" : ""}`}>
            <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/15 font-bold text-primary">{item.name.charAt(0).toUpperCase()}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{item.name}</span>
              <span className={`block truncate text-xs ${item.unread ? "font-semibold text-foreground" : "text-muted-foreground"}`}>{item.lastFromMe && "Tú: "}{item.lastBody}</span>
            </span>
            {item.unread > 0 && <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-bold text-primary-foreground">{item.unread}<span className="sr-only"> sin leer</span></span>}
          </button>
        </li>)}</ul>
      </nav>
      {target ? <Thread key={target.profileId} target={target} conversation={selected} onBack={() => setTarget(null)}
        onSent={conversationId => { setTarget({ ...target, conversationId }); void refresh() }} onRead={() => void refresh()} />
        : <p className="hidden items-center justify-center p-6 text-sm text-muted-foreground md:flex">Elige una conversación.</p>}
    </div>
  </div>
}

function Thread({ target, conversation, onBack, onSent, onRead }: {
  target: Target
  conversation: Conversation | null
  onBack: () => void
  onSent: (conversationId: string) => void
  onRead: () => void
}) {
  const conversationId = conversation?.id ?? target.conversationId
  const [messages, setMessages] = useState<Message[]>([])
  const [status, setStatus] = useState<"loading" | "ready" | "error">(conversationId ? "loading" : "ready")
  const [older, setOlder] = useState(false)
  const [draft, setDraft] = useState("")
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState("")
  const [blocking, setBlocking] = useState(false)
  const blocks = useProfileBlocks()
  const blocked = blocks.blockedIds.has(target.profileId)
  const lock = useRef(false)
  const list = useRef<HTMLDivElement>(null)
  const read = useRef(0)
  const mounted = useRef(true)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])

  // Se vuelve a consultar cuando la lista avisa de actividad en esta conversación.
  const signal = conversation?.lastAt ?? ""
  useEffect(() => {
    if (!conversationId) return
    let active = true
    fetchMessages(conversationId).then(async next => {
      if (!active) return
      setMessages(previous => mergeMessages(previous, next))
      setOlder(previous => previous || next.length === PAGE)
      setStatus("ready")
      const last = next.at(-1)?.id ?? 0
      if (last > read.current && next.some(message => !message.fromMe)) {
        await markConversationRead(conversationId, last)
        if (!active) return
        read.current = last
        window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED))
        onRead()
      }
    }).catch(() => { if (active) setStatus(previous => previous === "ready" ? previous : "error") })
    return () => { active = false }
    // `onRead` cambia en cada render del padre; no debe repetir la consulta.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId, signal])

  const last = messages.at(-1)?.id
  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight }) }, [last])

  async function loadOlder() {
    if (!conversationId || lock.current) return
    lock.current = true
    try {
      const next = await fetchMessages(conversationId, messages[0]?.id)
      setMessages(previous => mergeMessages(next, previous))
      setOlder(next.length === PAGE)
    } catch { setError("No pudimos cargar los mensajes anteriores.") } finally { lock.current = false }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (lock.current || !draft.trim()) return
    lock.current = true
    setBusy(true)
    setError("")
    try {
      const sent = await sendMessage(target.profileId, draft)
      if (!mounted.current) return
      setMessages(previous => mergeMessages(previous, [sent.message]))
      setDraft("")
      onSent(sent.conversationId)
    } catch (reason) {
      // El texto se conserva para poder reintentarlo.
      if (mounted.current) setError(reason instanceof Error ? reason.message : "No pudimos enviar el mensaje.")
    } finally {
      lock.current = false
      if (mounted.current) setBusy(false)
    }
  }

  // Quien fue bloqueado no recibe aviso ni ve ningún cambio en su pantalla.
  async function toggleBlock() {
    if (lock.current || !blocks.ready) return
    if (!window.confirm(blocked
      ? `¿Desbloquear a ${target.name}? Podrán volver a escribirse. No se recupera el seguimiento que había.`
      : `¿Bloquear a ${target.name}? No podrán escribirse, seguirse ni recomendarse, y dejarás de ver su contenido en tu feed. No le avisaremos.`)) return
    lock.current = true
    setBlocking(true)
    setError("")
    setNotice("")
    try {
      await (blocked ? desbloquearPerfil : bloquearPerfil)(target.profileId)
      if (mounted.current) setNotice(blocked ? `Desbloqueaste a ${target.name}.` : `Bloqueaste a ${target.name}.`)
    } catch (reason) {
      if (mounted.current) setError(reason instanceof Error ? reason.message : "No pudimos confirmar el cambio.")
    } finally {
      // También tras un fallo: se vuelve a leer la lista real antes de reintentar.
      window.dispatchEvent(new Event(PROFILE_BLOCKS_CHANGED))
      lock.current = false
      if (mounted.current) setBlocking(false)
    }
  }

  const closed = conversation ? !conversation.available : false
  return <section aria-label={`Conversación con ${target.name}`} className="flex min-h-0 flex-col">
    <header className="flex items-center gap-2 border-b border-border px-3 py-2">
      <button type="button" aria-label="Volver a las conversaciones" onClick={onBack} className="flex size-11 items-center justify-center rounded-full hover:bg-accent md:hidden"><ArrowLeft aria-hidden="true" className="size-5" /></button>
      <Link href={`/${encodeURIComponent(target.username)}`} className="flex min-h-11 min-w-0 items-center px-2 text-sm font-semibold [overflow-wrap:anywhere] hover:underline">{target.name}</Link>
      <button type="button" aria-label={`${blocked ? "Desbloquear" : "Bloquear"} a ${target.name}`} disabled={blocking || !blocks.ready} onClick={() => void toggleBlock()}
        className="ml-auto inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50">
        <Ban aria-hidden="true" className="size-4" />{blocked ? "Desbloquear" : "Bloquear"}
      </button>
    </header>
    <div ref={list} role="log" aria-label="Mensajes" tabIndex={0} className="min-h-0 flex-1 space-y-2 overflow-y-auto p-4 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary">
      {older && <button type="button" onClick={() => void loadOlder()} className="mx-auto block min-h-11 text-xs underline">Ver anteriores</button>}
      {status === "loading" && <p role="status" className="text-sm text-muted-foreground">Cargando…</p>}
      {status === "error" && <p role="alert" className="text-sm">No pudimos cargar esta conversación. Vuelve a abrirla para reintentar.</p>}
      {status === "ready" && messages.length === 0 && <p className="text-sm text-muted-foreground">Preséntate y cuenta qué necesitas. Puedes enviar hasta tres mensajes antes de que te respondan.</p>}
      {messages.map(message => <div key={message.id} className={`flex ${message.fromMe ? "justify-end" : "justify-start"}`}>
        <div className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-sm ${message.fromMe ? "bg-primary text-primary-foreground" : "bg-accent"}`}>
          <span className="sr-only">{message.fromMe ? "Tú" : target.name}: </span>
          <p className="whitespace-pre-line break-words">{message.body}</p>
          <time dateTime={message.createdAt} className="mt-1 block text-right text-[10px]">{time.format(new Date(message.createdAt))}</time>
        </div>
        {!message.fromMe && <ReportDialog profileId={target.profileId} targetType="mensaje" targetId={String(message.id)}
          etiqueta={`Reportar mensaje: ${message.body.slice(0, 60)}`} className="ml-1 min-h-11 shrink-0 px-2" />}
      </div>)}
    </div>
    {error && <p role="alert" className="px-4 pb-2 text-sm">{error}</p>}
    <p role="status" className={notice ? "px-4 pb-2 text-sm" : "sr-only"}>{notice}</p>
    {blocked ? <p className="border-t border-border p-4 text-sm text-muted-foreground">Bloqueaste a esta persona: no pueden escribirse. Puedes seguir leyendo y reportando lo que ya te envió.</p>
      : closed ? <p className="border-t border-border p-4 text-sm text-muted-foreground">Ya no puedes escribir en esta conversación.</p>
      : <form onSubmit={submit} className="flex items-end gap-2 border-t border-border p-3">
        <label htmlFor="message-body" className="sr-only">Escribe un mensaje</label>
        <textarea id="message-body" rows={1} maxLength={MESSAGE_MAX} disabled={busy} value={draft} placeholder="Escribe un mensaje"
          onChange={event => setDraft(event.target.value)}
          onKeyDown={event => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); event.currentTarget.form?.requestSubmit() } }}
          className="max-h-32 min-h-11 flex-1 resize-none rounded-2xl border border-input bg-background px-4 py-2.5 text-sm [field-sizing:content] focus-visible:outline-2 focus-visible:outline-primary" />
        <button type="submit" aria-label="Enviar" disabled={busy || !draft.trim()} className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground disabled:opacity-50"><Send aria-hidden="true" className="size-4" /></button>
      </form>}
  </section>
}
