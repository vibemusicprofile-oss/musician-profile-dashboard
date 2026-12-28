// Huellas y conteos. No imprimen contenido: sólo cantidades y SHA-256.
import { consultar } from "./aislamiento.mjs"

const ident = nombre => `"${nombre.replaceAll('"', '""')}"`
const texto = valor => `'${valor.replaceAll("'", "''")}'`

/** Columnas de cada tabla. Se captura en 0017 y después se compara SÓLO con esas columnas. */
export function columnasDe(contenedor, esquemas, opciones) {
  const lista = esquemas.map(texto).join(",")
  return JSON.parse(consultar(contenedor, `
    select coalesce(json_object_agg(tabla, columnas), '{}') from (
      select format('%I.%I', n.nspname, c.relname) tabla, json_agg(a.attname order by a.attname) columnas
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
      where c.relkind in ('r','p') and n.nspname in (${lista})
      group by 1) t;`, opciones))
}

export function huellaDeDatos(contenedor, columnas, opciones) {
  const partes = Object.entries(columnas).map(([tabla, cols]) => {
    const fila = `jsonb_build_array(${cols.map(c => `to_jsonb(t.${ident(c)})`).join(",")})`
    return `select ${texto(tabla)} as tabla, count(*) as filas,
      encode(sha256(convert_to(coalesce(string_agg(h, '' order by h collate "C"), ''), 'UTF8')), 'hex') as sha
      from (select encode(sha256(convert_to(${fila}::text, 'UTF8')), 'hex') as h from ${tabla} t) x`
  })
  // Zona horaria fija: la representación de timestamptz no depende del servidor.
  return JSON.parse(consultar(contenedor, `set timezone = 'UTC';
    select json_object_agg(tabla, json_build_object('filas', filas, 'sha', sha)) from (${partes.join(" union all ")}) t;`, opciones))
}

export function compararDatos(a, b) {
  const salida = []
  for (const tabla of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (!a[tabla] || !b[tabla]) salida.push(`${tabla}: falta en ${a[tabla] ? "destino" : "origen"}`)
    else if (a[tabla].filas !== b[tabla].filas) salida.push(`${tabla}: ${a[tabla].filas} → ${b[tabla].filas} filas`)
    else if (a[tabla].sha !== b[tabla].sha) salida.push(`${tabla}: mismas filas, contenido distinto`)
  }
  return salida
}

/** Esquema como lista de objetos con permisos, sin depender del orden físico de columnas ni ACL. */
export function esquemaDe(contenedor, esquemas, opciones) {
  const lista = esquemas.map(texto).join(",")
  const permisos = (acl, tipo, dueno) => `(select string_agg(coalesce(r.rolname,'PUBLIC')||'='||x.privilege_type||x.is_grantable,
    ',' order by coalesce(r.rolname,'PUBLIC'), x.privilege_type, x.is_grantable)
    from aclexplode(coalesce(${acl}, acldefault(${tipo}, ${dueno}))) x left join pg_roles r on r.oid = x.grantee)`
  return consultar(contenedor, `set search_path = pg_catalog;
    select linea from (
      select format('tabla %s.%s rls=%s forzada=%s dueno=%s %s', n.nspname, c.relname, c.relrowsecurity,
        c.relforcerowsecurity, c.relowner::regrole, ${permisos("c.relacl", "'r'::\"char\"", "c.relowner")}) linea
      from pg_class c join pg_namespace n on n.oid = c.relnamespace where c.relkind in ('r','p','v') and n.nspname in (${lista})
      union all
      select format('columna %s.%s.%s %s nulo=%s def=%s acl=%s', n.nspname, c.relname, a.attname,
        format_type(a.atttypid, a.atttypmod), not a.attnotnull, pg_get_expr(d.adbin, d.adrelid),
        (select string_agg(coalesce(r.rolname,'PUBLIC')||'='||x.privilege_type, ',' order by r.rolname, x.privilege_type)
          from aclexplode(a.attacl) x left join pg_roles r on r.oid = x.grantee))
      from pg_attribute a join pg_class c on c.oid = a.attrelid join pg_namespace n on n.oid = c.relnamespace
      left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
      where a.attnum > 0 and not a.attisdropped and c.relkind in ('r','p','v') and n.nspname in (${lista})
      union all
      select format('restriccion %s %s %s valida=%s', k.conrelid::regclass, k.conname, pg_get_constraintdef(k.oid), k.convalidated)
      from pg_constraint k join pg_namespace n on n.oid = k.connamespace where k.conrelid <> 0 and n.nspname in (${lista})
      union all
      select 'indice ' || pg_get_indexdef(i.indexrelid) from pg_index i join pg_class c on c.oid = i.indrelid
      join pg_namespace n on n.oid = c.relnamespace where c.relkind in ('r','p') and n.nspname in (${lista})
      union all
      select format('politica %s.%s %s %s %s %s %s %s', schemaname, tablename, policyname, permissive,
        array(select unnest(roles) order by 1), cmd, qual, with_check) from pg_policies where schemaname in (${lista})
      union all
      select format('trigger %s activo=%s', pg_get_triggerdef(t.oid), t.tgenabled) from pg_trigger t join pg_class c on c.oid = t.tgrelid
      join pg_namespace n on n.oid = c.relnamespace where not t.tgisinternal and n.nspname in (${lista})
      union all
      select format('funcion %s dueno=%s %s %s', p.oid::regprocedure, p.proowner::regrole, md5(pg_get_functiondef(p.oid)),
        ${permisos("p.proacl", "'f'::\"char\"", "p.proowner")})
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where p.prokind in ('f','p') and n.nspname in (${lista})
        and not exists(select 1 from pg_depend e where e.objid = p.oid and e.deptype = 'e')
      union all
      select format('secuencia %s.%s %s', n.nspname, c.relname, ${permisos("c.relacl", "'s'::\"char\"", "c.relowner")})
      from pg_class c join pg_namespace n on n.oid = c.relnamespace where c.relkind = 'S' and n.nspname in (${lista})
    ) x order by linea collate "C";`, opciones).split(/\n(?=(?:tabla|columna|restriccion|indice|politica|trigger|funcion|secuencia) )/)
}

export function compararEsquema(a, b) {
  const A = new Set(a), B = new Set(b)
  return { faltan: a.filter(x => !B.has(x)), sobran: b.filter(x => !A.has(x)) }
}

export function secuenciasDe(contenedor, esquemas, opciones) {
  return consultar(contenedor, `select coalesce(string_agg(format('%s.%s=%s', schemaname, sequencename, last_value), E'\\n'
    order by schemaname, sequencename), '') from pg_sequences where schemaname in (${esquemas.map(texto).join(",")});`, opciones)
}
