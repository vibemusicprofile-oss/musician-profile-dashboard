import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { clienteAdministrativo, clienteAnonimo, crearUsuario, limpiarUsuarios, type UsuarioDePrueba } from "./helpers"

// 0087: agenda de conciertos. Lectura por RLS, escritura sólo por RPC.

const DIA = 86_400_000
const en = (dias: number) => new Date(Date.now() + dias * DIA).toISOString()

const BASE = {
  p_id: null,
  p_titulo: "Concierto de aniversario",
  p_descripcion: "Repertorio completo con invitados especiales.",
  p_inicia_at: en(30),
  p_zona: "America/Lima",
  p_lugar: "Teatro Ficticio",
  p_direccion: "Av. Imaginaria 123",
  p_ciudad: "Lima",
  p_pais: "Perú",
  p_modalidad: "presencial",
  p_url_entradas: "https://entradas.example.com/concierto",
  p_precio: "Desde S/ 40",
}

describe("eventos", () => {
  let autor: UsuarioDePrueba
  let otro: UsuarioDePrueba
  let tercero: UsuarioDePrueba

  async function crear(usuario: UsuarioDePrueba, cambios: Record<string, unknown> = {}) {
    const { data, error } = await usuario.supabase.rpc("guardar_evento", { ...BASE, p_profile_id: usuario.profileId, ...cambios })
    expect(error).toBeNull()
    return data as string
  }
  async function idsPublicos(cliente = clienteAnonimo(), filtros: Record<string, unknown> = {}) {
    const { data, error } = await cliente.rpc("buscar_eventos", { p_limite: 50, ...filtros })
    expect(error).toBeNull()
    return (data as { id: string }[]).map(fila => fila.id)
  }

  beforeAll(async () => {
    autor = await crearUsuario({ nombre: "Autora Ficticia" })
    otro = await crearUsuario({ nombre: "Otro Ficticio" })
    tercero = await crearUsuario({ nombre: "Tercero Ficticio" })
  })
  afterAll(async () => { await limpiarUsuarios(autor, otro, tercero) })

  it("publica, filtra y pagina sólo eventos por venir, del más cercano al más lejano", async () => {
    const lejano = await crear(autor, { p_titulo: "Festival de verano", p_inicia_at: en(90), p_ciudad: "Arequipa" })
    const cercano = await crear(autor, { p_inicia_at: en(10) })

    const ids = await idsPublicos()
    expect(ids).toEqual(expect.arrayContaining([cercano, lejano]))
    expect(ids.indexOf(cercano)).toBeLessThan(ids.indexOf(lejano))
    expect(await idsPublicos(undefined, { p_ciudad: "AREQUIPA" })).toEqual(expect.arrayContaining([lejano]))
    expect(await idsPublicos(undefined, { p_ciudad: "arequipa" })).not.toContain(cercano)
    expect(await idsPublicos(undefined, { p_texto: "FESTIVAL verano" })).toContain(lejano)
    expect(await idsPublicos(undefined, { p_texto: "violin" })).not.toContain(lejano)
    // "Desde" es un día: el de 10 días queda fuera si se pide desde el día 40.
    const desde = new Date(Date.now() + 40 * DIA).toISOString().slice(0, 10)
    const filtrado = await idsPublicos(undefined, { p_desde: desde })
    expect(filtrado).toContain(lejano)
    expect(filtrado).not.toContain(cercano)

    const primera = await clienteAnonimo().rpc("buscar_eventos", { p_limite: 1 })
    expect(primera.data).toHaveLength(1)
    const [pivote] = primera.data as { id: string; inicia_at: string }[]
    const siguiente = await clienteAnonimo().rpc("buscar_eventos", { p_limite: 50, p_despues_inicia: pivote.inicia_at, p_despues_id: pivote.id })
    expect((siguiente.data as { id: string }[]).map(f => f.id)).not.toContain(pivote.id)
  })

  it("el pasado y lo cancelado salen del listado pero se siguen leyendo por id", async () => {
    const admin = clienteAdministrativo()
    const pasado = await crear(autor)
    expect((await admin.from("eventos").update({ inicia_at: en(-5) }).eq("id", pasado)).error).toBeNull()
    expect(await idsPublicos()).not.toContain(pasado)
    expect((await clienteAnonimo().from("eventos").select("id").eq("id", pasado)).data).toEqual([{ id: pasado }])

    const cancelado = await crear(autor)
    expect((await autor.supabase.rpc("cancelar_evento", { p_id: cancelado })).data).toBe("cancelado")
    expect((await autor.supabase.rpc("cancelar_evento", { p_id: cancelado })).data).toBe("cancelado")
    expect(await idsPublicos()).not.toContain(cancelado)
    // Un enlace compartido debe decir "cancelado", no desaparecer.
    const fila = await clienteAnonimo().from("eventos").select("estado").eq("id", cancelado).single()
    expect(fila.data).toEqual({ estado: "cancelado" })

    const panel = await autor.supabase.rpc("mis_eventos")
    const propios = panel.data as { id: string; estado: string }[]
    expect(propios.map(f => f.id)).toEqual(expect.arrayContaining([pasado, cancelado]))
    expect(propios.find(f => f.id === cancelado)?.estado).toBe("cancelado")
  })

  it("rechaza escrituras directas, ajenas e inválidas", async () => {
    const directa = await autor.supabase.from("eventos").insert({ profile_id: autor.profileId, titulo: "Directo" })
    expect(directa.error).not.toBeNull()

    const ajena = await tercero.supabase.rpc("guardar_evento", { ...BASE, p_profile_id: autor.profileId })
    expect(ajena.error?.code).toBe("42501")
    expect((await clienteAnonimo().rpc("guardar_evento", { ...BASE, p_profile_id: autor.profileId })).error).not.toBeNull()

    const corto = await autor.supabase.rpc("guardar_evento", { ...BASE, p_profile_id: autor.profileId, p_titulo: "Hi" })
    expect(corto.error?.code).toBe("23514")
    const sinCiudad = await autor.supabase.rpc("guardar_evento", { ...BASE, p_profile_id: autor.profileId, p_ciudad: " " })
    expect(sinCiudad.error?.code).toBe("23514")
    for (const url of ["http://entradas.example.com", "javascript:alert(1)", "https://a b.example.com", "https://"]) {
      const insegura = await autor.supabase.rpc("guardar_evento", { ...BASE, p_profile_id: autor.profileId, p_url_entradas: url })
      expect(insegura.error?.code, url).toBe("23514")
    }
    const modalidad = await autor.supabase.rpc("guardar_evento", { ...BASE, p_profile_id: autor.profileId, p_modalidad: "hibrido" })
    expect(modalidad.error?.code).toBe("23514")
    const pasada = await autor.supabase.rpc("guardar_evento", { ...BASE, p_profile_id: autor.profileId, p_inicia_at: en(-1) })
    expect(pasada.error?.code).toBe("22023")
    const lejos = await autor.supabase.rpc("guardar_evento", { ...BASE, p_profile_id: autor.profileId, p_inicia_at: en(365 * 4) })
    expect(lejos.error?.code).toBe("22023")
    const zona = await autor.supabase.rpc("guardar_evento", { ...BASE, p_profile_id: autor.profileId, p_zona: "Marte/Olympus" })
    expect(zona.error?.code).toBe("22023")
    const enLinea = await autor.supabase.rpc("guardar_evento", { ...BASE, p_profile_id: autor.profileId, p_modalidad: "en_linea", p_ciudad: "", p_lugar: "YouTube" })
    expect(enLinea.error).toBeNull()

    const id = await crear(autor)
    expect((await tercero.supabase.rpc("guardar_evento", { ...BASE, p_id: id, p_profile_id: null })).error?.code).toBe("42501")
    expect((await tercero.supabase.rpc("cancelar_evento", { p_id: id })).error?.code).toBe("42501")
    expect((await tercero.supabase.rpc("reprogramar_evento", { p_id: id, p_inicia_at: en(50) })).error?.code).toBe("42501")
    expect((await tercero.supabase.rpc("borrar_evento", { p_id: id })).error?.code).toBe("42501")
    // Editar con otro perfil como dueño no traspasa el evento.
    expect((await autor.supabase.rpc("guardar_evento", { ...BASE, p_id: id, p_profile_id: otro.profileId })).error?.code).toBe("42501")
  })

  it("edita, reprograma, reactiva lo cancelado y borra", async () => {
    const id = await crear(autor)
    const editado = await autor.supabase.rpc("guardar_evento", { ...BASE, p_id: id, p_profile_id: null, p_titulo: "Concierto editado", p_inicia_at: en(31) })
    expect(editado.data).toBe(id)
    expect((await clienteAnonimo().from("eventos").select("titulo").eq("id", id).single()).data).toEqual({ titulo: "Concierto editado" })

    expect((await autor.supabase.rpc("cancelar_evento", { p_id: id })).error).toBeNull()
    expect((await autor.supabase.rpc("reprogramar_evento", { p_id: id, p_inicia_at: en(-2) })).error?.code).toBe("22023")
    const nueva = en(60)
    expect((await autor.supabase.rpc("reprogramar_evento", { p_id: id, p_inicia_at: nueva, p_zona: "Europe/Madrid" })).data).toBe("programado")
    const fila = await clienteAnonimo().from("eventos").select("estado, zona, cancelada_at, inicia_at").eq("id", id).single()
    expect(fila.data).toMatchObject({ estado: "programado", zona: "Europe/Madrid", cancelada_at: null })
    expect(Date.parse((fila.data as { inicia_at: string }).inicia_at)).toBe(Date.parse(nueva))
    expect(await idsPublicos()).toContain(id)

    expect((await autor.supabase.rpc("borrar_evento", { p_id: id })).data).toBe(true)
    expect((await clienteAnonimo().from("eventos").select("id").eq("id", id)).data).toEqual([])
  })

  it("corregir un evento que ya pasó no exige fecha futura, pero moverla sí", async () => {
    const id = await crear(autor)
    const admin = clienteAdministrativo()
    const pasada = en(-3)
    expect((await admin.from("eventos").update({ inicia_at: pasada }).eq("id", id)).error).toBeNull()
    const mismaFecha = await autor.supabase.rpc("guardar_evento", { ...BASE, p_id: id, p_profile_id: null, p_inicia_at: pasada, p_lugar: "Otro teatro" })
    expect(mismaFecha.error).toBeNull()
    const otraPasada = await autor.supabase.rpc("guardar_evento", { ...BASE, p_id: id, p_profile_id: null, p_inicia_at: en(-1) })
    expect(otraPasada.error?.code).toBe("22023")
  })

  it("el tope de 60 eventos por venir también cuenta al reactivar", async () => {
    const admin = clienteAdministrativo()
    const filas = Array.from({ length: 60 }, (_, i) => ({
      profile_id: tercero.profileId, titulo: `Evento ficticio ${i}`, inicia_at: en(5 + i), lugar: "Sala ficticia", ciudad: "Lima", pais: "Perú",
    }))
    expect((await admin.from("eventos").insert(filas)).error).toBeNull()
    const exceso = await tercero.supabase.rpc("guardar_evento", { ...BASE, p_profile_id: tercero.profileId })
    expect(exceso.error?.message).toContain("limite_de_escritura")

    const [primero] = (await tercero.supabase.rpc("mis_eventos")).data as { id: string }[]
    expect((await tercero.supabase.rpc("cancelar_evento", { p_id: primero.id })).error).toBeNull()
    await crear(tercero, { p_titulo: "Ocupa el lugar que quedó" })
    const reactivar = await tercero.supabase.rpc("reprogramar_evento", { p_id: primero.id, p_inicia_at: en(200) })
    expect(reactivar.error?.message).toContain("limite_de_escritura")
  })

  it("respeta los bloqueos en los dos sentidos", async () => {
    const id = await crear(autor)
    expect(await idsPublicos(otro.supabase)).toContain(id)

    // El autor bloquea al otro: el otro deja de verlo, también por id.
    expect((await autor.supabase.from("user_blocks").insert({ blocker_user_id: autor.id, blocked_profile_id: otro.profileId })).error).toBeNull()
    expect(await idsPublicos(otro.supabase)).not.toContain(id)
    expect((await otro.supabase.from("eventos").select("id").eq("id", id)).data).toEqual([])
    await autor.supabase.from("user_blocks").delete().eq("blocked_profile_id", otro.profileId!)

    // El otro bloquea al autor: tampoco.
    expect((await otro.supabase.from("user_blocks").insert({ blocker_user_id: otro.id, blocked_profile_id: autor.profileId })).error).toBeNull()
    expect(await idsPublicos(otro.supabase)).not.toContain(id)
    await otro.supabase.from("user_blocks").delete().eq("blocked_profile_id", autor.profileId!)
    expect(await idsPublicos(otro.supabase)).toContain(id)
  })

  it("oculta los de perfiles suspendidos, salvo a quien los gestiona", async () => {
    const id = await crear(autor)
    const admin = clienteAdministrativo()
    expect((await admin.from("profiles").update({ is_suspended: true }).eq("id", autor.profileId!)).error).toBeNull()
    try {
      expect(await idsPublicos()).not.toContain(id)
      expect((await clienteAnonimo().from("eventos").select("id").eq("id", id)).data).toEqual([])
      expect(await idsPublicos(otro.supabase)).not.toContain(id)
      expect(((await autor.supabase.rpc("mis_eventos")).data as { id: string }[]).map(f => f.id)).toContain(id)
    } finally {
      await admin.from("profiles").update({ is_suspended: false }).eq("id", autor.profileId!)
    }
  })

  it("exporta sólo los eventos propios", async () => {
    const id = await crear(autor)
    const propios = (await autor.supabase.rpc("exportar_mis_eventos")).data as { id: string }[]
    expect(propios.map(f => f.id)).toContain(id)
    const ajenos = (await otro.supabase.rpc("exportar_mis_eventos")).data as { id: string }[]
    expect(ajenos.map(f => f.id)).not.toContain(id)
    expect((await clienteAnonimo().rpc("exportar_mis_eventos")).error).not.toBeNull()
  })
})
