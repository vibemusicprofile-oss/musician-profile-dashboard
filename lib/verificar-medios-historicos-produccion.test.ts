import { describe, expect, it } from "vitest"
import {
  EXPECTED_R2_OBJECT_COUNT,
  EXPECTED_STORAGE_OBJECT_COUNT,
  PRODUCTION_ORIGIN,
  parseInventory,
  verifyHistoricalInventory,
} from "../scripts/verificar-medios-historicos-produccion.mjs"

const inventory = JSON.stringify({
  r2: Array.from({ length: EXPECTED_R2_OBJECT_COUNT }, (_, index) => `images/opaque-${index}.png`),
  storage: Array.from({ length: EXPECTED_STORAGE_OBJECT_COUNT }, (_, index) => `images/storage-${index}.png`),
})

describe("verificador privado de medios históricos", () => {
  it("admite rutas de Storage anteriores al esquema de R2 y rechaza URLs", () => {
    const parsed = JSON.parse(inventory)
    parsed.storage[0] = "sesiones de muestra/Toma (1).wav"
    expect(parseInventory(JSON.stringify(parsed)).storage[0]).toBe(parsed.storage[0])
    parsed.storage[0] = "https://example.invalid/material"
    expect(() => parseInventory(JSON.stringify(parsed))).toThrow("key_storage_invalida")
  })

  it("mide HEAD anónimo de las 67 keys R2 sólo en el origen allowlisted", async () => {
    const requests: URL[] = []
    const fetchMock = async (input: URL | RequestInfo, init?: RequestInit) => {
      const url = new URL(input.toString())
      requests.push(url)
      expect(url.origin).toBe(PRODUCTION_ORIGIN)
      expect(init?.redirect).toBe("manual")
      return new Response(null, { status: 404 })
    }

    const result = await verifyHistoricalInventory(inventory, fetchMock)
    expect(result).toEqual({ r2Count: 67, storageCount: 63, checks: 67, failures: 0, ok: true, directOriginsVerified: false })
    expect(requests.filter(url => url.pathname.startsWith("/api/media/")).length).toBe(67)
    expect(requests.some(url => url.pathname === "/api/image-proxy")).toBe(false)
    expect(requests.every(url => !url.hostname.includes("staging") && !url.hostname.includes("localhost"))).toBe(true)
  })

  it.each([
    [200, { "content-type": "text/html" }, "<!doctype html><title>Ok</title>"],
    [302, { location: "https://elsewhere.invalid/object" }, null],
    [500, {}, null],
    [503, {}, null],
  ])("falla cerrada ante status %s", async (status, headers, body) => {
    const fetchMock = async () => new Response(body, { status, headers })
    const result = await verifyHistoricalInventory(inventory, fetchMock)
    expect(result.ok).toBe(false)
    expect(result.failures).toBeGreaterThan(0)
  })

  it("falla cerrada ante fallo de transporte", async () => {
    const result = await verifyHistoricalInventory(inventory, async () => { throw new Error("offline") })
    expect(result.ok).toBe(false)
    expect(result.failures).toBe(67)
  })

  it("exige conteos y unicidad por origen, y rechaza URLs y query strings", () => {
    const parsed = JSON.parse(inventory)
    expect(() => parseInventory(JSON.stringify({ ...parsed, profile: "name-or-id" }))).toThrow("inventario_invalido")
    expect(() => parseInventory(JSON.stringify({ ...parsed, r2: parsed.r2.slice(1) }))).toThrow("conteo_r2_invalido")
    expect(() => parseInventory(JSON.stringify({ ...parsed, storage: [...parsed.storage, "images/extra.png"] }))).toThrow("conteo_storage_invalido")
    const duplicateR2 = [...parsed.r2]
    duplicateR2[66] = duplicateR2[0]
    expect(() => parseInventory(JSON.stringify({ ...parsed, r2: duplicateR2 }))).toThrow("duplicados_r2")
    const duplicateStorage = [...parsed.storage]
    duplicateStorage[62] = duplicateStorage[0]
    expect(() => parseInventory(JSON.stringify({ ...parsed, storage: duplicateStorage }))).toThrow("duplicados_storage")
    const arbitraryUrl = [...parsed.r2]
    arbitraryUrl[0] = "https://arbitrary.invalid/a"
    expect(() => parseInventory(JSON.stringify({ ...parsed, r2: arbitraryUrl }))).toThrow("key_r2_invalida")
    const query = [...parsed.r2]
    query[0] = "images/opaque-0.png?next=x"
    expect(() => parseInventory(JSON.stringify({ ...parsed, r2: query }))).toThrow("key_r2_invalida")
  })
})
