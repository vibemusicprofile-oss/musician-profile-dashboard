import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { randomBytes, randomUUID } from "node:crypto"
import { execFileSync } from "node:child_process"
import { signMetric, type MetricKind } from "../../lib/metrics"
import { clienteAdministrativo, clienteAnonimo, crearPista, crearUsuario, limpiarUsuarios, mensajeDeError, type UsuarioDePrueba } from "./helpers"

const CONTENEDOR = `supabase_db_${process.env.SUPABASE_TEST_PROJECT ?? "vibe"}`

describe("música, listas y escuchas (0086)", () => {
  const secret = randomBytes(32).toString("hex"), keyId = `test_${randomUUID()}`
  let ana: UsuarioDePrueba, beto: UsuarioDePrueba
  let uno: string, dos: string, audioUno: string, usernameAna: string
  const anon = clienteAnonimo()
  const sql = (input: string) => {
    execFileSync("docker", ["exec", "-i", CONTENEDOR, "psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-q"], { input, stdio: ["pipe", "pipe", "pipe"] })
  }
  const metrica = (kind: MetricKind, value: string, red: string = randomUUID(), cliente = anon) =>
    cliente.rpc("registrar_metrica", signMetric(kind, value, red, secret, keyId))

  beforeAll(async () => {
    ana = await crearUsuario({ nombre: "Ana Canción" })
    beto = await crearUsuario({ nombre: "Beto Oyente" })
    uno = await crearPista(ana, "Río de Ñandúes")
    dos = await crearPista(ana, "Segunda pista")
    audioUno = (await anon.from("music_feed").select("audio_url").eq("id", uno).single()).data!.audio_url
    usernameAna = (await anon.from("profiles").select("username").eq("id", ana.profileId!).single()).data!.username
    sql(`insert into private.anonymous_gateway_keys values('${keyId}','${secret}');`)
  })
  afterAll(async () => {
    sql(`delete from private.anonymous_gateway_keys where key_id='${keyId}';`)
    await limpiarUsuarios(ana, beto)
  })

  it("busca sin tildes por título y por artista", async () => {
    const titulos = async (q: string) => ((await anon.rpc("buscar_musica", { p_consulta: q })).data ?? []).map((r: { title: string }) => r.title)
    expect(await titulos("rio de nandu")).toContain("Río de Ñandúes")
    expect(await titulos("ana cancion")).toEqual(expect.arrayContaining(["Río de Ñandúes", "Segunda pista"]))
    expect((await anon.rpc("buscar_musica", { p_orden: "otro" })).error).not.toBeNull()
  })

  it("la letra la escribe quien gestiona el perfil y la lee cualquiera", async () => {
    expect((await beto.supabase.rpc("guardar_letra", { p_track_id: uno, p_letra: "ajena" })).error?.message).toContain("sin_permiso")
    expect((await anon.rpc("guardar_letra", { p_track_id: uno, p_letra: "ajena" })).error).not.toBeNull()
    expect((await ana.supabase.rpc("guardar_letra", { p_track_id: uno, p_letra: "  Verso uno\nVerso dos " })).data).toBe(true)
    expect((await anon.rpc("cancion_publica", { p_id: uno })).data).toMatchObject({ id: uno, artist_name: "Ana Canción", lyrics: "Verso uno\nVerso dos" })
    expect((await anon.rpc("cancion_publica", { p_id: randomUUID() })).data).toBeNull()
  })

  it("una lista es privada hasta que su autor la publica", async () => {
    const { data: id } = await beto.supabase.rpc("guardar_lista", { p_id: null, p_nombre: "Para viajar", p_descripcion: null, p_publica: false })
    for (const pista of [uno, dos]) expect((await beto.supabase.rpc("poner_en_lista", { p_id: id, p_track_id: pista, p_dentro: true })).data).toBe(true)
    expect((await anon.rpc("lista_de_canciones", { p_id: id })).data).toBeNull()
    expect((await ana.supabase.rpc("lista_de_canciones", { p_id: id })).data).toBeNull()
    const ver = async (c: UsuarioDePrueba["supabase"]) => (await c.rpc("lista_de_canciones", { p_id: id })).data
    expect((await ver(beto.supabase)).tracks.map((t: { id: string }) => t.id)).toEqual([uno, dos])

    expect((await beto.supabase.rpc("ordenar_lista", { p_id: id, p_track_ids: [dos, uno] })).data).toBe(true)
    await beto.supabase.rpc("guardar_lista", { p_id: id, p_nombre: "Para viajar", p_descripcion: "Carretera", p_publica: true })
    const publica = await ver(anon)
    expect(publica).toMatchObject({ name: "Para viajar", is_owner: false, author: { name: "Beto Oyente" } })
    expect(publica.tracks.map((t: { id: string }) => t.id)).toEqual([dos, uno])

    for (const [nombre, args] of [
      ["guardar_lista", { p_id: id, p_nombre: "Robada", p_descripcion: null, p_publica: true }],
      ["poner_en_lista", { p_id: id, p_track_id: uno, p_dentro: false }],
      ["ordenar_lista", { p_id: id, p_track_ids: [uno] }],
    ] as const) expect(mensajeDeError((await ana.supabase.rpc(nombre, args)).error)).toContain("sin_permiso")
    expect((await ana.supabase.rpc("borrar_lista", { p_id: id })).data).toBe(false)
    expect((await beto.supabase.rpc("mis_listas", { p_track_id: uno })).data).toMatchObject([{ id, total: 2, contains: true }])
    expect((await beto.supabase.rpc("exportar_mi_actividad_profesional")).data.listas).toMatchObject([{ nombre: "Para viajar" }])
  })

  it("quien bloquea a un artista deja de ver sus canciones en sus listas", async () => {
    const { data: id } = await beto.supabase.rpc("guardar_lista", { p_id: null, p_nombre: "Bloqueos", p_descripcion: null, p_publica: false })
    await beto.supabase.rpc("poner_en_lista", { p_id: id, p_track_id: uno, p_dentro: true })
    await beto.supabase.from("user_blocks").insert({ blocker_user_id: beto.id, blocked_profile_id: ana.profileId })
    expect((await beto.supabase.rpc("lista_de_canciones", { p_id: id })).data.tracks).toEqual([])
    expect((await beto.supabase.rpc("cancion_publica", { p_id: uno })).data).toBeNull()
    await beto.supabase.from("user_blocks").delete().eq("blocker_user_id", beto.id)
  })

  it("las favoritas salen de los me gusta de cada quien", async () => {
    await beto.supabase.rpc("set_feed_like", { p_kind: "track", p_item_id: dos, p_liked: true })
    expect((await beto.supabase.rpc("mis_canciones_favoritas")).data.map((r: { id: string }) => r.id)).toEqual([dos])
    expect((await ana.supabase.rpc("mis_canciones_favoritas")).data).toEqual([])
    expect((await anon.rpc("mis_canciones_favoritas")).error).not.toBeNull()
  })

  it("cuenta una escucha por red cada media hora y nunca la del propio artista", async () => {
    const red = randomUUID()
    expect((await metrica("escucha", audioUno, red)).data).toBe(true)
    expect((await metrica("escucha", audioUno, red)).data).toBe(false)
    expect((await metrica("escucha", audioUno)).data).toBe(true)
    expect((await metrica("escucha", audioUno, randomUUID(), ana.supabase)).data).toBe(false)
    expect((await metrica("escucha", "https://ejemplo.local/audio/inexistente.mp3")).data).toBe(false)
    expect((await metrica("visita", usernameAna)).data).toBe(true)
    expect((await metrica("visita", "no_existe_x")).data).toBe(false)

    const { data } = await ana.supabase.rpc("estadisticas_perfil", { p_profile_id: ana.profileId, p_dias: 7 })
    expect(data.dias).toHaveLength(7)
    expect(data.dias.at(-1)).toMatchObject({ escuchas: 2, visitas: 1 })
    expect(data.canciones[0]).toMatchObject({ id: uno, escuchas: 2, total: 2 })
    expect((await anon.rpc("buscar_musica", { p_orden: "populares", p_consulta: "ana cancion" })).data.map((r: { id: string }) => r.id)).toContain(uno)
  })

  it("no acepta escuchas sin firma válida ni deja ver estadísticas ajenas", async () => {
    const firmada = signMetric("escucha", audioUno, randomUUID(), secret, keyId)
    const otra = JSON.stringify({ ...JSON.parse(firmada.p_payload), subject: "a".repeat(64) })
    expect((await anon.rpc("registrar_metrica", { ...firmada, p_payload: otra })).error?.message).toContain("comprobante_invalido")
    expect((await anon.rpc("registrar_metrica", signMetric("escucha", audioUno, "x", "b".repeat(64), keyId))).error?.message).toContain("comprobante_invalido")
    expect(mensajeDeError((await beto.supabase.rpc("estadisticas_perfil", { p_profile_id: ana.profileId, p_dias: 7 })).error)).toContain("sin_permiso")
    expect((await anon.rpc("estadisticas_perfil", { p_profile_id: ana.profileId, p_dias: 7 })).error).not.toBeNull()
  })

  it("un perfil suspendido desaparece del buscador, de su página y de las listas", async () => {
    const admin = clienteAdministrativo()
    sql(`update public.profiles set is_suspended = true where id = '${ana.profileId}';`)
    expect((await anon.rpc("buscar_musica", { p_consulta: "rio de nandu" })).data).toEqual([])
    expect((await anon.rpc("cancion_publica", { p_id: uno })).data).toBeNull()
    expect((await metrica("escucha", audioUno)).data).toBe(false)
    sql(`update public.profiles set is_suspended = false where id = '${ana.profileId}';`)
    await admin.from("music_feed").delete().eq("id", dos)
    expect((await beto.supabase.rpc("mis_canciones_favoritas")).data).toEqual([])
  })
})
