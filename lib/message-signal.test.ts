import { afterEach, beforeEach, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({ getSession: vi.fn(), setAuth: vi.fn(), channel: vi.fn(), removeChannel: vi.fn() }))
vi.mock("@/lib/supabase", () => ({
  supabase: { auth: { getSession: mocks.getSession }, realtime: { setAuth: mocks.setAuth }, channel: mocks.channel, removeChannel: mocks.removeChannel },
}))
import { listenForMessages } from "./message-signal"

const settle = () => new Promise(resolve => setTimeout(resolve, 0))
let emit: () => void
beforeEach(() => {
  vi.resetAllMocks()
  const channel = { on: vi.fn((_type, _filter, callback) => { emit = callback; return channel }), subscribe: vi.fn(() => channel) }
  mocks.channel.mockReturnValue(channel)
  mocks.getSession.mockResolvedValue({ data: { session: { user: { id: "persona" } } } })
})
afterEach(() => vi.unstubAllEnvs())

it("apagado no consulta la sesión ni abre conexiones", async () => {
  vi.stubEnv("NEXT_PUBLIC_MENSAJES_EN_VIVO", "")
  listenForMessages(() => {})()
  await settle()
  expect(mocks.getSession).not.toHaveBeenCalled()
  expect(mocks.channel).not.toHaveBeenCalled()
})

it("encendido escucha sólo el canal privado propio, con el token puesto antes", async () => {
  vi.stubEnv("NEXT_PUBLIC_MENSAJES_EN_VIVO", "true")
  const onSignal = vi.fn()
  const stop = listenForMessages(onSignal)
  await settle()
  expect(mocks.channel).toHaveBeenCalledExactlyOnceWith("mensajes:persona", { config: { private: true } })
  expect(mocks.setAuth.mock.invocationCallOrder[0]).toBeLessThan(mocks.channel.mock.invocationCallOrder[0])
  emit()
  expect(onSignal).toHaveBeenCalledTimes(1)
  stop()
  emit()
  expect(onSignal).toHaveBeenCalledTimes(1)
  expect(mocks.removeChannel).toHaveBeenCalledTimes(1)
})

it("sin sesión, con Realtime caído o cerrado antes de tiempo no abre el canal ni lanza", async () => {
  vi.stubEnv("NEXT_PUBLIC_MENSAJES_EN_VIVO", "true")
  mocks.getSession.mockResolvedValueOnce({ data: { session: null } })
  listenForMessages(() => {})
  mocks.getSession.mockRejectedValueOnce(new Error("sin red"))
  listenForMessages(() => {})
  listenForMessages(() => {})()
  await settle()
  expect(mocks.channel).not.toHaveBeenCalled()
})
