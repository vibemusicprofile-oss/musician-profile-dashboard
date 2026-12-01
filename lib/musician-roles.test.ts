import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { groupCategories, PRODUCT_CATEGORIES, SERVICE_CATEGORIES } from "./catalog"
import { parseDirectoryFilters } from "./directory"
import {
  MUSICIAN_ROLES,
  ROLE_FAMILIES,
  matchesRoleFilter,
  parseMusicianRoles,
  rolesCoveredBy,
} from "./musician-roles"

const sql = readFileSync("supabase/migrations/0074_familias_de_roles.sql", "utf8")
const idsDe = (texto: string) => [...texto.matchAll(/'([^']+)'/g)].map((m) => m[1])

describe("roles por familia", () => {
  it("conserva los ids y las etiquetas que ya están guardados", () => {
    const etiqueta = Object.fromEntries(MUSICIAN_ROLES.map((rol) => [rol.id, rol.label]))
    expect(etiqueta).toMatchObject({
      autores: "Autor", compositores: "Compositor", arreglistas: "Arreglista", directores: "Director",
      productores: "Productor", mezclas: "Mezcla", masters: "Master", musicos: "Músico",
    })
  })

  it("no repite ids ni etiquetas, y cada especialidad existe en su misma familia", () => {
    expect(new Set(MUSICIAN_ROLES.map((rol) => rol.id)).size).toBe(MUSICIAN_ROLES.length)
    expect(new Set(MUSICIAN_ROLES.map((rol) => rol.label)).size).toBe(MUSICIAN_ROLES.length)
    for (const rol of MUSICIAN_ROLES) {
      for (const id of rol.includes ?? []) {
        expect(MUSICIAN_ROLES.find((otro) => otro.id === id)?.family).toBe(rol.family)
      }
    }
  })

  it("un filtro general incluye sus especialidades, pero no al revés", () => {
    expect(matchesRoleFilter(["djs"], "musicos")).toBe(true)
    expect(matchesRoleFilter(["musicos"], "djs")).toBe(false)
    expect(matchesRoleFilter(["xr-3d"], "familia-visual")).toBe(true)
    expect(matchesRoleFilter(["autores"], "familia-visual")).toBe(false)
    expect(matchesRoleFilter(["autores"], "inventado")).toBe(false)
  })

  it("lee perfiles antiguos y nuevos, y descarta lo desconocido", () => {
    expect(parseMusicianRoles("interpretes")).toEqual(["musicos"])
    expect(parseMusicianRoles(["djs", "inventado", "autores", "djs"])).toEqual(["autores", "djs"])
  })

  it("el directorio acepta familias en la URL", () => {
    expect(parseDirectoryFilters({ rol: "familia-visual" }).rol).toBe("familia-visual")
    expect(parseDirectoryFilters({ rol: "familia-inventada" }).rol).toBe("")
  })
})

describe("el código y 0074 describen los mismos roles", () => {
  it("el check admite exactamente los roles de la app", () => {
    const check = sql.match(/check \(musician_roles <@ array\[([^\]]+)\]/)?.[1] ?? ""
    expect(idsDe(check).sort()).toEqual(MUSICIAN_ROLES.map((rol) => rol.id).sort())
  })

  it("roles_que_abarca coincide con rolesCoveredBy", () => {
    const enSql = Object.fromEntries(
      [...sql.matchAll(/when '([^']+)' then array\[([^\]]+)\]::text\[\]/g)].map((m) => [m[1], idsDe(m[2])]),
    )
    const enCodigo = Object.fromEntries([
      ...ROLE_FAMILIES.map((familia) => familia.id as string),
      ...MUSICIAN_ROLES.filter((rol) => rol.includes?.length).map((rol) => rol.id as string),
    ].map((id) => [id, rolesCoveredBy(id)]))
    expect(enSql).toEqual(enCodigo)
  })
})

describe("rubros de la tienda", () => {
  it("conserva los ids guardados", () => {
    expect(PRODUCT_CATEGORIES.map((c) => c.id)).toEqual(expect.arrayContaining([
      "ropa", "musica-fisica", "accesorios", "instrumentos", "arte", "digital", "entradas", "otro"]))
    expect(SERVICE_CATEGORIES.map((c) => c.id)).toEqual(expect.arrayContaining([
      "clases", "produccion", "mezcla-master", "composicion", "sesion", "shows", "alquiler", "otro"]))
  })

  it("cada grupo aparece una sola vez y no se pierde ningún rubro", () => {
    for (const lista of [PRODUCT_CATEGORIES, SERVICE_CATEGORIES]) {
      const grupos = groupCategories<{ id: string; group: string }>(lista)
      expect(new Set(grupos.map((g) => g.group)).size).toBe(grupos.length)
      expect(grupos.flatMap((g) => g.items.map((c) => c.id))).toEqual(lista.map((c) => c.id))
    }
  })
})
