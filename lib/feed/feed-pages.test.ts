import { afterEach, describe, expect, it, vi } from "vitest"

const { fetchTracks, rpc } = vi.hoisted(() => ({ fetchTracks: vi.fn(), rpc: vi.fn() }))
vi.mock("@/lib/musicFeed", () => ({ fetchPublicTrackPage: fetchTracks }))
vi.mock("@/lib/supabase", () => ({ supabase: { rpc } }))

import { applyFeedResults, requestFeedSources, sourcesToRequest } from "./feed-pages"
import { fetchPublicPostPage, type FeedItem, type MixedFeedCursor } from "./publicPosts"

afterEach(() => vi.resetAllMocks())

const fila = (n: number, extra: Record<string, unknown> = {}) => ({
  id: `00000000-0000-4000-8000-00000000000${n}`, post_key: `2:foto-${n}`, profile_id: "perfil",
  display_name: "Ana", username: "ana", musician_roles: ["musicos"], profile_type: "artist",
  media_type: "image", url: `https://example.test/${n}.png`, thumbnail: null, caption: null,
  published_at: `2026-11-0${n}T10:00:00.123456+00:00`, ...extra,
})
const responder = (valor: unknown) => rpc.mockReturnValue({ abortSignal: () => Promise.resolve(valor) })
const pista = { items: [{ id: "cancion" }], cursor: { createdAt: "2026", id: "cancion" }, more: true }
const inicio: MixedFeedCursor = {
  tracks: { cursor: { createdAt: "t", id: "t" }, more: true },
  posts: { cursor: { createdAt: "p", id: "p" }, more: true },
}
const pedir = (wanted: ("tracks" | "posts")[], paginas = inicio) =>
  requestFeedSources(wanted, paginas, new AbortController().signal)

describe("publicaciones con identidad permanente", () => {
  it("usa la clave de la base y conserva los microsegundos en el cursor", async () => {
    responder({ data: [fila(2), fila(1)], error: null })
    const pagina = await fetchPublicPostPage(2)
    expect(pagina.items.map(item => item.id)).toEqual(["2:foto-2", "2:foto-1"])
    expect(pagina.cursor).toEqual({ createdAt: fila(1).published_at, id: fila(1).id })
    expect(pagina.more).toBe(true)

    await fetchPublicPostPage(2, pagina.cursor!)
    expect(rpc).toHaveBeenLastCalledWith("publicaciones_publicas_pagina",
      { p_limite: 2, p_despues_fecha: fila(1).published_at, p_despues_id: fila(1).id })
  })

  it("falla si una fila llega sin identidad, en vez de inventarla", async () => {
    responder({ data: [fila(1, { post_key: null })], error: null })
    await expect(fetchPublicPostPage()).rejects.toThrow()
  })

  it("un error de la base no se confunde con un feed vacío", async () => {
    responder({ data: null, error: new Error("caída") })
    await expect(fetchPublicPostPage()).rejects.toThrow("caída")
  })
})

describe("fallos parciales del feed", () => {
  const estado = { items: [{ id: "track-previa" }] as FeedItem[], pagination: inicio }

  it("si fallan las canciones, entran las publicaciones y sólo avanza su cursor", async () => {
    fetchTracks.mockRejectedValue(new Error("caída"))
    responder({ data: [fila(1)], error: null })
    const next = applyFeedResults(estado, await pedir(["tracks", "posts"]))
    expect(next.items.map(item => item.id)).toEqual(["track-previa", "post-2:foto-1"])
    expect(next.pagination.tracks).toEqual({ ...inicio.tracks, failed: true })
    expect(next.pagination.posts).toMatchObject({ more: false })
    expect(next.pagination.posts.failed).toBeUndefined()
  })

  it("si fallan las publicaciones, entran las canciones", async () => {
    fetchTracks.mockResolvedValue(pista)
    responder({ data: null, error: new Error("caída") })
    const next = applyFeedResults(estado, await pedir(["tracks", "posts"]))
    expect(next.items.map(item => item.id)).toEqual(["track-previa", "track-cancion"])
    expect(next.pagination.tracks).toEqual({ cursor: pista.cursor, more: true })
    expect(next.pagination.posts).toEqual({ ...inicio.posts, failed: true })
  })

  it("la caída completa conserva lo cargado y ambos cursores", async () => {
    fetchTracks.mockRejectedValue(new Error("caída"))
    responder({ data: null, error: new Error("caída") })
    const next = applyFeedResults(estado, await pedir(["tracks", "posts"]))
    expect(next.items).toEqual(estado.items)
    expect(next.pagination).toEqual({
      tracks: { ...inicio.tracks, failed: true }, posts: { ...inicio.posts, failed: true } })
  })

  it("reintentar una fuente no vuelve a pedir la otra y limpia su fallo", async () => {
    const conFallo = { ...inicio, tracks: { cursor: null, more: true, failed: true } }
    fetchTracks.mockResolvedValue(pista)
    const next = applyFeedResults({ ...estado, pagination: conFallo }, await pedir(["tracks"], conFallo))
    expect(rpc).not.toHaveBeenCalled()
    expect(fetchTracks).toHaveBeenCalledWith(50, undefined, expect.anything())
    expect(next.pagination).toEqual({ tracks: { cursor: pista.cursor, more: true }, posts: inicio.posts })
  })

  it("una fuente caída sigue pendiente aunque no hubiera más páginas", () => {
    expect(sourcesToRequest({
      tracks: { cursor: null, more: false, failed: true }, posts: { cursor: null, more: false },
    })).toEqual(["tracks"])
  })
})
