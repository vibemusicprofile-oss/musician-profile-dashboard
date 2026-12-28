import { execFileSync } from "node:child_process"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { clienteAnonimo, crearUsuario, limpiarUsuarios, type UsuarioDePrueba } from "./helpers"

// 0084: reportar mensajes y convocatorias, retirarlas y avisar de mensajes nuevos.
// SQL directo sólo para dar roles y para inspeccionar tablas privadas; toda
// aserción de permisos usa el JWT de la persona.

// Una pila desechable usa otro project_id; por defecto, la de `pnpm db:start`.
const PROYECTO = process.env.SUPABASE_TEST_PROJECT ?? "vibe"
const CONTENEDOR = `supabase_db_${PROYECTO}`
const NOTA = "Decisión ficticia de la prueba conductual"
const DETALLE = "Reporte ficticio para probar la moderación de la red"

function sql(input: string): string {
  return execFileSync("docker", ["exec", "-i", CONTENEDOR, "psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-qAt"],
    { input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }).trim()
}

describe("moderación de mensajes y convocatorias", () => {
  let ana: UsuarioDePrueba, beto: UsuarioDePrueba, caro: UsuarioDePrueba, mod: UsuarioDePrueba, mod2: UsuarioDePrueba
  const todos: UsuarioDePrueba[] = []
  const TEXTO = "Mensaje ficticio que se va a reportar"
  let mensajeId: number

  beforeAll(async () => {
    // La URL y el contenedor tienen que ser de la misma pila.
    const puerto = execFileSync("docker", ["port", `supabase_kong_${PROYECTO}`, "8000"], { encoding: "utf8" })
    if (!puerto.includes(`:${new URL(process.env.SUPABASE_TEST_URL!).port}`)) throw new Error("La URL y el contenedor son de pilas distintas")
    for (const nombre of ["Ana Mod", "Beto Mod", "Caro Mod", "Moderadora", "Moderador Dos"]) todos.push(await crearUsuario({ nombre }))
    ;[ana, beto, caro, mod, mod2] = todos
    sql(`insert into private.platform_roles(user_id, role) values ('${mod.id}', 'moderator'), ('${mod2.id}', 'moderator');`)
    await escribir(beto, ana, "Primer mensaje que no se reporta")
    mensajeId = await escribir(beto, ana, TEXTO)
  })
  afterAll(async () => {
    const ids = todos.map(u => `'${u.id}'`).join(",")
    if (ids) sql(`delete from private.moderation_events where actor_user_id in (${ids});
      delete from private.platform_roles where user_id in (${ids});
      delete from private.platform_role_audit where target_user_id in (${ids});`)
    await limpiarUsuarios(...todos)
  })

  async function escribir(de: UsuarioDePrueba, para: UsuarioDePrueba, texto: string): Promise<number> {
    const { data, error } = await de.supabase.rpc("send_message", { p_profile_id: para.profileId, p_body: texto })
    expect(error).toBeNull()
    return data[0].message_id
  }
  const reportar = (quien: UsuarioDePrueba, tipo: string, id: string | null, perfil = beto.profileId!) =>
    quien.supabase.from("content_reports").insert({
      reporter_user_id: quien.id, reported_profile_id: perfil, target_type: tipo, target_id: id, reason: "acoso", details: DETALLE,
    }).select("id, reported_profile_id, target_type, target_id").single()
  const moderar = (id: string, version: number, accion: string, quien = mod) =>
    quien.supabase.rpc("moderate_report", { p_report_id: id, p_expected_version: version, p_action: accion, p_note: NOTA })
  const copia = async (id: string, quien = mod) => quien.supabase.rpc("moderation_report_evidence", { p_report_ids: [id] })
  const contexto = async (id: string) => (await mod.supabase.rpc("moderation_report_context", { p_report_ids: [id] })).data[0]
  async function publicar(quien: UsuarioDePrueba): Promise<string> {
    const { data, error } = await quien.supabase.rpc("guardar_convocatoria", {
      p_id: null, p_profile_id: quien.profileId, p_titulo: "Bajista ficticio para gira",
      p_descripcion: "Texto ficticio suficientemente largo para la convocatoria.", p_tipo: "show", p_roles: ["musicos"],
      p_ciudad: "Lima", p_modalidad: "presencial", p_pago: "a_convenir", p_monto: null, p_moneda: null, p_pago_unidad: null, p_fecha_limite: null,
    })
    expect(error).toBeNull()
    return data as string
  }
  const estado = (id: string) => sql(`select estado from public.convocatorias where id = '${id}';`)
  const cambiar = (quien: UsuarioDePrueba, id: string, nuevo: string) =>
    quien.supabase.rpc("cambiar_estado_convocatoria", { p_id: id, p_estado: nuevo })

  it("quien participa reporta un mensaje y la base fija el autor y guarda sólo ese texto", async () => {
    // Se envía a propósito el perfil equivocado: manda la base.
    const { data, error } = await reportar(ana, "mensaje", String(mensajeId), caro.profileId!)
    expect(error).toBeNull()
    expect(data).toMatchObject({ reported_profile_id: beto.profileId, target_type: "mensaje", target_id: String(mensajeId) })
    const evidencia = await copia(data!.id)
    expect(evidencia.error).toBeNull()
    expect(evidencia.data).toEqual([expect.objectContaining({ report_id: data!.id, body: TEXTO, call_status: null, can_close: false })])
    expect(JSON.stringify(evidencia.data)).not.toContain("no se reporta")
  })

  it("nadie de fuera de la conversación puede reportar ni averiguar si un mensaje existe", async () => {
    const ajeno = await reportar(caro, "mensaje", String(mensajeId))
    const inexistente = await reportar(caro, "mensaje", "999999999999")
    const propio = await reportar(beto, "mensaje", String(mensajeId))
    for (const { error } of [ajeno, inexistente, propio, await reportar(ana, "mensaje", "1 or 1=1"), await reportar(ana, "mensaje", null)]) {
      expect(error).toMatchObject({ code: "42501", message: "mensaje_no_disponible" })
    }
    // Ni siquiera quien modera, si no participa.
    expect((await reportar(mod, "mensaje", String(mensajeId))).error?.message).toBe("mensaje_no_disponible")
  })

  it("no se puede reportar un mensaje sin identificarse como quien lo recibió", async () => {
    const sinNombre = await ana.supabase.from("content_reports").insert({
      reported_profile_id: beto.profileId, target_type: "mensaje", target_id: String(mensajeId), reason: "acoso", details: DETALLE,
    })
    expect(sinNombre.error).not.toBeNull()
    expect((await clienteAnonimo().from("content_reports").insert({
      reported_profile_id: beto.profileId, target_type: "mensaje", target_id: String(mensajeId), reason: "acoso", details: DETALLE,
    })).error).not.toBeNull()
  })

  it("la copia sólo la lee moderación, y moderar no abre la conversación", async () => {
    const { data } = await reportar(ana, "mensaje", String(mensajeId))
    for (const quien of [ana, beto, caro]) expect((await copia(data!.id, quien)).error?.code).toBe("42501")
    expect((await clienteAnonimo().rpc("moderation_report_evidence", { p_report_ids: [data!.id] })).error).not.toBeNull()
    expect((await mod.supabase.rpc("list_conversations")).data).toEqual([])
    const conversacion = sql(`select conversation_id from private.messages where id = ${mensajeId};`)
    expect((await mod.supabase.rpc("list_messages", { p_conversation_id: conversacion })).data).toEqual([])
    for (const tabla of ["report_evidence", "convocatorias_retiradas"]) {
      expect((await mod.supabase.schema("private").from(tabla).select("*")).error).not.toBeNull()
    }
  })

  it("se puede reportar después de un bloqueo en cualquiera de los dos sentidos", async () => {
    for (const [quien, a] of [[ana, beto], [beto, ana]] as const) {
      expect((await quien.supabase.from("user_blocks").insert({ blocker_user_id: quien.id, blocked_profile_id: a.profileId })).error).toBeNull()
      expect((await reportar(ana, "mensaje", String(mensajeId))).error).toBeNull()
      await quien.supabase.from("user_blocks").delete().eq("blocker_user_id", quien.id)
    }
  })

  it("quien fue bloqueado no ve ninguna señal en su lista de conversaciones", async () => {
    const leer = async () => (await beto.supabase.rpc("list_conversations")).data
    const antes = await leer()
    await ana.supabase.from("user_blocks").insert({ blocker_user_id: ana.id, blocked_profile_id: beto.profileId })
    expect(await leer()).toEqual(antes)
    // Al escribir recibe el mismo error que ante un perfil que no existe.
    const bloqueado = await beto.supabase.rpc("send_message", { p_profile_id: ana.profileId, p_body: "hola" })
    const inexistente = await beto.supabase.rpc("send_message", { p_profile_id: crypto.randomUUID(), p_body: "hola" })
    expect(bloqueado.error).toEqual(inexistente.error)
    await ana.supabase.from("user_blocks").delete().eq("blocker_user_id", ana.id)
  })

  it("una convocatoria reportada se cierra, el autor no la reabre y se puede restituir", async () => {
    const id = await publicar(beto)
    const { data } = await reportar(ana, "convocatoria", id, caro.profileId!)
    expect(data).toMatchObject({ reported_profile_id: beto.profileId, target_type: "convocatoria", target_id: id })
    expect((await moderar(data!.id, 0, "close")).error?.code).toBe("PT409")
    expect((await moderar(data!.id, 0, "review")).error).toBeNull()
    expect((await copia(data!.id)).data[0]).toMatchObject({ call_status: "abierta", can_close: true, body: expect.stringContaining("Bajista ficticio") })
    expect((await moderar(data!.id, 1, "close")).data).toMatchObject({ status: "aceptado", version: 2 })
    expect(estado(id)).toBe("cerrada")
    expect((await cambiar(beto, id, "abierta")).error?.message).toBe("convocatoria_retirada")
    expect((await clienteAnonimo().from("convocatorias").select("id").eq("id", id)).data).toEqual([])
    expect(await contexto(data!.id)).toMatchObject({ can_restore: true })
    expect((await moderar(data!.id, 2, "restore")).data).toMatchObject({ status: "rechazado", version: 3 })
    expect(estado(id)).toBe("abierta")
    expect(sql(`select is_suspended from public.profiles where id = '${beto.profileId}';`)).toBe("f")
  })

  it("cerrarla antes no evita el reporte; restituir no reabre lo que cerró su autor", async () => {
    const id = await publicar(beto)
    expect((await cambiar(beto, id, "cerrada")).error).toBeNull()
    const { data, error } = await reportar(ana, "convocatoria", id)
    expect(error).toBeNull()
    await moderar(data!.id, 0, "review")
    expect((await moderar(data!.id, 1, "close")).error).toBeNull()
    expect((await cambiar(beto, id, "abierta")).error?.message).toBe("convocatoria_retirada")
    expect((await moderar(data!.id, 2, "restore")).error).toBeNull()
    expect(estado(id)).toBe("cerrada")
    expect((await cambiar(beto, id, "abierta")).error).toBeNull()
  })

  it("con dos reportes aceptados, restituir uno no levanta la otra retirada", async () => {
    const id = await publicar(beto)
    const uno = (await reportar(ana, "convocatoria", id)).data!.id
    const dos = (await reportar(caro, "convocatoria", id)).data!.id
    for (const reporte of [uno, dos]) {
      await moderar(reporte, 0, "review")
      expect((await moderar(reporte, 1, "close")).error).toBeNull()
    }
    expect((await moderar(uno, 2, "restore")).error).toBeNull()
    expect(estado(id)).toBe("cerrada")
    expect((await cambiar(beto, id, "abierta")).error?.message).toBe("convocatoria_retirada")
  })

  it("una revisión del autor que revoca la decisión le permite reabrirla", async () => {
    const id = await publicar(beto)
    const reporte = (await reportar(ana, "convocatoria", id)).data!.id
    await moderar(reporte, 0, "review")
    await moderar(reporte, 1, "close")
    const pedida = await beto.supabase.rpc("request_moderation_review", { p_report_id: reporte, p_version: 2, p_message: "Solicitud ficticia de revisión del autor" })
    expect(pedida.error).toBeNull()
    const respuesta = await mod2.supabase.rpc("resolve_moderation_review", {
      p_appeal_id: pedida.data, p_outcome: "restituida", p_response: "Respuesta ficticia que restituye la convocatoria",
    })
    expect(respuesta.error).toBeNull()
    expect(estado(id)).toBe("abierta")
  })

  it("sólo moderación cierra, y sólo si el reporte es de una convocatoria", async () => {
    const id = await publicar(beto)
    const conv = (await reportar(ana, "convocatoria", id)).data!.id
    const mensaje = (await reportar(ana, "mensaje", String(mensajeId))).data!.id
    for (const reporte of [conv, mensaje]) expect((await moderar(reporte, 0, "review")).error).toBeNull()
    for (const quien of [ana, beto, caro]) expect((await moderar(conv, 1, "close", quien)).error?.code).toBe("42501")
    expect((await moderar(mensaje, 1, "close")).error?.code).toBe("PT409")
    expect(estado(id)).toBe("abierta")
  })

  it("una convocatoria inexistente se rechaza y el formato anterior se convierte", async () => {
    expect((await reportar(ana, "convocatoria", crypto.randomUUID())).error?.message).toBe("convocatoria_no_disponible")
    expect((await reportar(ana, "convocatoria", "no-es-un-id")).error?.message).toBe("convocatoria_no_disponible")
    const id = await publicar(beto)
    expect((await reportar(ana, "perfil", `convocatoria:${id}`)).data).toMatchObject({ target_type: "convocatoria", target_id: id })
    // Los reportes de siempre no cambian.
    expect((await reportar(ana, "perfil", null)).data).toMatchObject({ target_type: "perfil", target_id: null })
  })

  // ─── Aviso en vivo ──────────────────────────────────────────────────────
  const conRealtime = () => sql("select to_regclass('realtime.messages') is not null and to_regprocedure('realtime.send(jsonb,text,text,boolean)') is not null;") === "t"

  it("el aviso va sólo al canal de quien recibe y no lleva contenido", async ({ skip }) => {
    if (!conRealtime()) skip()
    const secreto = `Texto ficticio ${crypto.randomUUID()}`
    await escribir(ana, beto, secreto)
    const filas = sql(`select topic || '|' || event || '|' || private || '|' || coalesce((payload - 'id')::text, '{}') from realtime.messages where topic in ('mensajes:${beto.id}', 'mensajes:${ana.id}') order by inserted_at desc limit 1;`)
    expect(filas).toBe(`mensajes:${beto.id}|nuevo|true|{}`)
    expect(sql(`select count(*) from realtime.messages where payload::text like '%${secreto}%';`)).toBe("0")
  })

  it("cada persona puede escuchar únicamente su canal y nadie puede emitir", ({ skip }) => {
    if (!conRealtime()) skip()
    // Igual que lo evalúa Realtime al unirse a un canal: rol, claims y topic.
    const ver = (quien: string, canal: string) => sql(`begin;
      insert into realtime.messages(topic, extension, event, private, payload) values ('${canal}', 'broadcast', 'nuevo', true, '{}');
      set local role authenticated;
      select set_config('request.jwt.claims', '{"sub":"${quien}","role":"authenticated"}', true) <> '' and set_config('realtime.topic', '${canal}', true) <> '';
      select count(*) > 0 from realtime.messages where topic = '${canal}';
      rollback;`).split("\n").at(-1)
    expect(ver(ana.id, `mensajes:${ana.id}`)).toBe("t")
    expect(ver(ana.id, `mensajes:${beto.id}`)).toBe("f")
    expect(() => sql(`begin; set local role authenticated;
      select set_config('request.jwt.claims', '{"sub":"${ana.id}","role":"authenticated"}', true), set_config('realtime.topic', 'mensajes:${ana.id}', true);
      insert into realtime.messages(topic, extension, event, private, payload) values ('mensajes:${ana.id}', 'broadcast', 'nuevo', true, '{}'); rollback;`)).toThrow()
  })
})
