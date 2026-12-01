import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { clienteAdministrativo, clienteAnonimo, crearUsuario, limpiarUsuarios, type UsuarioDePrueba } from "./helpers"

// 0073: los filtros se aplican en Postgres, antes de paginar, y el orden no
// depende de cuántas ofertas publica cada perfil.

type Fila = { profile_id: string; puntaje: number; orden: string; display_name: string }
const SEMILLA = "prueba"

describe("directorio público", () => {
  let productor: UsuarioDePrueba
  let profesora: UsuarioDePrueba
  let mixto: UsuarioDePrueba
  let vacio: UsuarioDePrueba

  async function preparar(nombre: string, datos: {
    roles: string[]; ciudad: string; generos?: string[]
    servicios?: { title: string; category: string; modality: string; is_active?: boolean }[]
  }) {
    const usuario = await crearUsuario({ nombre })
    const perfil = await usuario.supabase.from("profiles").update({ musician_roles: datos.roles }).eq("id", usuario.profileId!)
    expect(perfil.error).toBeNull()
    const bloques = await usuario.supabase.from("profile_blocks").insert([
      { profile_id: usuario.profileId, block_type: "hero", position_index: 0, content: { name: nombre, location: datos.ciudad } },
      { profile_id: usuario.profileId, block_type: "legado", position_index: 1, content: { genres: datos.generos ?? [] } },
    ])
    expect(bloques.error).toBeNull()
    if (datos.servicios?.length) {
      const servicios = await usuario.supabase.from("services")
        .insert(datos.servicios.map(servicio => ({ is_active: true, ...servicio, profile_id: usuario.profileId })))
      expect(servicios.error).toBeNull()
    }
    return usuario
  }

  beforeAll(async () => {
    productor = await preparar("Zeta Ficticio", { roles: ["productores"], ciudad: "Lima, Perú", generos: ["Cumbia"],
      servicios: [{ title: "Producción completa", category: "produccion", modality: "online" }] })
    profesora = await preparar("Yara Ficticia", { roles: ["musicos"], ciudad: "Áncash, Perú", generos: ["Jazz"],
      servicios: [{ title: "Bajo para principiantes", category: "clases", modality: "presencial" }] })
    mixto = await preparar("Xavi Ficticio", { roles: ["mezclas"], ciudad: "Cusco, Perú", servicios: [
      { title: "Taller", category: "clases", modality: "presencial" },
      { title: "Mezcla", category: "mezcla-master", modality: "online" },
      { title: "Oculto", category: "shows", modality: "online", is_active: false },
    ] })
    vacio = await crearUsuario({ nombre: "Sin Publicar Ficticio" })
  })
  afterAll(async () => { await limpiarUsuarios(productor, profesora, mixto, vacio) })

  async function buscar(filtros: Record<string, unknown> = {}) {
    const { data, error } = await clienteAnonimo().rpc("buscar_directorio", { p_semilla: SEMILLA, p_limite: 60, ...filtros })
    expect(error).toBeNull()
    return data as Fila[]
  }
  const ids = async (filtros: Record<string, unknown>) => (await buscar(filtros)).map(fila => fila.profile_id)

  // 0074: un filtro general incluye sus especialidades, nunca al revés.
  it("una familia o un rol general incluye sus especialidades", async () => {
    const dj = await preparar("Wara Ficticia", { roles: ["djs"], ciudad: "Tacna, Perú" })
    const visual = await preparar("Vito Ficticio", { roles: ["xr-3d"], ciudad: "Piura, Perú" })
    try {
      expect(await ids({ p_rol: "musicos" })).toEqual(expect.arrayContaining([dj.profileId, profesora.profileId]))
      const soloDj = await ids({ p_rol: "djs" })
      expect(soloDj).toContain(dj.profileId)
      expect(soloDj).not.toContain(profesora.profileId)
      const familia = await ids({ p_rol: "familia-visual" })
      expect(familia).toContain(visual.profileId)
      expect(familia).not.toContain(dj.profileId)
      expect(await ids({ p_rol: "familia-inventada" })).toEqual([])

      const inventado = await dj.supabase.from("profiles").update({ musician_roles: ["inventado"] }).eq("id", dj.profileId!)
      expect(inventado.error?.code).toBe("23514")
    } finally {
      await limpiarUsuarios(dj, visual)
    }
  })

  it("filtra por rol, ciudad sin tildes y género", async () => {
    expect(await ids({ p_rol: "productores", p_ciudad: "lima" })).toContain(productor.profileId)
    expect(await ids({ p_rol: "productores" })).not.toContain(profesora.profileId)
    expect(await ids({ p_ciudad: "ANCASH" })).toEqual([profesora.profileId])
    expect(await ids({ p_genero: "cumbia" })).toContain(productor.profileId)
    expect(await ids({ p_genero: "cumbia" })).not.toContain(profesora.profileId)
  })

  it("rubro y modalidad deben coincidir en el mismo servicio activo", async () => {
    expect(await ids({ p_categoria: "clases", p_modalidad: "presencial" }))
      .toEqual(expect.arrayContaining([profesora.profileId, mixto.profileId]))
    expect(await ids({ p_categoria: "clases", p_modalidad: "online" })).not.toContain(mixto.profileId)
    expect(await ids({ p_categoria: "shows" })).not.toContain(mixto.profileId)
  })

  it.each([
    ["busco un productor de cumbia en Lima que trabaje remoto", () => productor],
    ["productor de cunbia", () => productor],
    ["prductor cumbia", () => productor],
    ["clases de bajo para principiantes", () => profesora],
    ["profesora Áncash", () => profesora],
  ])("«%s» encuentra primero al perfil esperado", async (texto, esperado) => {
    expect((await buscar({ p_texto: texto }))[0]?.profile_id).toBe(esperado().profileId)
  })

  it("no inventa coincidencias y una frase sin palabras útiles no devuelve todo", async () => {
    expect(await buscar({ p_texto: "xqzwvk" })).toEqual([])
    // Parecidas para un comparador por trigramas, pero son otra palabra.
    expect(await ids({ p_texto: "cumbre" })).not.toContain(productor.profileId)
    expect(await buscar({ p_texto: "busco un" })).toEqual([])
  })

  it("trata los comodines y comillas como texto", async () => {
    for (const texto of ["%", "_%_", "' or 1=1 --", "(", "\\"]) {
      expect(await ids({ p_texto: texto })).not.toContain(productor.profileId)
    }
  })

  it("no muestra perfiles sin publicar ni suspendidos", async () => {
    expect(await ids({ p_texto: "Sin Publicar" })).not.toContain(vacio.profileId)
    const admin = clienteAdministrativo()
    expect((await admin.from("profiles").update({ is_suspended: true }).eq("id", mixto.profileId!)).error).toBeNull()
    expect(await ids({ p_ciudad: "cusco" })).not.toContain(mixto.profileId)
    expect((await admin.from("profiles").update({ is_suspended: false }).eq("id", mixto.profileId!)).error).toBeNull()
    expect(await ids({ p_ciudad: "cusco" })).toContain(mixto.profileId)
  })

  it("pagina de a uno sin repetir, con empates y fuera de la primera página", async () => {
    const esperados = await ids({ p_texto: "ficticio" })
    expect(esperados.length).toBeGreaterThanOrEqual(2)
    const vistos: string[] = []
    let ultima: Fila | undefined
    for (let i = 0; i < 60; i++) {
      const pagina: Fila[] = await buscar({ p_texto: "ficticio", p_limite: 1,
        ...(ultima ? { p_despues_puntaje: ultima.puntaje, p_despues_orden: ultima.orden } : {}) })
      if (pagina.length === 0) break
      ultima = pagina[0]
      vistos.push(ultima.profile_id)
    }
    expect(vistos).toEqual(esperados)
  })

  it("Servicios filtra por rubro antes de paginar y el volumen no da ventaja", async () => {
    const pedir = async (extra: Record<string, unknown> = {}) => {
      const { data, error } = await clienteAnonimo().rpc("descubrimiento_perfiles_filtrado",
        { p_tipo: "servicios", p_semilla: SEMILLA, p_limite: 100, ...extra })
      expect(error).toBeNull()
      return data as { profile_id: string; orden: string; total: number }[]
    }
    expect((await pedir({ p_categoria: "produccion" })).map(f => f.profile_id)).toContain(productor.profileId)
    expect((await pedir({ p_categoria: "produccion" })).map(f => f.profile_id)).not.toContain(profesora.profileId)

    // Coincidencia fuera de la primera página: avanzar de a uno llega igual.
    const todos = await pedir({ p_categoria: "clases" })
    const primero = (await pedir({ p_categoria: "clases", p_limite: 1 }))[0]
    const resto = await pedir({ p_categoria: "clases", p_despues_orden: primero.orden })
    expect([primero, ...resto].map(f => f.profile_id)).toEqual(todos.map(f => f.profile_id))

    const antes = (await pedir()).map(f => f.profile_id)
    expect((await profesora.supabase.from("services").insert(["A", "B", "C"].map(title =>
      ({ title, category: "otro", modality: "online", profile_id: profesora.profileId })))).error).toBeNull()
    expect((await pedir()).map(f => f.profile_id)).toEqual(antes)
  })
})
