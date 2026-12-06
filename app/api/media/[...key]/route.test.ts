import { beforeEach, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"
import { GET, HEAD } from "./route"

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), send: vi.fn(), configured: vi.fn(), getUser: vi.fn(), getSession: vi.fn() }))
vi.mock("@supabase/ssr", () => ({ createServerClient: () => ({ rpc: mocks.rpc, auth: { getUser: mocks.getUser, getSession: mocks.getSession } }) }))
vi.mock("@/lib/r2", () => ({ r2Client: { send: mocks.send }, R2_BUCKET_NAME: "private-fixture" }))
vi.mock("@/lib/r2-config", () => ({ subidasR2Configuradas: mocks.configured }))
vi.mock("@/lib/log", () => ({ logError: vi.fn() }))
const key = ["images", "00000000-0000-4000-8000-000000000001", "00000000-0000-4000-8000-000000000002.png"]
const context = { params: Promise.resolve({ key }) }
const request = (method = "GET", headers: Record<string, string> = {}) => new NextRequest(`http://localhost/api/media/${key.join("/")}`, { method, headers })
const object = () => ({ ContentType: "image/png", ContentLength: 4,
  Body: { transformToWebStream: () => new ReadableStream({ start(c) { c.enqueue(new Uint8Array([1, 2, 3, 4])); c.close() } }) } })

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://localhost:54421")
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-anon")
  mocks.configured.mockReturnValue(true)
  mocks.rpc.mockResolvedValue({ data: [{ content_type: "image/png", bytes: 4 }], error: null })
  mocks.send.mockImplementation(async () => object())
  mocks.getUser.mockResolvedValue({ data: { user: { id: "owner-id" } }, error: null })
  mocks.getSession.mockResolvedValue({ data: { session: { access_token: "owner-token" } }, error: null })
})
it("autoriza de nuevo el mismo enlace y no entrega objeto ni tamaño tras suspensión", async () => {
  const first = await GET(request(), context)
  expect(first.status).toBe(200)
  expect([...new Uint8Array(await first.arrayBuffer())]).toEqual([1, 2, 3, 4])
  expect(first.headers.get("cache-control")).toContain("no-store")
  expect(first.headers.get("cloudflare-cdn-cache-control")).toBe("no-store")
  expect(first.headers.has("location")).toBe(false)
  mocks.rpc.mockResolvedValue({ data: [], error: null })
  const second = await GET(request("GET", { "if-none-match": "previous", range: "bytes=0-1" }), context)
  expect(second.status).toBe(404)
  expect(second.headers.has("content-length")).toBe(false)
  expect(mocks.send).toHaveBeenCalledTimes(1)
})
it("HEAD también autoriza y no descarga el cuerpo", async () => {
  mocks.send.mockResolvedValue({ ContentType: "image/png", ContentLength: 4 })
  const response = await HEAD(request("HEAD", { range: "bytes=0-1" }), context)
  expect(response.status).toBe(200)
  expect(response.headers.get("content-length")).toBe("4")
  expect(await response.text()).toBe("")
  expect(mocks.send.mock.calls[0][0].constructor.name).toBe("HeadObjectCommand")
})
it("sirve un rango validado con 206 para poder avanzar audio/vídeo", async () => {
  mocks.send.mockResolvedValue({ ...object(), ContentLength: 2, ContentRange: "bytes 1-2/4",
    Body: { transformToWebStream: () => new ReadableStream({ start(c) { c.enqueue(new Uint8Array([2, 3])); c.close() } }) } })
  const response = await GET(request("GET", { range: "bytes=1-2" }), context)
  expect(response.status).toBe(206)
  expect(response.headers.get("content-range")).toBe("bytes 1-2/4")
  expect([...new Uint8Array(await response.arrayBuffer())]).toEqual([2, 3])
})
it("rechaza rangos fuera del objeto sin contactar almacenamiento", async () => {
  const response = await GET(request("GET", { range: "bytes=20-" }), context)
  expect(response.status).toBe(416)
  expect(mocks.send).not.toHaveBeenCalled()
})
it("no sirve HTML/SVG ni un objeto distinto al inventariado", async () => {
  mocks.rpc.mockResolvedValueOnce({ data: [{ content_type: "image/svg+xml", bytes: 4 }], error: null })
  expect((await GET(request(), context)).status).toBe(404)
  expect(mocks.send).not.toHaveBeenCalled()
  mocks.send.mockResolvedValueOnce({ ...object(), ContentType: "text/html" })
  expect((await GET(request(), context)).status).toBe(404)
})
it("falla cerrado y no expone errores de base ni almacenamiento", async () => {
  mocks.rpc.mockResolvedValueOnce({ data: null, error: { message: "private database detail" } })
  expect((await GET(request(), context)).status).toBe(503)
  expect(mocks.send).not.toHaveBeenCalled()
  mocks.send.mockRejectedValueOnce(new Error("private provider detail"))
  const response = await GET(request(), context)
  expect(response.status).toBe(503)
  expect(await response.text()).toBe("")
})

it("entrega un objeto histórico de Storage mediante endpoint authenticated y RLS", async () => {
  const historicalKey = ["storage", "assets", "audio", "obra antigua", "Toma (1).wav"]
  const url = `http://localhost/api/media/${historicalKey.map(encodeURIComponent).join("/")}`
  const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
    expect(init?.headers).toMatchObject({ Authorization: "Bearer owner-token", apikey: "test-anon" })
    return new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { "content-type": "audio/wav", "content-length": "3" } })
  })
  vi.stubGlobal("fetch", fetchMock)
  const response = await GET(new NextRequest(url), { params: Promise.resolve({ key: historicalKey }) })
  expect(response.status).toBe(200)
  expect([...new Uint8Array(await response.arrayBuffer())]).toEqual([1, 2, 3])
  expect(String(fetchMock.mock.calls[0][0])).toBe("http://localhost:54421/storage/v1/object/authenticated/assets/audio/obra%20antigua/Toma%20(1).wav")
  expect(mocks.rpc).not.toHaveBeenCalled()
})

it("preserva Range en GET histórico y no reenvía Range en HEAD", async () => {
  const historicalKey = ["storage", "assets", "audio", "obra.wav"]
  const rangedFetch = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
    if (init?.method === "HEAD") return new Response(null, { status: 200, headers: { "content-type": "audio/wav", "content-length": "4" } })
    expect(new Headers(init?.headers).get("range")).toBe("bytes=1-2")
    return new Response(new Uint8Array([2, 3]), { status: 206, headers: {
      "content-type": "audio/wav", "content-length": "2", "content-range": "bytes 1-2/4",
    } })
  })
  vi.stubGlobal("fetch", rangedFetch)
  const get = await GET(request("GET", { range: "bytes=1-2" }), { params: Promise.resolve({ key: historicalKey }) })
  expect(get.status).toBe(206)
  expect(get.headers.get("content-range")).toBe("bytes 1-2/4")
  expect([...new Uint8Array(await get.arrayBuffer())]).toEqual([2, 3])
  const head = await HEAD(request("HEAD", { range: "bytes=1-2" }), { params: Promise.resolve({ key: historicalKey }) })
  expect(head.status).toBe(200)
  expect(new Headers(rangedFetch.mock.calls[1][1]?.headers).has("range")).toBe(false)
  expect(await head.text()).toBe("")
})

it("no expone objetos históricos de Storage a otra cuenta cuando RLS niega", async () => {
  const historicalKey = ["storage", "assets", "audio", "obra.wav"]
  const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
    expect(new Headers(init?.headers).get("authorization")).toBe("Bearer other-user-token")
    return new Response(null, { status: 404 })
  })
  vi.stubGlobal("fetch", fetchMock)
  mocks.getUser.mockResolvedValue({ data: { user: { id: "other-user-id" } }, error: null })
  mocks.getSession.mockResolvedValue({ data: { session: { access_token: "other-user-token" } }, error: null })
  const response = await GET(request("GET", { cookie: "session=fixture" }), { params: Promise.resolve({ key: historicalKey }) })
  expect(response.status).toBe(404)
  expect(await response.text()).toBe("")
  expect(fetchMock).toHaveBeenCalledTimes(1)
})

it("no intenta leer Storage sin una sesión autenticada", async () => {
  const historicalKey = ["storage", "assets", "images", "portada.png"]
  const fetchMock = vi.fn()
  vi.stubGlobal("fetch", fetchMock)
  mocks.getUser.mockResolvedValue({ data: { user: null }, error: null })
  const response = await GET(request(), { params: Promise.resolve({ key: historicalKey }) })
  expect(response.status).toBe(404)
  expect(fetchMock).not.toHaveBeenCalled()
})
