import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { clienteAnonimo, crearUsuario, limpiarUsuarios, type UsuarioDePrueba } from "./helpers"

// 0083. El fallo que cierra: subir música al perfil no la llevaba nunca al feed.

type Fila = { id: string; title: string; audio_url: string; cover_image_url: string | null; duration_seconds: number | null; created_at: string }

describe("las canciones del perfil llegan al feed", () => {
  let ana: UsuarioDePrueba, beto: UsuarioDePrueba
  beforeAll(async () => { ana = await crearUsuario({ nombre: "Ana Canciones" }); beto = await crearUsuario({ nombre: "Beto Canciones" }) })
  afterAll(async () => { await limpiarUsuarios(ana, beto) })

  const url = (nombre: string) => `https://ejemplo.test/audio/${nombre}.mp3`
  const pista = (nombre: string, extra = {}) => ({ title: `Tema ${nombre}`, duration: "3:05", audioUrl: url(nombre), ...extra })
  const album = (tracks: unknown[], extra = {}) => ({ block_type: "tracks", content: { albums: [{ id: "a", title: "Álbum", cover: "https://ejemplo.test/images/tapa.webp", tracks, ...extra }] } })
  const hero = { block_type: "hero", content: { name: "Ana" } }
  async function publicar(...bloques: { block_type: string; content: unknown }[]) {
    const { error } = await ana.supabase.rpc("publish_profile", {
      p_profile_id: ana.profileId, p_expected_version: null,
      p_blocks: bloques.map((bloque, position_index) => ({ ...bloque, position_index })),
    })
    expect(error).toBeNull()
  }
  async function feed(): Promise<Fila[]> {
    const { data, error } = await clienteAnonimo().from("music_feed").select("*").eq("profile_id", ana.profileId!).order("title")
    expect(error).toBeNull()
    return data as Fila[]
  }

  it("publicar el perfil lleva álbumes y single al feed, sin ejemplos ni pistas sin audio", async () => {
    await publicar(hero,
      album([pista("a"), pista("b", { image: "https://ejemplo.test/images/b.webp", duration: "" }), pista("sin", { audioUrl: "" })]),
      album([pista("demo")], { isExample: true }),
      { block_type: "single", content: { title: "Sencillo", duration: "2:10", audioUrl: url("s"), cover: "" } },
      { block_type: "single", content: { title: "Peligro", audioUrl: "javascript:alert(1)" } })
    expect((await feed()).map(f => [f.title, f.duration_seconds, f.cover_image_url])).toEqual([
      ["Sencillo", 130, null],
      ["Tema a", 185, "https://ejemplo.test/images/tapa.webp"],
      ["Tema b", null, "https://ejemplo.test/images/b.webp"],
    ])
  })

  it("editar y republicar conserva la fila, su fecha, sus comentarios y sus me gusta", async () => {
    const antes = (await feed()).find(f => f.title === "Tema a")!
    expect((await beto.supabase.from("feed_comments").insert({ track_id: antes.id, user_id: beto.id, content: "comentario ficticio" })).error).toBeNull()
    await beto.supabase.rpc("set_feed_like", { p_kind: "track", p_item_id: antes.id, p_liked: true })
    await publicar(album([pista("b"), pista("a", { title: "Tema a (versión final)" })]), hero)
    const filas = await feed()
    expect(filas.map(f => f.title)).toEqual(["Tema a (versión final)", "Tema b"])
    expect(filas[0]).toMatchObject({ id: antes.id, created_at: antes.created_at })
    expect((await clienteAnonimo().from("feed_comments").select("id").eq("track_id", antes.id)).data).toHaveLength(1)
    expect((await clienteAnonimo().rpc("feed_like_state", { p_track_ids: [antes.id], p_post_ids: [] })).data[0].total).toBe(1)
  })

  it("no duplica la canción repetida ni la que ya se había agregado a mano", async () => {
    expect((await ana.supabase.from("music_feed").insert({ profile_id: ana.profileId, title: "A mano", audio_url: url("mano") })).error).toBeNull()
    await publicar(album([pista("a"), pista("a", { audioUrl: `${url("a")}?firma=1` }), pista("mano")]))
    expect((await feed()).map(f => f.title)).toEqual(["A mano", "Tema a"])
  })

  it("quitarla del perfil la retira del feed y respeta lo agregado a mano", async () => {
    await publicar(hero)
    expect((await feed()).map(f => f.title)).toEqual(["A mano"])
  })

  it("nadie escribe la clave de sincronización desde fuera", async () => {
    const { error } = await ana.supabase.from("music_feed").insert({ profile_id: ana.profileId, title: "x", audio_url: url("x"), item_key: "a".repeat(32) })
    expect(error?.message).toContain("item_key_reservada")
  })
})
