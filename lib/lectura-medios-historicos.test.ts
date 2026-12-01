import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"
import { HEAD } from "../app/api/media/[...key]/route"

const api = vi.hoisted(() => ({
  getUser: vi.fn(), owner: vi.fn(), eq: vi.fn(), rpc: vi.fn(), send: vi.fn(),
}))
vi.mock("@/lib/r2", () => ({ r2Client: { send: api.send }, R2_BUCKET_NAME: "pruebas" }))
vi.mock("@/lib/r2-config", () => ({ subidasR2Configuradas: () => true }))
vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({
    auth: { getUser: api.getUser }, rpc: api.rpc,
    from: () => ({ select: () => ({ eq: api.eq }) }),
  }),
}))

const oldKey = "audio/obra-de-muestra.wav"
const uuid = "00000000-0000-4000-8000-000000000001"
const modernKey = `audio/${uuid}/${uuid}.wav`
function head(key: string, authorization?: string) {
  return HEAD(new NextRequest("http://localhost/api/media/" + key, {
    method: "HEAD", headers: authorization ? { authorization } : {},
  }), { params: Promise.resolve({ key: key.split("/") }) })
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://localhost")
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "prueba")
  api.eq.mockReturnValue({ eq: api.eq, maybeSingle: api.owner })
  api.getUser.mockResolvedValue({ data: { user: null }, error: null })
  api.rpc.mockResolvedValue({ data: [{ content_type: "audio/wav", bytes: 42 }], error: null })
  api.send.mockResolvedValue({ ContentType: "audio/wav", ContentLength: 42 })
})
afterEach(() => vi.unstubAllEnvs())

describe("entrega de obras históricas", () => {
  it("deniega la lectura anónima aunque exista una referencia pública", async () => {
    expect((await head(oldKey)).status).toBe(404)
    expect(api.rpc).not.toHaveBeenCalled()
    expect(api.send).not.toHaveBeenCalled()
  })
  it("deniega al usuario autenticado sin propiedad", async () => {
    api.getUser.mockResolvedValue({ data: { user: { id: uuid } }, error: null })
    api.owner.mockResolvedValue({ data: null, error: null })
    expect((await head(oldKey, "Bearer sesion-de-muestra")).status).toBe(404)
    expect(api.getUser).toHaveBeenCalledWith("sesion-de-muestra")
    expect(api.eq).toHaveBeenCalledWith("owner_user_id", uuid)
    expect(api.send).not.toHaveBeenCalled()
  })
  it("el titular conserva la lectura sujeta a la autorización normal", async () => {
    api.getUser.mockResolvedValue({ data: { user: { id: uuid } }, error: null })
    api.owner.mockResolvedValue({ data: { key: oldKey }, error: null })
    expect((await head(oldKey)).status).toBe(200)
    expect(api.rpc).toHaveBeenCalledWith("resolve_media_read", { p_key: oldKey })
    api.rpc.mockResolvedValue({ data: [], error: null })
    expect((await head(oldKey)).status).toBe(404)
    expect(api.send).toHaveBeenCalledTimes(1)
  })
  it("las nuevas subidas usan las reglas del perfil", async () => {
    expect((await head(modernKey)).status).toBe(200)
    expect(api.getUser).not.toHaveBeenCalled()
    api.rpc.mockResolvedValue({ data: [], error: null })
    expect((await head(modernKey)).status).toBe(404)
  })
})
