import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import {
  argumentosGuardar,
  borradorVacio,
  hoyEnLima,
  jobPostingJsonLd,
  leerConvocatoria,
  leerFiltros,
  mensajeDeErrorConvocatoria,
  textoPago,
  validarConvocatoria,
  validarMensaje,
  type BorradorConvocatoria,
} from "./convocatorias"
import { MUSICIAN_ROLES } from "./musician-roles"

const sql = readFileSync("supabase/migrations/0079_convocatorias.sql", "utf8")

const FILA = {
  id: "2b1f6a1e-0000-4000-8000-000000000001",
  profile_id: "2b1f6a1e-0000-4000-8000-000000000002",
  titulo: " Busco bajista ",
  descripcion: "Ensayamos los sábados en Lima, buscamos bajista con experiencia.",
  tipo: "integrante",
  roles: ["instrumentistas", "inventado"],
  ciudad: "Lima",
  modalidad: "presencial",
  pago: "monto",
  monto: "150.00",
  moneda: "PEN",
  pago_unidad: "fecha",
  fecha_limite: "2027-01-31",
  creada_at: "2026-12-20T10:00:00Z",
  estado: "abierta",
  autor_username: "losficticios",
  autor_nombre: "Los Ficticios",
  autor_tipo: "band",
}

const borrador = (cambios: Partial<BorradorConvocatoria> = {}): BorradorConvocatoria => ({
  ...borradorVacio(),
  titulo: "Busco bajista para banda",
  descripcion: "Ensayamos los sábados en Lima y buscamos bajista con experiencia en vivo.",
  roles: ["instrumentistas"],
  ciudad: "Lima",
  ...cambios,
})

describe("convocatorias", () => {
  it("los roles permitidos en la base son los de lib/musician-roles", () => {
    const bloque = sql.slice(sql.indexOf("roles <@ array["), sql.indexOf("]::text[]),"))
    const ids = [...bloque.matchAll(/'([^']+)'/g)].map(m => m[1])
    expect(ids.sort()).toEqual(MUSICIAN_ROLES.map(rol => rol.id).sort())
  })

  it("lee una fila de forma defensiva", () => {
    const c = leerConvocatoria(FILA)!
    expect(c).toMatchObject({ titulo: "Busco bajista", roles: ["instrumentistas"], monto: 150, unidad: "fecha" })
    expect(c.autor).toEqual({ username: "losficticios", nombre: "Los Ficticios", esGrupo: true })
    expect(leerConvocatoria({ ...FILA, tipo: "inventado" })).toBeNull()
    expect(leerConvocatoria({ ...FILA, autor_username: null })).toBeNull()
    expect(leerConvocatoria({ ...FILA, autor_username: undefined, autor: { username: "x", is_suspended: true } })).toBeNull()
    // Monto incompleto: no se inventa una cifra.
    const incompleta = leerConvocatoria({ ...FILA, moneda: null })!
    expect(incompleta.pago).toBe("a_convenir")
    expect(incompleta.monto).toBeUndefined()
  })

  it("describe el pago sin ambigüedad", () => {
    expect(textoPago(leerConvocatoria(FILA)!)).toBe("PEN 150 por fecha")
    expect(textoPago({ pago: "sin_pago" })).toBe("Colaboración sin pago")
    expect(textoPago({ pago: "a_convenir" })).toBe("Pago a convenir")
  })

  it("los filtros de la URL ignoran valores desconocidos", () => {
    expect(leerFiltros({ tipo: "show", rol: "familia-sonido", modalidad: "nada", pago: ["sin_pago", "monto"], q: "  bajo " }))
      .toEqual({ q: "bajo", ciudad: "", tipo: "show", rol: "familia-sonido", modalidad: "", pago: "sin_pago" })
  })

  it("valida igual que la base antes de guardar", () => {
    expect(validarConvocatoria(borrador(), "2026-12-28")).toEqual({})
    expect(Object.keys(validarConvocatoria(borrador({ titulo: "Hola", roles: [], ciudad: "" }), "2026-12-28")).sort())
      .toEqual(["ciudad", "roles", "titulo"])
    expect(validarConvocatoria(borrador({ modalidad: "remota", ciudad: "" }), "2026-12-28")).toEqual({})
    expect(validarConvocatoria(borrador({ pago: "monto", monto: "0" }), "2026-12-28")).toHaveProperty("monto")
    expect(validarConvocatoria(borrador({ fechaLimite: "2026-12-27" }), "2026-12-28")).toHaveProperty("fechaLimite")
    expect(validarConvocatoria(borrador({ fechaLimite: "2028-01-01" }), "2026-12-28")).toHaveProperty("fechaLimite")
    // Editar sin tocar una fecha que ya venció no bloquea el resto de cambios.
    expect(validarConvocatoria(borrador({ fechaLimite: "2026-01-01" }), "2026-12-28", "2026-01-01")).toEqual({})
    expect(validarMensaje("corto")).not.toBeNull()
    expect(validarMensaje("Toco bajo hace diez años, tengo equipo.")).toBeNull()
  })

  it("no envía monto ni moneda cuando no hay pago", () => {
    const args = argumentosGuardar(borrador({ pago: "a_convenir", monto: "99" }), { profileId: "p" })
    expect(args).toMatchObject({ p_id: null, p_profile_id: "p", p_monto: null, p_moneda: null, p_pago_unidad: null })
    expect(argumentosGuardar(borrador({ pago: "monto", monto: "12,5" }), { id: "c" }).p_monto).toBe(12.5)
  })

  it("JobPosting sólo con pago concreto", () => {
    const pagada = jobPostingJsonLd(leerConvocatoria(FILA)!)!
    expect(pagada).toMatchObject({ "@type": "JobPosting", validThrough: "2027-01-31T23:59:59-05:00",
      baseSalary: { currency: "PEN", value: { value: 150, unitText: "DAY" } } })
    expect(pagada.hiringOrganization["@type"]).toBe("MusicGroup")
    expect(jobPostingJsonLd(leerConvocatoria({ ...FILA, pago: "sin_pago", monto: null, moneda: null })!)).toBeNull()
    expect(jobPostingJsonLd(leerConvocatoria({ ...FILA, pago: "a_convenir" })!)).toBeNull()
  })

  it("nunca muestra el texto de Postgres", () => {
    const interno = { code: "XX000", message: 'relation "public.convocatorias" does not exist' }
    expect(mensajeDeErrorConvocatoria(interno, "guardar")).not.toContain("convocatorias")
    expect(mensajeDeErrorConvocatoria({ code: "42501", message: "convocatoria_no_disponible" }, "postular"))
      .toBe("Esta convocatoria ya no recibe postulaciones.")
    expect(mensajeDeErrorConvocatoria({ message: "limite_de_escritura: x" }, "guardar")).toContain("Espera")
  })

  it("la fecha de hoy es la de Lima", () => {
    expect(hoyEnLima(new Date("2027-01-01T03:00:00Z"))).toBe("2026-12-31")
  })
})
