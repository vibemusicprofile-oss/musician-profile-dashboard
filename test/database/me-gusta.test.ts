import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { clienteAdministrativo, clienteAnonimo, crearPista, crearUsuario, limpiarUsuarios, type UsuarioDePrueba } from "./helpers"

describe("me gusta del feed (0080)", () => {
  let ana: UsuarioDePrueba, beto: UsuarioDePrueba, pista: string
  beforeAll(async () => {
    ana = await crearUsuario({ nombre: "Ana Likes" })
    beto = await crearUsuario({ nombre: "Beto Likes" })
    pista = await crearPista(ana)
  })
  afterAll(async () => { await limpiarUsuarios(ana, beto) })
  const estado = async (c: UsuarioDePrueba["supabase"]) => (await c.rpc("feed_like_state", { p_track_ids: [pista], p_post_ids: [] })).data
  const marcar = (u: UsuarioDePrueba, liked: boolean, id = pista) => u.supabase.rpc("set_feed_like", { p_kind: "track", p_item_id: id, p_liked: liked })

  it("cuenta una vez por persona y cada quien ve sólo lo suyo", async () => {
    await marcar(ana, true)
    await marcar(beto, true)
    expect((await marcar(beto, true)).data).toEqual([{ liked: true, total: 2 }])
    expect(await estado(beto.supabase)).toEqual([{ kind: "track", item_id: pista, total: 2, liked: true }])
    expect(await estado(clienteAnonimo())).toEqual([{ kind: "track", item_id: pista, total: 2, liked: false }])
  })
  it("quitarlo sólo quita el propio", async () => {
    expect((await marcar(beto, false)).data).toEqual([{ liked: false, total: 1 }])
  })
  it("rechaza visitantes, contenido inexistente y listas enormes", async () => {
    expect((await clienteAnonimo().rpc("set_feed_like", { p_kind: "track", p_item_id: pista, p_liked: true })).error).not.toBeNull()
    expect((await marcar(beto, true, crypto.randomUUID())).error?.message).toContain("contenido_no_disponible")
    expect((await beto.supabase.rpc("feed_like_state", { p_track_ids: Array(201).fill("x"), p_post_ids: [] })).error).not.toBeNull()
  })
  it("al borrar la pista no quedan huérfanos", async () => {
    await clienteAdministrativo().from("music_feed").delete().eq("id", pista)
    expect(await estado(ana.supabase)).toEqual([])
    expect((await ana.supabase.rpc("exportar_mis_me_gusta")).data).toEqual([])
  })
})
