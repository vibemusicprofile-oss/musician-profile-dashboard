import type { RealtimeChannel } from "@supabase/supabase-js"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { clienteAnonimo, crearUsuario, limpiarUsuarios, type UsuarioDePrueba } from "./helpers"

// La conexión WebSocket real de 0084, con el mismo canal que usa lib/message-signal.ts.
// Necesita el servicio Realtime; sin él se omite (la pila normal de pruebas no lo levanta).
const realtimeActivo = () => fetch(`${process.env.SUPABASE_TEST_URL}/realtime/v1/api/tenants/realtime-dev/health`, { signal: AbortSignal.timeout(4000) })
  .then(r => ![404, 502, 503].includes(r.status)).catch(() => false)

describe("aviso de mensajes en vivo", () => {
  let activo = false
  let ana: UsuarioDePrueba, beto: UsuarioDePrueba, caro: UsuarioDePrueba
  const conexiones: ReturnType<typeof clienteAnonimo>[] = []
  beforeAll(async () => {
    activo = await realtimeActivo()
    if (activo) [ana, beto, caro] = await Promise.all([crearUsuario(), crearUsuario(), crearUsuario()])
  })
  afterAll(async () => { await Promise.all(conexiones.map(c => c.removeAllChannels())); await limpiarUsuarios(ana, beto, caro) })

  async function escuchar(quien: UsuarioDePrueba | null, canalDe: UsuarioDePrueba) {
    const cliente = clienteAnonimo()
    conexiones.push(cliente)
    if (quien) await cliente.realtime.setAuth((await quien.auth.getSession()).data.session!.access_token)
    const recibidos: unknown[] = []
    let canal!: RealtimeChannel
    const estado = await new Promise<string>(resolve => {
      canal = cliente.channel(`mensajes:${canalDe.id}`, { config: { private: true } })
        .on("broadcast", { event: "nuevo" }, aviso => recibidos.push(aviso))
        .subscribe(valor => { if (valor !== "CLOSED") resolve(valor) })
    })
    return { estado, recibidos, canal }
  }

  it("avisa sólo a quien recibe, sin texto, y nadie más entra a su canal", async ({ skip }) => {
    skip(!activo, "sin servicio Realtime")
    const [propio, intrusa, visitante] = await Promise.all([escuchar(beto, beto), escuchar(caro, beto), escuchar(null, beto)])
    expect(propio.estado).toBe("SUBSCRIBED")
    expect(intrusa.estado).not.toBe("SUBSCRIBED")
    expect(visitante.estado).not.toBe("SUBSCRIBED")

    const { error } = await ana.supabase.rpc("send_message", { p_profile_id: beto.profileId, p_body: "texto secreto ficticio" })
    expect(error).toBeNull()
    await expect.poll(() => propio.recibidos.length, { timeout: 8000 }).toBe(1)
    expect(JSON.stringify(propio.recibidos)).not.toMatch(/secreto|ficticio/)
    expect(JSON.stringify(propio.recibidos)).not.toContain(ana.id)
    expect([...intrusa.recibidos, ...visitante.recibidos]).toEqual([])
  })

  it("nadie puede fabricar avisos desde el navegador", async ({ skip }) => {
    skip(!activo, "sin servicio Realtime")
    const { canal, recibidos } = await escuchar(beto, beto)
    await canal.send({ type: "broadcast", event: "nuevo", payload: { falso: true } })
    await new Promise(resolve => setTimeout(resolve, 1500))
    expect(JSON.stringify(recibidos)).not.toContain("falso")
  })
})
