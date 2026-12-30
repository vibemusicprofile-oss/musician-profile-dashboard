import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { clienteAnonimo, crearPista, crearUsuario, limpiarUsuarios, type UsuarioDePrueba } from "./helpers"

describe("novedades de quienes sigues (0089)", () => {
  let ana: UsuarioDePrueba, beto: UsuarioDePrueba
  const novedades = async () => (await beto.supabase.rpc("mis_novedades")).data as { tipo: string; titulo: string; nueva: boolean }[]
  beforeAll(async () => {
    ana = await crearUsuario({ nombre: "Ana Novedades" })
    beto = await crearUsuario({ nombre: "Beto Novedades" })
    await crearPista(ana, "Anterior a seguirla")
    expect((await beto.supabase.rpc("set_follow", { p_profile_id: ana.profileId, p_follow: true })).error).toBeNull()
  })
  afterAll(async () => { await limpiarUsuarios(ana, beto) })

  it("sólo muestra lo publicado después de empezar a seguir, y se marca como visto", async () => {
    expect(await novedades()).toEqual([])
    await crearPista(ana, "Estreno")
    const evento = await ana.supabase.rpc("guardar_evento", {
      p_id: null, p_profile_id: ana.profileId, p_titulo: "Concierto nuevo", p_descripcion: null, p_inicia_at: new Date(Date.now() + 864e5 * 9).toISOString(),
      p_zona: "America/Lima", p_lugar: "Sala", p_direccion: null, p_ciudad: "Lima", p_pais: "Perú", p_modalidad: "presencial", p_url_entradas: null, p_precio: null,
    })
    expect(evento.error).toBeNull()
    expect((await novedades()).map(n => [n.tipo, n.titulo, n.nueva])).toEqual([["evento", "Concierto nuevo", true], ["cancion", "Estreno", true]])
    expect((await beto.supabase.rpc("mis_novedades_nuevas")).data).toBe(2)
    await beto.supabase.rpc("marcar_novedades_vistas")
    expect((await beto.supabase.rpc("mis_novedades_nuevas")).data).toBe(0)
    expect(await novedades()).toHaveLength(2)

    await ana.supabase.rpc("cancelar_evento", { p_id: evento.data })
    expect((await novedades()).map(n => n.titulo)).toEqual(["Estreno"])
  })
  it("al dejar de seguir desaparecen, y nadie ve las de otra cuenta", async () => {
    expect((await ana.supabase.rpc("mis_novedades")).data).toEqual([])
    expect((await clienteAnonimo().rpc("mis_novedades")).error).not.toBeNull()
    await beto.supabase.rpc("set_follow", { p_profile_id: ana.profileId, p_follow: false })
    expect(await novedades()).toEqual([])
  })
})
