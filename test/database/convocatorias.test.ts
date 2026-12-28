import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { clienteAdministrativo, clienteAnonimo, crearUsuario, limpiarUsuarios, type UsuarioDePrueba } from "./helpers"

// 0079: tablón de convocatorias. Lectura por RLS, escritura sólo por RPC.

const BASE = {
  p_id: null,
  p_titulo: "Busco bajista para banda de cumbia",
  p_descripcion: "Ensayamos los sábados en Lima. Buscamos bajista con experiencia en vivo.",
  p_tipo: "integrante",
  p_roles: ["instrumentistas"],
  p_ciudad: "Lima",
  p_modalidad: "presencial",
  p_pago: "monto",
  p_monto: 150,
  p_moneda: "PEN",
  p_pago_unidad: "fecha",
  p_fecha_limite: null,
}
const MENSAJE = "Hola, toco bajo hace diez años y tengo equipo propio."

describe("convocatorias", () => {
  let autor: UsuarioDePrueba
  let postulante: UsuarioDePrueba
  let tercero: UsuarioDePrueba

  async function crear(usuario: UsuarioDePrueba, cambios: Record<string, unknown> = {}) {
    const { data, error } = await usuario.supabase.rpc("guardar_convocatoria",
      { ...BASE, p_profile_id: usuario.profileId, ...cambios })
    expect(error).toBeNull()
    return data as string
  }
  async function idsPublicos(cliente = clienteAnonimo(), filtros: Record<string, unknown> = {}) {
    const { data, error } = await cliente.rpc("buscar_convocatorias", { p_limite: 50, ...filtros })
    expect(error).toBeNull()
    return (data as { id: string }[]).map(fila => fila.id)
  }

  beforeAll(async () => {
    autor = await crearUsuario({ nombre: "Autora Ficticia" })
    postulante = await crearUsuario({ nombre: "Bajista Ficticio" })
    tercero = await crearUsuario({ nombre: "Tercero Ficticio" })
  })
  afterAll(async () => { await limpiarUsuarios(autor, postulante, tercero) })

  it("publica, filtra y pagina sólo convocatorias abiertas", async () => {
    const id = await crear(autor)
    const remota = await crear(autor, { p_titulo: "Mezcla remota de un EP", p_tipo: "produccion",
      p_roles: ["mezclas"], p_ciudad: "", p_modalidad: "remota", p_pago: "a_convenir", p_monto: 99, p_moneda: "USD" })

    expect(await idsPublicos()).toEqual(expect.arrayContaining([id, remota]))
    expect(await idsPublicos(undefined, { p_rol: "musicos" })).toContain(id)
    expect(await idsPublicos(undefined, { p_rol: "musicos" })).not.toContain(remota)
    expect(await idsPublicos(undefined, { p_modalidad: "remota" })).not.toContain(id)
    expect(await idsPublicos(undefined, { p_texto: "BAJISTA cumbia" })).toContain(id)
    expect(await idsPublicos(undefined, { p_texto: "violin" })).not.toContain(id)

    // a_convenir descarta monto y moneda aunque el cliente los mande.
    const { data: fila } = await clienteAnonimo().from("convocatorias").select("monto, moneda").eq("id", remota).single()
    expect(fila).toEqual({ monto: null, moneda: null })

    const pagina = await clienteAnonimo().rpc("buscar_convocatorias", { p_limite: 1 })
    expect(pagina.data).toHaveLength(1)
    const [primera] = pagina.data as { id: string; creada_at: string }[]
    const siguiente = await clienteAnonimo().rpc("buscar_convocatorias",
      { p_limite: 50, p_antes_creada: primera.creada_at, p_antes_id: primera.id })
    expect((siguiente.data as { id: string }[]).map(f => f.id)).not.toContain(primera.id)

    expect((await autor.supabase.rpc("cambiar_estado_convocatoria", { p_id: remota, p_estado: "cerrada" })).error).toBeNull()
    expect(await idsPublicos()).not.toContain(remota)
    const cerrada = await clienteAnonimo().from("convocatorias").select("id").eq("id", remota)
    expect(cerrada.data).toEqual([])
    // Quien la gestiona sigue viéndola en su panel.
    const panel = await autor.supabase.rpc("mis_convocatorias")
    expect((panel.data as { id: string; estado: string }[]).find(f => f.id === remota)?.estado).toBe("cerrada")
  })

  it("rechaza escrituras directas, ajenas e inválidas", async () => {
    const directa = await autor.supabase.from("convocatorias").insert({ profile_id: autor.profileId, titulo: "x" })
    expect(directa.error).not.toBeNull()

    const ajena = await tercero.supabase.rpc("guardar_convocatoria", { ...BASE, p_profile_id: autor.profileId })
    expect(ajena.error?.code).toBe("42501")

    const sinMoneda = await autor.supabase.rpc("guardar_convocatoria", { ...BASE, p_profile_id: autor.profileId, p_moneda: null })
    expect(sinMoneda.error?.code).toBe("23514")
    const corta = await autor.supabase.rpc("guardar_convocatoria", { ...BASE, p_profile_id: autor.profileId, p_titulo: "Hola" })
    expect(corta.error?.code).toBe("23514")
    const sinCiudad = await autor.supabase.rpc("guardar_convocatoria", { ...BASE, p_profile_id: autor.profileId, p_ciudad: " " })
    expect(sinCiudad.error?.code).toBe("23514")
    const rolInventado = await autor.supabase.rpc("guardar_convocatoria", { ...BASE, p_profile_id: autor.profileId, p_roles: ["inventado"] })
    expect(rolInventado.error?.code).toBe("23514")
    const pasada = await autor.supabase.rpc("guardar_convocatoria", { ...BASE, p_profile_id: autor.profileId, p_fecha_limite: "2000-01-01" })
    expect(pasada.error?.code).toBe("22023")

    const id = await crear(autor)
    const editarAjena = await tercero.supabase.rpc("guardar_convocatoria", { ...BASE, p_id: id, p_profile_id: null })
    expect(editarAjena.error?.code).toBe("42501")
    const cerrarAjena = await tercero.supabase.rpc("cambiar_estado_convocatoria", { p_id: id, p_estado: "cerrada" })
    expect(cerrarAjena.error?.code).toBe("42501")
  })

  it("separa lo que puede hacer quien postula y quien convoca", async () => {
    const id = await crear(autor)
    const propia = await autor.supabase.rpc("postular", { p_convocatoria_id: id, p_profile_id: autor.profileId, p_mensaje: MENSAJE })
    expect(propia.error?.code).toBe("42501")
    const suplantada = await tercero.supabase.rpc("postular", { p_convocatoria_id: id, p_profile_id: postulante.profileId, p_mensaje: MENSAJE })
    expect(suplantada.error?.code).toBe("42501")

    const { data: postulacion, error } = await postulante.supabase.rpc("postular",
      { p_convocatoria_id: id, p_profile_id: postulante.profileId, p_mensaje: MENSAJE })
    expect(error).toBeNull()
    const repetida = await postulante.supabase.rpc("postular", { p_convocatoria_id: id, p_profile_id: postulante.profileId, p_mensaje: MENSAJE })
    expect(repetida.error?.code).toBe("23505")

    // Visibilidad: las dos partes sí, un tercero no.
    expect((await tercero.supabase.from("postulaciones").select("id").eq("id", postulacion)).data).toEqual([])
    expect((await clienteAnonimo().from("postulaciones").select("id")).error).not.toBeNull()
    const recibidas = await autor.supabase.rpc("postulaciones_recibidas", { p_convocatoria_id: id })
    expect((recibidas.data as { id: string }[]).map(f => f.id)).toEqual([postulacion])
    expect((await tercero.supabase.rpc("postulaciones_recibidas", { p_convocatoria_id: id })).data).toEqual([])

    // El postulante no decide su estado; el autor no reescribe el mensaje.
    expect((await postulante.supabase.rpc("revisar_postulacion", { p_id: postulacion, p_estado: "aceptada" })).error?.code).toBe("42501")
    expect((await autor.supabase.rpc("editar_postulacion", { p_id: postulacion, p_mensaje: `${MENSAJE} editado` })).error?.code).toBe("42501")
    const directa = await autor.supabase.from("postulaciones").update({ mensaje: "cambiado por el autor" }).eq("id", postulacion).select()
    expect(directa.error ?? directa.data?.length === 0).toBeTruthy()

    expect((await postulante.supabase.rpc("editar_postulacion", { p_id: postulacion, p_mensaje: `${MENSAJE} Disponible fines de semana.` })).error).toBeNull()
    expect((await autor.supabase.rpc("revisar_postulacion", { p_id: postulacion, p_estado: "vista" })).data).toBe("vista")
    expect((await postulante.supabase.rpc("editar_postulacion", { p_id: postulacion, p_mensaje: MENSAJE })).error?.code).toBe("22023")
    expect((await autor.supabase.rpc("revisar_postulacion", { p_id: postulacion, p_estado: "preseleccionada" })).data).toBe("preseleccionada")

    // Retirarse y volver a postular; después de un rechazo, ninguna de las dos.
    expect((await postulante.supabase.rpc("retirar_postulacion", { p_id: postulacion })).error).toBeNull()
    expect((await autor.supabase.rpc("revisar_postulacion", { p_id: postulacion, p_estado: "aceptada" })).error?.code).toBe("22023")
    const otraVez = await postulante.supabase.rpc("postular", { p_convocatoria_id: id, p_profile_id: postulante.profileId, p_mensaje: MENSAJE })
    expect(otraVez.data).toBe(postulacion)
    expect((await autor.supabase.rpc("revisar_postulacion", { p_id: postulacion, p_estado: "rechazada" })).data).toBe("rechazada")
    expect((await postulante.supabase.rpc("retirar_postulacion", { p_id: postulacion })).error?.code).toBe("22023")

    // Cerrada: nadie más postula, pero quien postuló conserva el contexto.
    await autor.supabase.rpc("cambiar_estado_convocatoria", { p_id: id, p_estado: "cerrada" })
    const tarde = await tercero.supabase.rpc("postular", { p_convocatoria_id: id, p_profile_id: tercero.profileId, p_mensaje: MENSAJE })
    expect(tarde.error?.code).toBe("42501")
    const mias = await postulante.supabase.rpc("mis_postulaciones")
    const mia = (mias.data as { id: string; estado: string; convocatoria_estado: string }[]).find(f => f.id === postulacion)
    expect(mia).toMatchObject({ estado: "rechazada", convocatoria_estado: "cerrada" })
    expect((await postulante.supabase.from("convocatorias").select("id").eq("id", id)).data).toHaveLength(1)
  })

  it("el tope de 15 abiertas también cuenta al reabrir", async () => {
    const abiertas: string[] = []
    for (let i = 0; i < 15; i++) abiertas.push(await crear(tercero, { p_titulo: `Convocatoria ficticia ${i}` }))
    await tercero.supabase.rpc("cambiar_estado_convocatoria", { p_id: abiertas[0], p_estado: "cerrada" })
    await crear(tercero, { p_titulo: "Ocupa el lugar que quedó" })
    const reabrir = await tercero.supabase.rpc("cambiar_estado_convocatoria", { p_id: abiertas[0], p_estado: "abierta" })
    expect(reabrir.error?.message).toContain("limite_de_escritura")
  })

  it("respeta los bloqueos en los dos sentidos", async () => {
    const id = await crear(autor)
    expect(await idsPublicos(tercero.supabase)).toContain(id)

    // El autor bloquea al tercero: el tercero deja de verla y no puede postular.
    expect((await autor.supabase.from("user_blocks").insert({ blocker_user_id: autor.id, blocked_profile_id: tercero.profileId })).error).toBeNull()
    expect(await idsPublicos(tercero.supabase)).not.toContain(id)
    const bloqueado = await tercero.supabase.rpc("postular", { p_convocatoria_id: id, p_profile_id: tercero.profileId, p_mensaje: MENSAJE })
    expect(bloqueado.error?.code).toBe("42501")
    await autor.supabase.from("user_blocks").delete().eq("blocked_profile_id", tercero.profileId!)

    // El tercero bloquea al autor: tampoco.
    expect((await tercero.supabase.from("user_blocks").insert({ blocker_user_id: tercero.id, blocked_profile_id: autor.profileId })).error).toBeNull()
    expect(await idsPublicos(tercero.supabase)).not.toContain(id)
    const bloqueante = await tercero.supabase.rpc("postular", { p_convocatoria_id: id, p_profile_id: tercero.profileId, p_mensaje: MENSAJE })
    expect(bloqueante.error?.code).toBe("42501")
    await tercero.supabase.from("user_blocks").delete().eq("blocked_profile_id", autor.profileId!)
    expect(await idsPublicos(tercero.supabase)).toContain(id)
  })

  it("oculta las de perfiles suspendidos y las vencidas", async () => {
    const id = await crear(autor)
    const admin = clienteAdministrativo()
    expect((await admin.from("convocatorias").update({ fecha_limite: "2000-01-01" }).eq("id", id)).error).toBeNull()
    expect(await idsPublicos()).not.toContain(id)
    const reabrir = await autor.supabase.rpc("cambiar_estado_convocatoria", { p_id: id, p_estado: "cerrada" })
    expect(reabrir.error).toBeNull()
    expect((await autor.supabase.rpc("cambiar_estado_convocatoria", { p_id: id, p_estado: "abierta" })).error?.code).toBe("22023")

    const vigente = await crear(autor)
    expect(await idsPublicos()).toContain(vigente)
    expect((await admin.from("profiles").update({ is_suspended: true }).eq("id", autor.profileId!)).error).toBeNull()
    try {
      expect(await idsPublicos()).not.toContain(vigente)
      expect(await idsPublicos(tercero.supabase)).not.toContain(vigente)
    } finally {
      await admin.from("profiles").update({ is_suspended: false }).eq("id", autor.profileId!)
    }
  })
})
