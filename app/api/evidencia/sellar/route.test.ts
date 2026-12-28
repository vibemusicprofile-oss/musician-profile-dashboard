import { afterEach, beforeEach, expect, it, vi } from "vitest"
const mock = vi.hoisted(() => ({ auth: vi.fn(), rpc: vi.fn() }))
vi.mock("@/lib/server-auth", () => ({ getAuthenticatedContext: mock.auth }))
vi.mock("@/lib/log", () => ({ idDePeticion: () => "local", logError: vi.fn(), logInfo: vi.fn(), logWarn: vi.fn() }))
import { GET, POST } from "./route"
import { parseOtsFile } from "@/lib/evidence-ots"

const ENTRY = "ab".repeat(32)
const post = (body: unknown) => new Request("http://localhost/api/evidencia/sellar", { method: "POST", body: JSON.stringify(body), headers: { "Content-Type": "application/json" } })
const calendario = () => new Response(new Uint8Array([0x08, 0x00, 0x83, 0xdf, 0xe3, 0x0d, 0x2e, 0xf9, 0x0c, 0x8e, 0x05, 0x04, 0x68, 0x74, 0x74, 0x70]))

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubEnv("OPENTIMESTAMPS_ENABLED", "true")
  mock.auth.mockResolvedValue({ user: { id: "ficticio" }, supabase: { rpc: mock.rpc } })
})
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })

it("apagado por defecto: no autentica ni sale a la red", async () => {
  vi.stubEnv("OPENTIMESTAMPS_ENABLED", "")
  const fetchSpy = vi.fn()
  vi.stubGlobal("fetch", fetchSpy)
  expect((await POST(post({ seq: 1, accion: "sellar" }))).status).toBe(404)
  expect((await GET(new Request("http://localhost/api/evidencia/sellar?seq=1"))).status).toBe(404)
  expect(mock.auth).not.toHaveBeenCalled()
  expect(fetchSpy).not.toHaveBeenCalled()
})

it("exige sesión y una solicitud acotada", async () => {
  mock.auth.mockResolvedValueOnce(null)
  expect((await POST(post({ seq: 1, accion: "sellar" }))).status).toBe(401)
  expect((await POST(post({ seq: -1, accion: "sellar" }))).status).toBe(400)
  expect((await POST(post({ seq: 1, accion: "borrar" }))).status).toBe(400)
})

it("respeta el límite y la propiedad que decide la base", async () => {
  mock.rpc.mockResolvedValueOnce({ data: [{ permitido: false, reintentar_en: 120 }], error: null })
  const limitada = await POST(post({ seq: 1, accion: "sellar" }))
  expect(limitada.status).toBe(429)
  expect(limitada.headers.get("Retry-After")).toBe("120")
  mock.rpc.mockResolvedValueOnce({ data: null, error: { code: "42501", message: "detalle interno" } })
  const ajena = await POST(post({ seq: 1, accion: "sellar" }))
  expect(ajena.status).toBe(404)
  expect(await ajena.text()).not.toContain("detalle interno")
})

it("sella enviando sólo el commitment de 32 bytes y guarda un .ots del entry_hash", async () => {
  mock.rpc.mockResolvedValueOnce({ data: [{ permitido: true, reintentar_en: 0, entry_hash: ENTRY, ots: null, confirmado: null }], error: null })
  mock.rpc.mockResolvedValueOnce({ data: null, error: null })
  const enviados: { url: string; body: Uint8Array }[] = []
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
    enviados.push({ url, body: new Uint8Array(init.body as Buffer) })
    expect(init.redirect).toBe("error")
    return calendario()
  }))
  const res = await POST(post({ seq: 5, accion: "sellar" }))
  expect(res.status).toBe(200)
  expect(await res.json()).toMatchObject({ seq: 5, estado: "pendiente", nuevo: true })
  expect(enviados).toHaveLength(4)
  expect(enviados.every(e => e.url.endsWith("/digest") && e.body.length === 32)).toBe(true)
  expect(enviados.some(e => Buffer.from(e.body).toString("hex").includes(ENTRY))).toBe(false)
  const [, args] = mock.rpc.mock.calls[1]
  expect(Buffer.from(parseOtsFile(Buffer.from(args.p_ots, "hex")).digest).toString("hex")).toBe(ENTRY)
})

it("si ningún calendario responde, no guarda nada", async () => {
  mock.rpc.mockResolvedValueOnce({ data: [{ permitido: true, entry_hash: ENTRY, ots: null }], error: null })
  vi.stubGlobal("fetch", vi.fn(async () => new Response("no", { status: 503 })))
  expect((await POST(post({ seq: 5, accion: "sellar" }))).status).toBe(502)
  expect(mock.rpc).toHaveBeenCalledTimes(1)
})
