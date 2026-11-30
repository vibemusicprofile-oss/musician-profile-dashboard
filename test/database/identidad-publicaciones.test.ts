import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { clienteAdministrativo, clienteAnonimo, crearUsuario, limpiarUsuarios, type UsuarioDePrueba } from "./helpers"

// 0072. El fallo que cierra: editar el nombre del artista y republicar cambiaba
// la clave de publicaciones que nadie tocó, y sus comentarios desaparecían.

type Publicacion = { id: string; post_key: string; profile_id: string; url: string; caption: string | null; published_at: string }

describe("identidad permanente de las publicaciones", () => {
  let ana: UsuarioDePrueba
  let beto: UsuarioDePrueba
  beforeAll(async () => { ana = await crearUsuario(); beto = await crearUsuario() })
  afterAll(async () => { await limpiarUsuarios(ana, beto) })

  const foto = (id: string, extra: Record<string, unknown> = {}) =>
    ({ id, type: "image", url: `https://example.test/${id}.png`, ...extra })
  const galeria = (...items: unknown[]) => ({ block_type: "publicaciones", content: { items } })
  const hero = (name: string) => ({ block_type: "hero", content: { name } })

  async function publicar(usuario: UsuarioDePrueba, ...bloques: { block_type: string; content: unknown }[]) {
    const { error } = await usuario.supabase.rpc("publish_profile", {
      p_profile_id: usuario.profileId,
      p_blocks: bloques.map((bloque, position_index) => ({ ...bloque, position_index })),
      p_expected_version: null,
    })
    expect(error).toBeNull()
  }
  async function feed(usuario: UsuarioDePrueba): Promise<Publicacion[]> {
    const { data, error } = await clienteAnonimo().rpc("publicaciones_publicas_pagina", { p_limite: 100 })
    expect(error).toBeNull()
    return (data as Publicacion[]).filter(fila => fila.profile_id === usuario.profileId)
  }
  const porFoto = (filas: Publicacion[], id: string) => filas.find(fila => fila.url.endsWith(`/${id}.png`))
  async function comentar(postKey: string) {
    const { error } = await beto.supabase.from("feed_post_comments")
      .insert({ post_id: postKey, user_id: beto.id, content: "comentario ficticio" })
    expect(error).toBeNull()
  }
  async function comentarios(postKey: string) {
    const { data, error } = await clienteAnonimo().from("feed_post_comments").select("id").eq("post_id", postKey)
    expect(error).toBeNull()
    return data?.length
  }

  it("publicar, comentar, editar sólo el nombre y republicar conserva clave, fecha y comentario", async () => {
    await publicar(ana, hero("Antes"), galeria(foto("a"), foto("b")))
    const antes = porFoto(await feed(ana), "a")!
    await comentar(antes.post_key)

    await publicar(ana, hero("Después"), galeria(foto("a"), foto("b")))
    const despues = porFoto(await feed(ana), "a")!
    expect(despues).toEqual(antes)
    expect(await comentarios(despues.post_key)).toBe(1)
  })

  it("reordenar, editar el texto y mover de bloque no cambia la identidad; lo nuevo sale primero", async () => {
    const antes = porFoto(await feed(ana), "a")!
    await publicar(ana, galeria(foto("nueva"), foto("b")), hero("Otro"), galeria(foto("a", { caption: "editado" })))
    const filas = await feed(ana)
    const despues = porFoto(filas, "a")!
    expect(despues.post_key).toBe(antes.post_key)
    expect(despues.published_at).toBe(antes.published_at)
    expect(despues.caption).toBe("editado")
    expect(filas[0].url).toContain("/nueva.png")
    expect(await comentarios(despues.post_key)).toBe(1)
  })

  it("retirar una publicación la oculta y restaurarla le devuelve sus comentarios", async () => {
    const antes = porFoto(await feed(ana), "a")!
    await publicar(ana, hero("Sin galería"))
    expect(await feed(ana)).toEqual([])
    const oculta = await clienteAnonimo().from("profile_posts").select("post_key").eq("profile_id", ana.profileId!)
    expect(oculta.error).toBeNull()
    expect(oculta.data).toEqual([])

    await publicar(ana, galeria(foto("a"), foto("b")))
    const restaurada = porFoto(await feed(ana), "a")!
    expect(restaurada.post_key).toBe(antes.post_key)
    expect(restaurada.published_at).toBe(antes.published_at)
  })

  it("dos perfiles con el mismo id de ítem tienen identidades distintas", async () => {
    await publicar(beto, galeria(foto("a")))
    expect(porFoto(await feed(beto), "a")!.post_key).not.toBe(porFoto(await feed(ana), "a")!.post_key)
  })

  it("un id repetido en el mismo perfil no mezcla comentarios al reordenar", async () => {
    const uno = { ...foto("uno"), id: "repetido" }
    const dos = { ...foto("dos"), id: "repetido" }
    await publicar(beto, galeria(uno, dos))
    const antes = await feed(beto)
    expect(new Set(antes.map(fila => fila.post_key)).size).toBe(2)
    await publicar(beto, galeria(dos, uno))
    const despues = await feed(beto)
    for (const id of ["uno", "dos"]) expect(porFoto(despues, id)!.post_key).toBe(porFoto(antes, id)!.post_key)

    // El editor reescribe la dirección histórica del archivo al republicar.
    const con = (base: string) => ["tres", "cuatro"].map(nombre =>
      ({ id: "repetido", type: "image", url: `${base}images/usuario/${nombre}.png` }))
    await publicar(beto, galeria(...con("https://publico.example.test/")))
    const historica = await feed(beto)
    await publicar(beto, galeria(...con("/api/media/").reverse()))
    const reescrita = await feed(beto)
    for (const id of ["tres", "cuatro"]) expect(porFoto(reescrita, id)!.post_key).toBe(porFoto(historica, id)!.post_key)
  })

  it("pagina sin repetir ni saltar publicaciones", async () => {
    await publicar(beto, galeria(...Array.from({ length: 7 }, (_, i) => foto(`p${i}`))))
    const vistas: string[] = []
    let cursor: Publicacion | undefined
    for (let pagina = 0; pagina < 60; pagina++) {
      const { data, error } = await clienteAnonimo().rpc("publicaciones_publicas_pagina", {
        p_limite: 2, ...(cursor ? { p_despues_fecha: cursor.published_at, p_despues_id: cursor.id } : {}),
      })
      expect(error).toBeNull()
      const filas = data as Publicacion[]
      vistas.push(...filas.map(fila => fila.post_key))
      cursor = filas.at(-1)
      if (filas.length < 2) break
    }
    expect(new Set(vistas).size).toBe(vistas.length)
    for (const fila of await feed(beto)) expect(vistas).toContain(fila.post_key)
  })

  it("una suspensión oculta las publicaciones en la lectura pública y en la tabla", async () => {
    const admin = clienteAdministrativo()
    expect((await admin.from("profiles").update({ is_suspended: true }).eq("id", beto.profileId!)).error).toBeNull()
    expect(await feed(beto)).toEqual([])
    const directa = await clienteAnonimo().from("profile_posts").select("id").eq("profile_id", beto.profileId!)
    expect(directa.error).toBeNull()
    expect(directa.data).toEqual([])
    expect((await admin.from("profiles").update({ is_suspended: false }).eq("id", beto.profileId!)).error).toBeNull()
    expect((await feed(beto)).length).toBeGreaterThan(0)
  })

  it("ningún cliente puede crear, mover ni borrar identidades", async () => {
    const clave = (await feed(ana))[0].post_key
    for (const cliente of [ana.supabase, beto.supabase, clienteAnonimo()]) {
      const tabla = () => cliente.from("profile_posts")
      expect((await tabla().insert({ profile_id: ana.profileId, item_key: "x", post_key: "robada" })).error).toBeTruthy()
      expect((await tabla().update({ profile_id: beto.profileId }).eq("post_key", clave)).error).toBeTruthy()
      expect((await tabla().delete().eq("post_key", clave)).error).toBeTruthy()
    }
    expect((await feed(ana)).some(fila => fila.post_key === clave)).toBe(true)
  })
})
