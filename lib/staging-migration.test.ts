import { describe, expect, it } from "vitest"
import { prepararMigracionProduccion, prepararMigracionStaging } from "../scripts/preparar-migracion-staging.mjs"
import { prepararLoteProduccion } from "../scripts/preparar-migraciones-produccion.mjs"

describe("preparación cerrada de migraciones de staging", () => {
  it("acepta comentarios, cadenas y funciones con palabras de transacción", () => {
    const sql = `-- comentario inicial\nBEGIN;
/* externo /* anidado */ */
create function ejemplo() returns text language sql as $body$ select 'commit; rollback;' $body$;
select E'comilla\\\'; begin;', 'it''s commit;', "commit;";
COMMIT; -- comentario final`
    expect(() => prepararMigracionStaging("0071", "ejemplo", sql)).not.toThrow()
  })

  it.each([
    "create table ejemplo(id int);",
    "begin; create table ejemplo(id int); rollback;",
    "begin; create table ejemplo(id int); commit; begin; select 1; commit;",
    "begin; commit;",
    "begin; select 1; commit; select 2;",
    "begin; set standard_conforming_strings = off; select 1; commit;",
    "begin; select 1; savepoint salto; commit;",
    "begin; select 'sin cerrar; commit;",
    "begin; do $body$ sin cerrar; commit;",
    "begin; select 1; commit; /* sin cerrar",
  ])("rechaza SQL ambiguo o capaz de salir de la transacción: %s", sql => {
    expect(() => prepararMigracionStaging("0071", "ejemplo", sql)).toThrow()
  })

  it("rechaza identificadores que no sean de migración", () => {
    expect(() => prepararMigracionStaging("71", "ejemplo", "begin; select 1; commit;")).toThrow()
    expect(() => prepararMigracionStaging("0000", "ejemplo", "begin; select 1; commit;")).toThrow()
    expect(() => prepararMigracionStaging("0071", "nombre'; --", "begin; select 1; commit;")).toThrow()
  })
})

describe("preparación offline de migraciones de producción", () => {
  it("envuelve una migración histórica sin transacción en una operación guardada", () => {
    const sql = prepararMigracionProduccion("0018", "historica", "create table ejemplo(id int);\n")
    expect(sql.match(/^begin;$/gm)).toHaveLength(1)
    expect(sql.match(/^commit;$/gm)).toHaveLength(1)
    expect(sql).toContain("set local lock_timeout = '5s';")
    expect(sql).toContain("pg_advisory_xact_lock")
    expect(sql).toContain("distinct from '0017'")
    expect(sql).toContain("values ('0018', 'historica', array['create table ejemplo(id int);\n'])")
  })

  it("conserva una envoltura existente y rechaza control transaccional interno", () => {
    const sql = prepararMigracionProduccion("0018", "envoltura", "begin; select 1; commit;")
    expect(sql.match(/^begin;$/gm)).toHaveLength(1)
    expect(sql).toContain("select 1;")
    expect(() => prepararMigracionProduccion("0018", "salida", "create table x(id int); commit;" )).toThrow()
    expect(() => prepararMigracionProduccion("0018", "salto", "begin; savepoint x; commit;" )).toThrow()
  })

  it("exige exactamente las 59 versiones consecutivas en orden", () => {
    const migrations = Array.from({ length: 59 }, (_, index) => ({
      version: String(index + 18).padStart(4, "0"), name: `m_${index}`, sql: "select 1;",
    }))
    const batch = prepararLoteProduccion(migrations)
    expect(batch.match(/^\\echo Aplicando /gm)).toHaveLength(59)
    expect(batch.match(/^begin;$/gm)).toHaveLength(59)
    expect(() => prepararLoteProduccion(migrations.slice(1))).toThrow()
    expect(() => prepararLoteProduccion([migrations[1], migrations[0], ...migrations.slice(2)])).toThrow()
  })

  it("reanuda desde una versión explícita y exige un inicio válido", () => {
    const migrations = Array.from({ length: 59 }, (_, index) => ({
      version: String(index + 18).padStart(4, "0"), name: `m_${index}`, sql: "select 1;",
    }))
    const retry = prepararLoteProduccion(migrations, "0060")
    expect(retry.match(/^\\echo Aplicando /gm)).toHaveLength(17)
    expect(retry).toContain("count(*) <> 60")
    expect(retry).toContain("max(version) is distinct from '0059'")
    expect(() => prepararLoteProduccion(migrations, "0017")).toThrow()
    expect(() => prepararLoteProduccion(migrations, "0077")).toThrow()
    expect(() => prepararLoteProduccion(migrations, "60")).toThrow()

    const malformedEarlierSource = migrations.map(item => ({ ...item }))
    malformedEarlierSource[0].sql = "begin; select 1; rollback;"
    expect(() => prepararLoteProduccion(malformedEarlierSource, "0060")).toThrow()
  })
})
