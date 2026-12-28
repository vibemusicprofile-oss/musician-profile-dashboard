import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { clienteAdministrativo, clienteAnonimo, crearPista, crearUsuario, limpiarUsuarios, type UsuarioDePrueba } from "./helpers"

// 0077: seguir, recomendar, escribir y aceptar términos después del alta.
// Toda aserción usa el JWT de la persona; service_role sólo prepara datos.

const TEXTO = "Trabajamos juntos en dos conciertos y cumplió con todo lo acordado."

describe("red profesional", () => {
  let ana: UsuarioDePrueba
  let beto: UsuarioDePrueba
  let caro: UsuarioDePrueba

  beforeAll(async () => {
    ana = await crearUsuario({ nombre: "Ana Red" })
    beto = await crearUsuario({ nombre: "Beto Red" })
    caro = await crearUsuario({ nombre: "Caro Red" })
  })
  afterAll(async () => { await limpiarUsuarios(ana, beto, caro) })

  const resumen = async (cliente: UsuarioDePrueba["supabase"], id: string) => {
    const { data, error } = await cliente.rpc("social_summary", { p_profile_id: id })
    expect(error).toBeNull()
    return data[0]
  }

  it("sin sesión se lee el resumen, pero no se puede seguir ni leer mensajes", async () => {
    const anonimo = clienteAnonimo()
    expect(await resumen(anonimo, ana.profileId!)).toMatchObject({ followers: 0, viewer_follows: false })
    for (const [rpc, args] of [
      ["set_follow", { p_profile_id: ana.profileId, p_follow: true }],
      ["send_message", { p_profile_id: ana.profileId, p_body: "hola" }],
      ["list_conversations", {}], ["my_followed_profiles", {}], ["exportar_mi_red", {}],
    ] as const) expect((await anonimo.rpc(rpc, args)).error, rpc).not.toBeNull()
  })

  it("las tablas privadas no se exponen por la API", async () => {
    for (const tabla of ["profile_follows", "messages", "conversations"]) {
      expect((await ana.supabase.schema("private").from(tabla).select("*")).error).not.toBeNull()
    }
  })

  it("seguir es idempotente, cuenta una vez y se puede deshacer", async () => {
    for (let i = 0; i < 2; i++) {
      expect((await beto.supabase.rpc("set_follow", { p_profile_id: ana.profileId, p_follow: true })).error).toBeNull()
    }
    expect(await resumen(beto.supabase, ana.profileId!)).toMatchObject({ followers: 1, viewer_follows: true })
    expect((await beto.supabase.rpc("my_followed_profiles")).data).toEqual([ana.profileId])
    const { data: lista } = await clienteAnonimo().rpc("list_profile_network", { p_profile_id: ana.profileId, p_kind: "followers" })
    expect(lista).toHaveLength(1)
    await beto.supabase.rpc("set_follow", { p_profile_id: ana.profileId, p_follow: false })
    expect(await resumen(beto.supabase, ana.profileId!)).toMatchObject({ followers: 0, viewer_follows: false })
  })

  it("el feed de seguidos trae sólo a quienes sigo, por páginas y sin suspendidos", async () => {
    for (const titulo of ["Uno", "Dos", "Tres"]) await crearPista(ana, titulo)
    await crearPista(caro, "Ajena")
    const leer = async (args = {}) => (await beto.supabase.rpc("canciones_de_seguidos", args)).data as { id: string; title: string; created_at: string }[]
    expect(await leer()).toEqual([])
    await beto.supabase.rpc("set_follow", { p_profile_id: ana.profileId, p_follow: true })
    const primera = await leer({ p_limite: 2 })
    const segunda = await leer({ p_limite: 2, p_despues_fecha: primera[1].created_at, p_despues_id: primera[1].id })
    expect([...primera, ...segunda].map(fila => fila.title)).toEqual(["Tres", "Dos", "Uno"])
    expect((await beto.supabase.rpc("publicaciones_de_seguidos")).data).toEqual([])
    expect((await clienteAnonimo().rpc("canciones_de_seguidos")).error).not.toBeNull()
    await beto.supabase.rpc("set_follow", { p_profile_id: ana.profileId, p_follow: false })
  })

  it("nadie se sigue a sí mismo", async () => {
    expect((await ana.supabase.rpc("set_follow", { p_profile_id: ana.profileId, p_follow: true })).error?.message).toContain("perfil_no_disponible")
  })

  it("una recomendación sólo es pública cuando la aprueba quien la recibe", async () => {
    const { data: id, error } = await beto.supabase.rpc("write_recommendation", { p_profile_id: ana.profileId, p_relation: "show", p_body: TEXTO })
    expect(error).toBeNull()
    const publicas = async () => (await clienteAnonimo().rpc("list_recommendations", { p_profile_id: ana.profileId })).data
    expect(await publicas()).toEqual([])
    // Ni quien la escribió ni un tercero pueden publicarla.
    for (const otro of [beto, caro]) {
      expect((await otro.supabase.rpc("decide_recommendation", { p_id: id, p_status: "published" })).error).not.toBeNull()
    }
    expect((await ana.supabase.rpc("decide_recommendation", { p_id: id, p_status: "published" })).error).toBeNull()
    expect(await publicas()).toHaveLength(1)
    // Cambiar el texto aprobado exige otra aprobación.
    await beto.supabase.rpc("write_recommendation", { p_profile_id: ana.profileId, p_relation: "show", p_body: `${TEXTO} Cambiado.` })
    expect(await publicas()).toEqual([])
    // Si la oculta, insistir con otro texto no la devuelve a pendientes.
    await ana.supabase.rpc("decide_recommendation", { p_id: id, p_status: "hidden" })
    await beto.supabase.rpc("write_recommendation", { p_profile_id: ana.profileId, p_relation: "show", p_body: `${TEXTO} Otra vez.` })
    expect((await ana.supabase.rpc("my_recommendations")).data).toMatchObject([{ status: "hidden" }])
  })

  it("los mensajes sólo los leen sus dos participantes", async () => {
    const { data, error } = await ana.supabase.rpc("send_message", { p_profile_id: beto.profileId, p_body: "¿Tocas el sábado?" })
    expect(error).toBeNull()
    const conversacion = data[0].conversation_id
    const leer = async (u: UsuarioDePrueba) => (await u.supabase.rpc("list_messages", { p_conversation_id: conversacion })).data
    expect(await leer(ana)).toMatchObject([{ from_me: true, body: "¿Tocas el sábado?" }])
    expect(await leer(beto)).toMatchObject([{ from_me: false }])
    expect(await leer(caro)).toEqual([])
    expect((await caro.supabase.rpc("mark_conversation_read", { p_conversation_id: conversacion, p_last_id: 1 })).error).not.toBeNull()
    expect((await beto.supabase.rpc("my_social_pending")).data[0].unread_messages).toBe(1)
    const ultimo = (await leer(beto))![0].id
    await beto.supabase.rpc("mark_conversation_read", { p_conversation_id: conversacion, p_last_id: ultimo })
    expect((await beto.supabase.rpc("my_social_pending")).data[0].unread_messages).toBe(0)
  })

  it("sin respuesta hay un tope de tres mensajes; al responder se abre la conversación", async () => {
    for (const texto of ["dos", "tres"]) {
      expect((await ana.supabase.rpc("send_message", { p_profile_id: beto.profileId, p_body: texto })).error).toBeNull()
    }
    expect((await ana.supabase.rpc("send_message", { p_profile_id: beto.profileId, p_body: "cuatro" })).error?.message).toContain("espera_respuesta")
    expect((await beto.supabase.rpc("send_message", { p_profile_id: ana.profileId, p_body: "Sí" })).error).toBeNull()
    expect((await ana.supabase.rpc("send_message", { p_profile_id: beto.profileId, p_body: "Genial" })).error).toBeNull()
  })

  it("dos primeros mensajes simultáneos comparten una sola conversación", async () => {
    const [uno, dos] = await Promise.all([
      ana.supabase.rpc("send_message", { p_profile_id: caro.profileId, p_body: "Hola Caro" }),
      caro.supabase.rpc("send_message", { p_profile_id: ana.profileId, p_body: "Hola Ana" }),
    ])
    expect(uno.error).toBeNull()
    expect(dos.error).toBeNull()
    expect(uno.data[0].conversation_id).toBe(dos.data[0].conversation_id)
  })

  it("el bloqueo impide seguir, recomendar y escribir en ambos sentidos, sin revelarlo", async () => {
    // Lo que existía antes del bloqueo también se corta, en los dos sentidos.
    await beto.supabase.rpc("set_follow", { p_profile_id: caro.profileId, p_follow: true })
    await caro.supabase.rpc("set_follow", { p_profile_id: beto.profileId, p_follow: true })
    await beto.supabase.rpc("send_message", { p_profile_id: caro.profileId, p_body: "Antes del bloqueo" })
    const { error } = await caro.supabase.from("user_blocks").insert({ blocker_user_id: caro.id, blocked_profile_id: beto.profileId })
    expect(error).toBeNull()
    expect((await resumen(beto.supabase, caro.profileId!))).toMatchObject({ followers: 0, following: 0 })
    const charlas = (await beto.supabase.rpc("list_conversations")).data as { other_profile_id: string; other_available: boolean }[]
    expect(charlas.find(charla => charla.other_profile_id === caro.profileId)?.other_available).toBe(true)
    for (const [de, a] of [[beto, caro], [caro, beto]] as const) {
      for (const [rpc, args] of [
        ["set_follow", { p_profile_id: a.profileId, p_follow: true }],
        ["send_message", { p_profile_id: a.profileId, p_body: "hola" }],
        ["write_recommendation", { p_profile_id: a.profileId, p_relation: "show", p_body: TEXTO }],
      ] as const) expect((await de.supabase.rpc(rpc, args)).error?.message, rpc).toContain("perfil_no_disponible")
    }
  })

  it("un perfil suspendido desaparece de la red y no puede escribir", async () => {
    await caro.supabase.rpc("set_follow", { p_profile_id: ana.profileId, p_follow: true })
    expect((await resumen(ana.supabase, ana.profileId!)).followers).toBe(1)
    const admin = clienteAdministrativo()
    await admin.from("profiles").update({ is_suspended: true }).eq("id", caro.profileId)
    expect((await resumen(ana.supabase, ana.profileId!)).followers).toBe(0)
    expect((await caro.supabase.rpc("send_message", { p_profile_id: ana.profileId, p_body: "hola" })).error).not.toBeNull()
    await admin.from("profiles").update({ is_suspended: false }).eq("id", caro.profileId)
  })

  it("la copia de datos incluye lo propio y nada de terceros", async () => {
    const { data } = await beto.supabase.rpc("exportar_mi_red")
    const texto = JSON.stringify(data)
    expect(texto).toContain("¿Tocas el sábado?")
    expect(texto).not.toContain("Hola Caro")
  })
})

describe("aceptación legal posterior al alta (entrada con redes sociales)", () => {
  let nuevo: UsuarioDePrueba
  beforeAll(async () => {
    nuevo = await crearUsuario({ conPerfil: false })
    // Google crea la cuenta sin `vibe_legal`: se reproduce quitando la constancia.
    const admin = clienteAdministrativo()
    const email = `social-${Date.now()}@ejemplo.local`
    const password = `Prueba-${Math.random().toString(36).slice(2)}-9!`
    const { data } = await admin.auth.admin.createUser({ email, password, email_confirm: true })
    await limpiarUsuarios(nuevo)
    const cliente = clienteAnonimo()
    await cliente.auth.signInWithPassword({ email, password })
    nuevo = { id: data.user!.id, email, auth: cliente.auth, supabase: cliente }
  })
  afterAll(async () => { await limpiarUsuarios(nuevo) })

  const crearPerfil = () => nuevo.supabase.from("profiles").insert({
    user_id: nuevo.id, profile_type: "artist", display_name: "Nuevo", username: `nuevo_${Date.now().toString(36)}`,
  })

  it("exige la declaración completa y sólo entonces permite crear el perfil", async () => {
    expect((await crearPerfil()).error?.message).toContain("aceptacion_legal_requerida")
    const base = { p_terms: "2026-11-09", p_privacy: "2026-11-09" }
    expect((await nuevo.supabase.rpc("accept_legal_terms", { ...base, p_adult: false })).error).not.toBeNull()
    expect((await nuevo.supabase.rpc("accept_legal_terms", { ...base, p_terms: "hoy", p_adult: true })).error).not.toBeNull()
    for (const p_terms of ["1900-01-01", "9999-12-31"]) {
      expect((await nuevo.supabase.rpc("accept_legal_terms", { ...base, p_terms, p_adult: true })).error?.message).toContain("version_legal_desconocida")
    }
    expect((await clienteAnonimo().rpc("accept_legal_terms", { ...base, p_adult: true })).error).not.toBeNull()
    expect((await nuevo.supabase.rpc("accept_legal_terms", { ...base, p_adult: true })).error).toBeNull()
    expect((await crearPerfil()).error).toBeNull()
  })
})
