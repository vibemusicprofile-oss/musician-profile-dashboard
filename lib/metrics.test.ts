import { beforeEach, describe, expect, it, vi } from "vitest"

const { recordMetric } = vi.hoisted(() => ({ recordMetric: vi.fn() }))
vi.mock("@/lib/metrics", async original => ({ ...(await original<typeof import("./metrics")>()), recordMetric }))
vi.mock("@/lib/supabase", () => ({ supabase: {} }))
import { POST } from "../app/api/metrica/route"
import { signMetric } from "./metrics"
import { listenThreshold } from "./metrics-client"
import { change, niceMax, readStats } from "./profile-stats"
import { move, readSong } from "./songs"

const send = (body: unknown, headers: Record<string, string> = {}) =>
  POST(new Request("https://vibe.test/api/metrica", { method: "POST", headers, body: typeof body === "string" ? body : JSON.stringify(body) }))
beforeEach(() => recordMetric.mockClear())

describe("registro de escuchas y visitas", () => {
  it("acepta sólo formas válidas y de la propia web", async () => {
    expect((await send({ tipo: "escucha", valor: "https://ejemplo.r2.dev/audio/a.mp3" })).status).toBe(204)
    expect((await send({ tipo: "visita", valor: "ana_1" })).status).toBe(204)
    expect(recordMetric).toHaveBeenCalledTimes(2)
    for (const body of [{ tipo: "visita", valor: "../admin" }, { tipo: "escucha", valor: "javascript:alert(1)" }, { tipo: "otro", valor: "x" }, { tipo: "escucha" }, "no json"]) {
      expect((await send(body)).status).toBe(400)
    }
    expect((await send({ tipo: "visita", valor: "ana_1" }, { "sec-fetch-site": "cross-site" })).status).toBe(403)
    expect(recordMetric).toHaveBeenCalledTimes(2)
  })
  it("el comprobante no revela la red y cambia cada día", () => {
    vi.useFakeTimers({ now: new Date("2026-12-30T12:00:00Z") })
    const sign = () => signMetric("visita", "ana", "ipv4:203.0.113.7", "a".repeat(64), "k1")
    const today = sign()
    expect(today.p_payload).not.toContain("203.0.113.7")
    vi.setSystemTime(new Date("2026-12-31T12:00:00Z"))
    expect(JSON.parse(sign().p_payload).subject).not.toBe(JSON.parse(today.p_payload).subject)
    vi.useRealTimers()
    expect(() => signMetric("visita", "ana", "x", "corta", "k1")).toThrow()
  })
  it("una escucha es medio minuto, o la mitad de una canción corta", () => {
    expect([200, 40, 0, NaN].map(listenThreshold)).toEqual([30, 20, 30, 30])
  })
})

describe("estadísticas", () => {
  it("suma los días y tolera filas raras", () => {
    const stats = readStats({ dias: [{ dia: "2026-12-29", escuchas: 2, visitas: 1 }, { dia: "2026-12-30", escuchas: 3, visitas: "x" }, { dia: "mal" }], escuchas_antes: 4, canciones: [{ id: "1", title: "Uno", escuchas: 5 }, {}] })
    expect(stats).toMatchObject({ plays: 5, visits: 1, playsBefore: 4, songs: [{ title: "Uno", plays: 5, likes: 0 }] })
    expect(() => readStats({})).toThrow()
  })
  it("no inventa porcentajes sin un período anterior", () => {
    expect(change(5, 4)).toBe("25 % más que el período anterior")
    expect(change(2, 4)).toBe("50 % menos que el período anterior")
    expect(change(5, 0)).toBe("Sin datos del período anterior")
    expect([0, 4, 7, 23, 100, 101].map(niceMax)).toEqual([4, 4, 10, 40, 100, 200])
  })
})

describe("canciones", () => {
  const row = { id: "00000000-0000-0000-0000-000000000040", profile_id: "p", title: " Uno ", username: "ana", audio_url: "https://ejemplo.r2.dev/audio/a.mp3" }
  it("omite filas incompletas o con direcciones peligrosas", () => {
    expect(readSong(row)).toMatchObject({ title: "Uno", artist: "ana", plays: 0 })
    for (const bad of [null, { ...row, title: "" }, { ...row, audio_url: "javascript:1" }, { ...row, id: "1" }]) expect(readSong(bad)).toBeNull()
    expect(readSong({ ...row, cover_image_url: "javascript:1" })?.cover).toBeUndefined()
  })
  it("mover respeta los extremos", () => {
    expect(move([1, 2, 3], 1, -1)).toEqual([2, 1, 3])
    expect(move([1, 2, 3], 0, -1)).toEqual([1, 2, 3])
  })
})
