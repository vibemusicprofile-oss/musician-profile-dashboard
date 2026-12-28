import { supabase } from "@/lib/supabase"

// Aviso de mensaje nuevo por un canal privado de Supabase Realtime (0084).
//
// El canal sólo dice «hay algo nuevo»: el contenido se vuelve a pedir por las RPC
// de siempre. La base decide quién escucha; aquí no hay ninguna comprobación de
// seguridad. Apagado o caído, los mensajes siguen llegando por la consulta
// periódica, así que ningún fallo de este archivo se muestra a la persona.

/** Es del BUILD. Activarla sólo tras los pasos de docs/mensajes-en-vivo.md. */
const enabled = () => process.env.NEXT_PUBLIC_MENSAJES_EN_VIVO === "true"

export function listenForMessages(onSignal: () => void): () => void {
  if (!enabled()) return () => {}
  let active = true
  let channel: ReturnType<typeof supabase.channel> | null = null
  async function join() {
    const { data } = await supabase.auth.getSession()
    if (!active || !data.session) return
    // Sin el token, Realtime evaluaría el canal como visitante y lo rechazaría.
    await supabase.realtime.setAuth()
    if (!active) return
    channel = supabase.channel(`mensajes:${data.session.user.id}`, { config: { private: true } })
      .on("broadcast", { event: "nuevo" }, () => { if (active) onSignal() })
      .subscribe()
  }
  join().catch(() => {})
  return () => {
    active = false
    if (channel) void supabase.removeChannel(channel)
  }
}
