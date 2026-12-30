// Servidor falso de PostgREST/GoTrue para las pruebas E2E.
//
// POR QUÉ EXISTE
// El perfil público de Vibe se arma con varias consultas encadenadas
// (resolveProfileByUsername → profiles → profile_blocks → catálogo). Mockear
// eso desde el navegador con `page.route` sólo cubre la mitad: en cuanto una
// consulta se hace desde el servidor (generateMetadata, sitemap, y el render
// en servidor del bloque D) el navegador no la ve y no hay nada que
// interceptar.
//
// La solución que sí cubre las dos mitades es apuntar `NEXT_PUBLIC_SUPABASE_URL`
// a este proceso. Entonces TODO —Server Components, metadatos, sitemap y el
// cliente— habla con un PostgREST de mentira que sirve `datos.json`. Sin
// Docker, sin credenciales, sin datos reales y sin red: es reproducible en
// cualquier máquina y en CI.
//
// ALCANCE DELIBERADO: implementa exactamente el subconjunto de PostgREST que
// esta aplicación usa (select con embeds, filtros por operador, or, order,
// limit, offset y la negociación de "un solo objeto"). No pretende ser
// PostgREST: pretende ser suficiente y honesto. Lo que no entiende lo dice
// en la salida, para que una consulta nueva no falle en silencio.
//
// Uso: node tests/e2e/fixtures/servidor-supabase.mjs [puerto]

import { createServer } from "node:http"
import { createHmac, timingSafeEqual } from "node:crypto"
import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { dirname, join } from "node:path"

const AQUI = dirname(fileURLToPath(import.meta.url))
// Igual que `roles_que_abarca` (0074). Se lee de la migración para que el
// servidor de mentira no pueda quedar con una regla distinta de la real.
const SQL_ROLES = readFileSync(new URL("../../../supabase/migrations/0074_familias_de_roles.sql", import.meta.url), "utf8")
const ROLES_POR_FILTRO = new Map([...SQL_ROLES.matchAll(/when '([^']+)' then array\[([^\]]+)\]::text\[\]/g)]
  .map(([, filtro, lista]) => [filtro, [...lista.matchAll(/'([^']+)'/g)].map(m => m[1])]))
const rolesQueAbarca = filtro => ROLES_POR_FILTRO.get(filtro) ?? [filtro]

const PUERTO = Number(process.argv[2] ?? process.env.E2E_SUPABASE_PORT ?? 54999)
const CLAVE_RATE_LIMIT = process.env.ANONYMOUS_RATE_LIMIT_KEY ?? ""
const ID_CLAVE_RATE_LIMIT = process.env.ANONYMOUS_RATE_LIMIT_KEY_ID ?? ""
const DOMINIO_RATE_LIMIT = "vibe-anonymous-rate-limit\n"
const ventanasRateLimit = new Map()

/** @type {Record<string, Record<string, unknown>[]>} */
const DATOS = JSON.parse(readFileSync(join(AQUI, "datos.json"), "utf8"))

// Control por IPC sólo al arrancarlo como hijo del smoke de Workers. No hay
// endpoint HTTP de escritura ni cambio persistente de fixtures.
process.on("message", (message) => {
  if (message?.type !== "smoke-profile") return
  const profile = DATOS.profiles.find(p => p.username === "artista_prueba")
  profile.is_suspended = message.suspended === true
  profile.content_version = Number(message.version)
  const hero = DATOS.profile_blocks.find(b => b.profile_id === profile.id && b.block_type === "hero")
  hero.content.tagline = `Publicación local ${profile.content_version}`
  process.send?.({ type: "smoke-updated" })
})

// Las tablas que la app puede consultar. Una tabla ausente devuelve [] (que es
// lo que devolvería Postgres con RLS cerrada), nunca un error de red.
function tabla(nombre) {
  const filas = DATOS[nombre]
  return Array.isArray(filas) ? filas.map((f) => ({ ...f })) : []
}

// Relaciones que la app pide como recurso embebido (`profiles ( ... )`).
// clave: `${tablaBase}.${nombreEmbebido}`
const RELACIONES = {
  "products.profiles": { tipo: "uno", columnaLocal: "seller_id", tablaDestino: "profiles", columnaDestino: "id" },
  "services.profiles": { tipo: "uno", columnaLocal: "profile_id", tablaDestino: "profiles", columnaDestino: "id" },
  "music_feed.profiles": { tipo: "uno", columnaLocal: "profile_id", tablaDestino: "profiles", columnaDestino: "id" },
  "profile_blocks.profiles": { tipo: "uno", columnaLocal: "profile_id", tablaDestino: "profiles", columnaDestino: "id" },
  "feed_posts.profiles": { tipo: "uno", columnaLocal: "profile_id", tablaDestino: "profiles", columnaDestino: "id" },
  "profiles.profile_blocks": { tipo: "muchos", columnaLocal: "id", tablaDestino: "profile_blocks", columnaDestino: "profile_id" },
  "profiles.products": { tipo: "muchos", columnaLocal: "id", tablaDestino: "products", columnaDestino: "seller_id" },
  "profiles.services": { tipo: "muchos", columnaLocal: "id", tablaDestino: "services", columnaDestino: "profile_id" },
}

// ─── Parseo del `select` ─────────────────────────────────────────────────────

/** Corta por comas de primer nivel, respetando los paréntesis de los embeds. */
function partirNivelSuperior(texto) {
  const partes = []
  let actual = ""
  let profundidad = 0
  for (const c of texto) {
    if (c === "(") profundidad++
    if (c === ")") profundidad--
    if (c === "," && profundidad === 0) {
      partes.push(actual)
      actual = ""
      continue
    }
    actual += c
  }
  if (actual.trim()) partes.push(actual)
  return partes.map((p) => p.trim()).filter(Boolean)
}

/**
 * `id, username, profiles!inner ( a, b )` →
 * { columnas: ["id","username"], embeds: [{ nombre:"profiles", interno:true, select:"a, b" }] }
 */
function parsearSelect(select) {
  const columnas = []
  const embeds = []
  if (!select || select.trim() === "*") return { columnas: ["*"], embeds }

  for (const parte of partirNivelSuperior(select)) {
    const conParentesis = parte.indexOf("(")
    if (conParentesis === -1) {
      columnas.push(parte)
      continue
    }
    const cabecera = parte.slice(0, conParentesis).trim()
    const interno = cabecera.includes("!inner")
    const nombre = cabecera.replace("!inner", "").trim()
    const interior = parte.slice(conParentesis + 1, parte.lastIndexOf(")"))
    embeds.push({ nombre, interno, select: interior })
  }
  return { columnas, embeds }
}

function proyectar(fila, columnas) {
  if (columnas.length === 0 || columnas.includes("*")) return { ...fila }
  const salida = {}
  for (const columna of columnas) {
    // `alias:columna` — la app no lo usa hoy, pero cuesta cuatro líneas.
    const [izquierda, derecha] = columna.includes(":") ? columna.split(":") : [columna, columna]
    salida[izquierda.trim()] = fila[derecha.trim()] ?? null
  }
  return salida
}

// ─── Filtros ─────────────────────────────────────────────────────────────────

function normalizarLiteral(bruto) {
  if (bruto === "null") return null
  if (bruto === "true") return true
  if (bruto === "false") return false
  const sinComillas = bruto.replace(/^"|"$/g, "")
  return sinComillas
}

function comparar(valor, operador, bruto) {
  const esperado = normalizarLiteral(bruto)
  switch (operador) {
    case "eq":
      return String(valor) === String(esperado)
    case "neq":
      return String(valor) !== String(esperado)
    case "is":
      return esperado === null ? valor === null || valor === undefined : valor === esperado
    case "gt":
      return typeof valor === "string" ? valor > String(esperado) : Number(valor) > Number(esperado)
    case "gte":
      return Number(valor) >= Number(esperado)
    case "lt":
      // También sirve para fechas ISO: la comparación de cadenas es correcta.
      return typeof valor === "string" ? valor < String(esperado) : Number(valor) < Number(esperado)
    case "lte":
      return typeof valor === "string" ? valor <= String(esperado) : Number(valor) <= Number(esperado)
    case "in": {
      const lista = String(esperado).replace(/^\(|\)$/g, "").split(",").map((v) => normalizarLiteral(v.trim()))
      return lista.some((v) => String(v) === String(valor))
    }
    case "like":
    case "ilike": {
      const patron = String(esperado).replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/%/g, ".*")
      return new RegExp(`^${patron}$`, operador === "ilike" ? "i" : "").test(String(valor ?? ""))
    }
    case "cs": // contains, para arreglos
      return Array.isArray(valor) && String(esperado).replace(/^\{|\}$/g, "").split(",").every((v) => valor.includes(v))
    default:
      console.warn(`[servidor-supabase] operador no soportado: ${operador}`)
      return true
  }
}

/** `not.is.null` / `eq.x` → aplica la negación si viene con prefijo `not.`. */
function aplicarCondicion(fila, columna, expresion) {
  const negado = expresion.startsWith("not.")
  const limpia = negado ? expresion.slice(4) : expresion
  const punto = limpia.indexOf(".")
  const operador = punto === -1 ? "eq" : limpia.slice(0, punto)
  const bruto = punto === -1 ? limpia : limpia.slice(punto + 1)
  const resultado = comparar(fila[columna], operador, bruto)
  return negado ? !resultado : resultado
}

/** `or=(user_id.eq.X,owner_user_id.eq.Y)` */
function aplicarOr(fila, expresion) {
  const interior = expresion.replace(/^\(|\)$/g, "")
  return partirNivelSuperior(interior).some((termino) => {
    const punto = termino.indexOf(".")
    if (punto === -1) return false
    return aplicarCondicion(fila, termino.slice(0, punto), termino.slice(punto + 1))
  })
}

const PARAMETROS_RESERVADOS = new Set(["select", "order", "limit", "offset", "on_conflict", "columns"])

// ─── Consulta ────────────────────────────────────────────────────────────────

function consultar(nombreTabla, params) {
  const { columnas, embeds } = parsearSelect(params.get("select") ?? "*")
  let filas = tabla(nombreTabla)

  for (const [clave, valor] of params.entries()) {
    if (PARAMETROS_RESERVADOS.has(clave)) continue
    if (clave === "or") {
      filas = filas.filter((fila) => aplicarOr(fila, valor))
      continue
    }
    filas = filas.filter((fila) => aplicarCondicion(fila, clave, valor))
  }

  const orden = params.get("order")
  if (orden) {
    // `created_at.desc.nullslast` → columna + dirección.
    const [columna, direccion = "asc"] = orden.split(".")
    const factor = direccion.startsWith("desc") ? -1 : 1
    filas.sort((a, b) => {
      const va = a[columna]
      const vb = b[columna]
      if (va === vb) return 0
      return (va > vb ? 1 : -1) * factor
    })
  }

  // Los embeds se resuelven ANTES del recorte, porque `!inner` puede descartar
  // filas (es un join interno, no una decoración).
  filas = filas.map((fila) => {
    const proyectada = proyectar(fila, columnas)
    for (const embed of embeds) {
      const relacion = RELACIONES[`${nombreTabla}.${embed.nombre}`]
      if (!relacion) {
        console.warn(`[servidor-supabase] relación desconocida: ${nombreTabla}.${embed.nombre}`)
        proyectada[embed.nombre] = relacion?.tipo === "muchos" ? [] : null
        continue
      }
      const { columnas: columnasEmbed } = parsearSelect(embed.select)
      const destino = tabla(relacion.tablaDestino).filter(
        (d) => String(d[relacion.columnaDestino]) === String(fila[relacion.columnaLocal])
      )
      proyectada[embed.nombre] =
        relacion.tipo === "muchos"
          ? destino.map((d) => proyectar(d, columnasEmbed))
          : destino[0]
            ? proyectar(destino[0], columnasEmbed)
            : null
    }
    // `!inner` sin coincidencia descarta la fila.
    for (const embed of embeds) {
      if (!embed.interno) continue
      const v = proyectada[embed.nombre]
      if (v === null || (Array.isArray(v) && v.length === 0)) return null
    }
    return proyectada
  })
  filas = filas.filter(Boolean)

  const offset = Number(params.get("offset") ?? 0)
  const limite = params.get("limit") ? Number(params.get("limit")) : undefined
  return limite === undefined ? filas.slice(offset) : filas.slice(offset, offset + limite)
}

/** `song_row` (0086), con una segunda canción que sólo existe aquí para probar la cola. */
function filasDeCancion() {
  return tabla("music_feed").flatMap(pista => {
    const autor = tabla("profiles").find(p => p.id === pista.profile_id)
    if (!autor || autor.is_suspended === true) return []
    const fila = { ...pista, artist_name: autor.display_name, username: autor.username, is_group: autor.profile_type === "band", plays: 3, likes: 1 }
    return [fila, { ...fila, id: "00000000-0000-0000-0000-000000000049", title: "Segunda Pista de Prueba", audio_url: "https://ejemplo.r2.dev/audio/segunda.mp3" }]
  })
}

// ─── RPC simuladas ───────────────────────────────────────────────────────────

/** Cuerpo JSON de la petición, o null si no lo hay. */
function leerCuerpo(req) {
  return new Promise((resolve) => {
    let texto = ""
    req.on("data", (trozo) => {
      texto += trozo
    })
    req.on("end", () => {
      try {
        resolve(texto ? JSON.parse(texto) : null)
      } catch {
        resolve(null)
      }
    })
  })
}

/**
 * Equivalente en JavaScript de `public.descubrimiento_perfiles` (migración
 * 0012): una fila por perfil, con su conteo y sus categorías, excluyendo
 * perfiles suspendidos e ítems inactivos.
 *
 * Existe para que las pruebas ejerciten el camino PREFERIDO del código (el
 * RPC) y no sólo el respaldo. Si esta función y la SQL divergen, lo que se
 * prueba deja de ser lo que corre en producción — por eso las reglas están
 * escritas acá igual de explícitas que en el .sql.
 */
function descubrimientoPerfiles(tipo, limite, conIdentidad = false, cursor) {
  const esProductos = tipo === "productos"
  if (!esProductos && tipo !== "servicios") return []
  const items = esProductos ? tabla("products") : tabla("services")
  const columnaPerfil = esProductos ? "seller_id" : "profile_id"
  const perfiles = tabla("profiles")

  const porUsuario = new Map()
  for (const item of items) {
    if (item.is_active === false) continue
    const perfil = perfiles.find((p) => String(p.id) === String(item[columnaPerfil]))
    if (!perfil || perfil.is_suspended === true || !perfil.username) continue

    const actual = porUsuario.get(perfil.username) ?? {
      ...(conIdentidad ? { profile_id: perfil.id } : {}),
      username: perfil.username,
      display_name: perfil.display_name,
      profile_type: perfil.profile_type,
      musician_roles: perfil.musician_roles,
      categorias: [],
      total: 0,
    }
    actual.total += 1
    if (typeof item.category === "string" && item.category && !actual.categorias.includes(item.category)) {
      actual.categorias.push(item.category)
    }
    porUsuario.set(perfil.username, actual)
  }

  return [...porUsuario.values()]
    .filter(row => !cursor || (cursor.total > 0 && typeof cursor.username === "string" &&
      (row.total < cursor.total || (row.total === cursor.total && row.username > cursor.username))))
    .sort((a, b) => b.total - a.total || a.username.localeCompare(b.username))
    .slice(0, Math.min(Math.max(Number(limite ?? 60), 1), 100))
}

/** Réplica de `descubrimiento_perfiles_filtrado` (0073). El sorteo es el propio id. */
function descubrimientoFiltrado(tipo, categoria, limite, despues) {
  return descubrimientoPerfiles(tipo, 100, true)
    .filter((fila) => !categoria || fila.categorias.includes(categoria))
    .map((fila) => ({ ...fila, orden: fila.profile_id }))
    .sort((a, b) => a.orden.localeCompare(b.orden))
    .filter((fila) => !despues || fila.orden > despues)
    .slice(0, Math.min(Math.max(Number(limite ?? 60), 1), 100))
}

/**
 * Réplica reducida de `buscar_directorio` (0073): filtros, suspensión y
 * cursor. La relevancia y los errores de tipeo se prueban contra Postgres real
 * en test/database/directorio.test.ts; aquí bastan coincidencias literales.
 */
function buscarDirectorio(c) {
  const limpiar = (v) => String(v ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim()
  const bloques = tabla("profile_blocks").filter((b) => b.is_visible !== false)
  const servicios = tabla("services").filter((s) => s.is_active !== false)
  return tabla("profiles").flatMap((p) => {
    const propios = bloques.filter((b) => b.profile_id === p.id)
    if (p.is_suspended === true || !p.username || propios.length === 0) return []
    const hero = propios.find((b) => b.block_type === "hero")?.content ?? {}
    const generos = propios.filter((b) => b.block_type === "legado").flatMap((b) => b.content?.genres ?? [])
    const ofertas = servicios.filter((s) => s.profile_id === p.id)
    const documento = limpiar([p.display_name, p.username, hero.tagline, hero.location, ...generos,
      ...ofertas.flatMap((s) => [s.title, s.description, s.category])].join(" "))
    const palabras = limpiar(c?.p_texto).split(/[^a-z0-9]+/).filter(Boolean)
    if (!palabras.every((palabra) => documento.includes(palabra))) return []
    if (c?.p_rol && !(c.p_rol === "grupos" ? p.profile_type === "band" : p.musician_roles?.some(rol => rolesQueAbarca(c.p_rol).includes(rol)))) return []
    if (!limpiar(hero.location).includes(limpiar(c?.p_ciudad))) return []
    if (limpiar(c?.p_genero) && !generos.some((g) => limpiar(g).includes(limpiar(c.p_genero)))) return []
    if ((c?.p_categoria || c?.p_modalidad) && !ofertas.some((s) => (!c.p_categoria || s.category === c.p_categoria) &&
      (!c.p_modalidad || s.modality === "ambas" || s.modality === c.p_modalidad))) return []
    return [{
      profile_id: p.id, username: p.username, display_name: p.display_name, profile_type: p.profile_type,
      musician_roles: p.musician_roles, tagline: hero.tagline || null, ubicacion: hero.location || null,
      imagen: hero.image || null, generos, categorias: [...new Set(ofertas.map((s) => s.category))],
      modalidades: [...new Set(ofertas.map((s) => s.modality))], puntaje: 0, orden: p.id,
    }]
  }).sort((a, b) => a.orden.localeCompare(b.orden))
    .filter((fila) => c?.p_despues_orden == null || fila.orden > c.p_despues_orden)
    .slice(0, Math.min(Math.max(Number(c?.p_limite ?? 24), 1), 60))
}

/**
 * Réplica de `publicaciones_publicas_pagina` (0072). Sin Postgres no hay
 * profile_posts: la identidad se deriva de perfil + ítem, que es lo que la
 * tabla garantiza, y la fecha es la del bloque.
 */
function publicacionesPublicas(limite, fecha, id) {
  const perfiles = new Map(tabla("profiles").map((p) => [p.id, p]))
  const filas = tabla("profile_blocks")
    .filter((b) => b.block_type === "publicaciones" && b.is_visible !== false)
    .flatMap((b) => {
      const perfil = perfiles.get(b.profile_id)
      if (!perfil || perfil.is_suspended === true) return []
      return (Array.isArray(b.content?.items) ? b.content.items : [])
        .filter((item) => item?.url && (item.type === "image" || item.type === "video"))
        .map((item) => ({
          id: `${b.profile_id}:${item.id}`, post_key: `${b.profile_id}:${item.id}`, profile_id: perfil.id,
          display_name: perfil.display_name, username: perfil.username, musician_roles: perfil.musician_roles,
          profile_type: perfil.profile_type, media_type: item.type, url: item.url,
          thumbnail: item.thumbnail ?? null, caption: item.caption ?? null,
          published_at: b.created_at ?? "2026-01-01T00:00:00.000Z",
        }))
    })
    .sort((a, b) => b.published_at.localeCompare(a.published_at) || b.id.localeCompare(a.id))
  const sinCursor = fecha == null && id == null
  return filas
    .filter((f) => sinCursor || f.published_at < fecha || (f.published_at === fecha && f.id < id))
    .slice(0, Math.min(Math.max(Number(limite ?? 60), 1), 100))
}

// ─── HTTP ────────────────────────────────────────────────────────────────────

// supabase-js manda apikey/authorization/x-client-info, lo que dispara el
// preflight del navegador. Sin estas cabeceras el navegador descarta la
// respuesta y el cliente ve "failed to fetch".
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,PATCH,PUT,DELETE,OPTIONS,HEAD",
  "Access-Control-Allow-Headers": "*",
  "Access-Control-Expose-Headers": "content-range, content-type",
  "Access-Control-Max-Age": "86400",
}

function responder(res, estado, cuerpo, extra = {}) {
  const texto = typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo)
  res.writeHead(estado, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...CORS,
    ...extra,
  })
  res.end(texto)
}

// Réplica de public_credit_approvals (0063): sólo solicitudes aceptadas que
// coinciden campo a campo con un crédito interno visible de un perfil activo.
// Los datos de prueba no tienen solicitudes, así que hoy devuelve [] y los
// créditos externos siguen visibles, igual que en Postgres.
function aprobacionesDeCreditos(perfilId) {
  const perfiles = new Map((DATOS.profiles ?? []).map(p => [p.id, p]))
  const perfil = perfiles.get(perfilId)
  if (!perfil || perfil.is_suspended) return []
  const creditos = (DATOS.profile_blocks ?? [])
    .filter(b => b.profile_id === perfilId && b.block_type === "credits" && b.is_visible !== false)
    .flatMap(b => Array.isArray(b.content?.credits) ? b.content.credits : [])
  return (DATOS.credit_requests ?? []).filter(r => r.requester_profile_id === perfilId && r.status === "accepted" &&
    perfiles.get(r.owner_profile_id)?.is_suspended === false &&
    creditos.some(c => c?.sourceType === "internal" && c.requestId === r.id && c.id === r.requester_credit_id &&
      c.ownerProfileId === r.owner_profile_id && c.songKey === r.song_key && c.title === r.song_title && c.role === r.role))
    .map(r => ({ request_id: r.id, credit_id: r.requester_credit_id, owner_profile_id: r.owner_profile_id,
      song_key: r.song_key, song_title: r.song_title, role: r.role }))
}

function consumirLimiteAnonimo(cuerpo) {
  const denegado = { is_allowed: false, remaining: 0, retry_after: 60 }
  if (!/^[0-9a-f]{64}$/.test(CLAVE_RATE_LIMIT) || !ID_CLAVE_RATE_LIMIT ||
      typeof cuerpo?.p_payload !== "string" || typeof cuerpo?.p_signature !== "string" ||
      !/^[0-9a-f]{64}$/.test(cuerpo.p_signature)) return denegado
  const esperado = createHmac("sha256", Buffer.from(CLAVE_RATE_LIMIT, "hex"))
    .update(DOMINIO_RATE_LIMIT + cuerpo.p_payload).digest()
  const recibido = Buffer.from(cuerpo.p_signature, "hex")
  if (recibido.length !== esperado.length || !timingSafeEqual(recibido, esperado)) return denegado
  let payload
  try { payload = JSON.parse(cuerpo.p_payload) } catch { return denegado }
  const ahora = Math.floor(Date.now() / 1000)
  if (payload?.version !== 1 || payload.keyId !== ID_CLAVE_RATE_LIMIT ||
      !["oembed", "health"].includes(payload.bucket) ||
      typeof payload.subject !== "string" || !/^[0-9a-f]{64}$/.test(payload.subject) ||
      !Number.isInteger(payload.issuedAt) || Math.abs(ahora - payload.issuedAt) > 30) return denegado

  const clave = `${payload.bucket}:${payload.subject}`
  const limite = payload.bucket === "oembed" ? 30 : 60
  let ventana = ventanasRateLimit.get(clave)
  if (!ventana || ahora >= ventana.inicio + 60) {
    ventana = { inicio: ahora, usados: 0 }
    ventanasRateLimit.set(clave, ventana)
  }
  if (ventana.usados >= limite) {
    return { is_allowed: false, remaining: 0, retry_after: Math.max(1, ventana.inicio + 60 - ahora) }
  }
  ventana.usados++
  return { is_allowed: true, remaining: limite - ventana.usados, retry_after: 0 }
}

const servidor = createServer((req, res) => {
  const url = new URL(req.url ?? "/", `http://127.0.0.1:${PUERTO}`)

  if (req.method === "OPTIONS") {
    res.writeHead(204, CORS)
    return res.end()
  }

  // Sonda de vida para el `webServer` de Playwright.
  if (url.pathname === "/__salud") return responder(res, 200, { estado: "ok" })

  // GoTrue: visitante anónimo, salvo que llegue la sesión ficticia de
  // fixtures/sesion-ficticia.ts. Un 401 en /auth/v1/user es exactamente lo que
  // responde Supabase sin sesión, y es lo que supabase-js espera.
  if (url.pathname.startsWith("/auth/v1/")) {
    if (url.pathname.endsWith("/user")) {
      if (req.headers.authorization === "Bearer sesion-ficticia-e2e") {
        return responder(res, 200, { id: "00000000-0000-0000-0000-0000000000aa", aud: "authenticated",
          role: "authenticated", email: "ficticia@example.test", app_metadata: {}, user_metadata: {},
          created_at: "2026-01-10T12:00:00Z" })
      }
      return responder(res, 401, { message: "Invalid Refresh Token: no session" })
    }
    return responder(res, 200, {})
  }

  if (url.pathname.startsWith("/rest/v1/")) {
    const nombreTabla = decodeURIComponent(url.pathname.slice("/rest/v1/".length)).replace(/\/$/, "")

    // RPC de sólo lectura. Se implementan a conciencia, una por una: si una
    // prueba necesitara otra, aparece acá o falla ruidosamente.
    if (nombreTabla.startsWith("rpc/")) {
      const nombreFuncion = nombreTabla.slice("rpc/".length)
      return leerCuerpo(req).then((cuerpo) => {
        // Música (0086): mismas columnas y misma exclusión de suspendidos que la SQL.
        if (nombreFuncion === "buscar_musica") {
          const q = String(cuerpo?.p_consulta ?? "").toLowerCase()
          return responder(res, 200, filasDeCancion().filter(c => `${c.title} ${c.artist_name}`.toLowerCase().includes(q)).slice(cuerpo?.p_desde ?? 0))
        }
        if (nombreFuncion === "cancion_publica") {
          const cancion = filasDeCancion().find(c => c.id === cuerpo?.p_id)
          return responder(res, 200, cancion ? { ...cancion, lyrics: "Primer verso\nSegundo verso" } : null)
        }
        if (nombreFuncion === "lista_de_canciones") {
          return responder(res, 200, cuerpo?.p_id === "00000000-0000-0000-0000-0000000000f1" ? {
            id: cuerpo.p_id, name: "Lista de Prueba", description: "Para las pruebas", is_public: true, is_owner: false,
            author: { username: "artista_prueba", name: "Artista de Prueba" }, tracks: filasDeCancion(),
          } : null)
        }
        if (nombreFuncion === "buscar_eventos") return responder(res, 200, [])
        if (nombreFuncion === "registrar_metrica") return responder(res, 200, true)
        if (nombreFuncion === "descubrimiento_perfiles") {
          return responder(res, 200, descubrimientoPerfiles(cuerpo?.p_tipo, cuerpo?.p_limite))
        }
        if (nombreFuncion === "descubrimiento_perfiles_con_identidad") {
          return responder(res, 200, descubrimientoPerfiles(cuerpo?.p_tipo, cuerpo?.p_limite, true))
        }
        if (nombreFuncion === "descubrimiento_perfiles_pagina") {
          const cursor = cuerpo?.p_despues_total == null && cuerpo?.p_despues_username == null
            ? undefined : { total: cuerpo?.p_despues_total, username: cuerpo?.p_despues_username }
          return responder(res, 200, descubrimientoPerfiles(cuerpo?.p_tipo, cuerpo?.p_limite, true, cursor))
        }
        if (nombreFuncion === "descubrimiento_perfiles_filtrado") {
          return responder(res, 200, descubrimientoFiltrado(cuerpo?.p_tipo, cuerpo?.p_categoria, cuerpo?.p_limite, cuerpo?.p_despues_orden))
        }
        if (nombreFuncion === "buscar_directorio") {
          return responder(res, 200, buscarDirectorio(cuerpo))
        }
        if (nombreFuncion === "publicaciones_publicas_pagina") {
          return responder(res, 200, publicacionesPublicas(cuerpo?.p_limite, cuerpo?.p_despues_fecha, cuerpo?.p_despues_id))
        }
        if (nombreFuncion === "public_credit_approvals") {
          return responder(res, 200, aprobacionesDeCreditos(cuerpo?.p_profile_id))
        }
        if (nombreFuncion === "consume_anonymous_rate_limit") {
          return responder(res, 200, consumirLimiteAnonimo(cuerpo))
        }
        // Red profesional (0077) y me gusta (0080): el visitante anónimo ve totales.
        if (nombreFuncion === "social_summary") {
          const perfil = (DATOS.profiles ?? []).find(p => p.id === cuerpo?.p_profile_id && !p.is_suspended)
          return responder(res, 200, perfil ? [{ followers: 12, following: 3, recommendations: 1, viewer_follows: false }] : [])
        }
        if (nombreFuncion === "list_recommendations") {
          const autor = (DATOS.profiles ?? []).find(p => p.id !== cuerpo?.p_profile_id && !p.is_suspended && p.profile_type === "artist")
          return responder(res, 200, autor ? [{ id: "00000000-0000-4000-8000-000000000077", author_username: autor.username,
            author_name: autor.display_name, author_roles: autor.musician_roles ?? [], relation: "show",
            body: "Compartimos un show ficticio y todo salió como lo planeamos.", created_at: "2026-11-01T12:00:00Z" }] : [])
        }
        if (nombreFuncion === "buscar_convocatorias") {
          const autor = (DATOS.profiles ?? []).find(p => p.username === "artista_prueba")
          const fila = { id: "00000000-0000-4000-8000-000000000079", profile_id: autor.id, titulo: "Bajista para gira ficticia",
            descripcion: "Buscamos bajista con experiencia en vivo para tres fechas de prueba en Lima.", tipo: "show", roles: ["musicos"],
            ciudad: "Lima", modalidad: "presencial", pago: "monto", monto: 350, moneda: "PEN", pago_unidad: "fecha", fecha_limite: null,
            creada_at: "2026-11-02T12:00:00Z", autor_username: autor.username, autor_nombre: autor.display_name, autor_tipo: autor.profile_type }
          return responder(res, 200, cuerpo?.p_antes_id || (cuerpo?.p_tipo && cuerpo.p_tipo !== fila.tipo) ? [] : [fila])
        }
        // Libro de evidencias (0078): en los fixtures ninguna huella está registrada.
        if (nombreFuncion === "evidencia_por_huella") return responder(res, 200, [])
        if (nombreFuncion === "my_followed_profiles") return responder(res, 200, [])
        if (nombreFuncion === "read_profile_editor") return responder(res, 200, { content_version: 3, draft_revision: 0, draft_content: null })
        if (nombreFuncion === "list_profile_network") return responder(res, 200, [])
        if (nombreFuncion === "feed_like_state") {
          return responder(res, 200, (cuerpo?.p_track_ids ?? []).slice(0, 1).map(id => ({ kind: "track", item_id: id, total: 7, liked: false })))
        }
        return responder(res, 404, {
          code: "42883",
          message: `El servidor de fixtures no simula la función ${nombreFuncion}.`,
        })
      })
    }

    // Las escrituras no se simulan: las pruebas E2E locales son de LECTURA
    // pública. Una escritura inesperada debe ser ruidosa, no silenciosa.
    if (req.method !== "GET" && req.method !== "HEAD") {
      return responder(res, 405, {
        code: "E2E_SOLO_LECTURA",
        message: `El servidor de fixtures no simula ${req.method} sobre ${nombreTabla}.`,
      })
    }

    const filas = consultar(nombreTabla, url.searchParams)
    const aceptar = req.headers["accept"] ?? ""

    // Negociación de "un solo objeto" (.single() / .maybeSingle()).
    if (String(aceptar).includes("application/vnd.pgrst.object+json")) {
      if (filas.length === 0) {
        return responder(res, 406, {
          code: "PGRST116",
          details: "The result contains 0 rows",
          hint: null,
          message: "JSON object requested, multiple (or no) rows returned",
        })
      }
      return responder(res, 200, filas[0])
    }

    return responder(res, 200, filas, {
      "Content-Range": `0-${Math.max(filas.length - 1, 0)}/${filas.length}`,
    })
  }

  responder(res, 404, { message: `Ruta no simulada: ${url.pathname}` })
})

servidor.listen(PUERTO, "127.0.0.1", () => {
  process.send?.({ type: "ready" })
  console.log(`[servidor-supabase] fixtures sirviendo en http://127.0.0.1:${PUERTO}`)
})
