import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import {
  argumentosGuardar,
  borradorDesde,
  borradorVacio,
  escaparIcs,
  eventoJsonLd,
  generarIcs,
  instanteDesdeLocal,
  insigniaFecha,
  leerEvento,
  leerFiltros,
  LIMITES_EVENTO,
  localDesdeInstante,
  mensajeDeErrorEvento,
  nombreArchivoIcs,
  plegarLineaIcs,
  textoDia,
  textoHora,
  textoLugar,
  urlHttps,
  validarEvento,
  type BorradorEvento,
} from "./eventos"

const sql = readFileSync("supabase/migrations/0087_eventos.sql", "utf8")
const AHORA = new Date("2026-12-30T12:00:00Z")

const FILA = {
  id: "2b1f6a1e-0000-4000-8000-000000000001",
  profile_id: "2b1f6a1e-0000-4000-8000-000000000002",
  titulo: " Concierto de aniversario ",
  descripcion: "Repertorio completo, invitados especiales; puertas a las 7.",
  inicia_at: "2027-01-13T01:00:00+00:00",
  zona: "America/Lima",
  lugar: "Teatro Ficticio",
  direccion: "Av. Imaginaria 123",
  ciudad: "Lima",
  pais: "Perú",
  modalidad: "presencial",
  url_entradas: "https://entradas.example.com/concierto?ref=vibe",
  precio: "Desde S/ 40",
  estado: "programado",
  creada_at: "2026-12-20T10:00:00Z",
  autor_username: "losficticios",
  autor_nombre: "Los Ficticios",
  autor_tipo: "band",
}

const borrador = (cambios: Partial<BorradorEvento> = {}): BorradorEvento => ({
  ...borradorVacio(),
  titulo: "Concierto de aniversario",
  fecha: "2027-01-12",
  hora: "20:00",
  lugar: "Teatro Ficticio",
  ciudad: "Lima",
  ...cambios,
})

describe("eventos", () => {
  it("los límites de la base son los de lib/eventos", () => {
    const entre = (columna: string) => {
      const m = new RegExp(`char_length\\(${columna}\\) between (\\d+) and (\\d+)`).exec(sql)
      return m ? [Number(m[1]), Number(m[2])] : null
    }
    expect(entre("titulo")).toEqual([...LIMITES_EVENTO.titulo])
    expect(entre("descripcion")).toEqual([...LIMITES_EVENTO.descripcion])
    expect(entre("lugar")).toEqual([...LIMITES_EVENTO.lugar])
    expect(entre("direccion")).toEqual([...LIMITES_EVENTO.direccion])
    expect(entre("precio")).toEqual([...LIMITES_EVENTO.precio])
    expect(sql).toContain(`char_length(url_entradas) <= ${LIMITES_EVENTO.url}`)
  })

  it("lee una fila de forma defensiva", () => {
    const e = leerEvento(FILA)!
    expect(e).toMatchObject({ titulo: "Concierto de aniversario", iniciaAt: "2027-01-13T01:00:00.000Z", estado: "programado", zona: "America/Lima" })
    expect(e.autor).toEqual({ username: "losficticios", nombre: "Los Ficticios", esGrupo: true })
    expect(leerEvento({ ...FILA, modalidad: "inventada" })).toBeNull()
    expect(leerEvento({ ...FILA, inicia_at: "no es fecha" })).toBeNull()
    expect(leerEvento({ ...FILA, autor_username: null })).toBeNull()
    expect(leerEvento({ ...FILA, autor_username: undefined, autor: { username: "x", is_suspended: true } })).toBeNull()
    // Una zona que el entorno no conoce cae a Lima en vez de romper el render.
    expect(leerEvento({ ...FILA, zona: "Marte/Olympus" })!.zona).toBe("America/Lima")
  })

  it("sólo enlaza entradas por https", () => {
    expect(urlHttps("https://entradas.example.com/x")).toBe("https://entradas.example.com/x")
    expect(urlHttps("entradas.example.com/x")).toBe("https://entradas.example.com/x")
    expect(urlHttps("http://entradas.example.com")).toBeNull()
    expect(urlHttps("javascript:alert(1)")).toBeNull()
    expect(urlHttps("data:text/html,<b>x</b>")).toBeNull()
    expect(urlHttps("mailto:a@b.com")).toBeNull()
    expect(urlHttps(`https://a.example.com/${"x".repeat(600)}`)).toBeNull()
    expect(leerEvento({ ...FILA, url_entradas: "javascript:alert(1)" })!.urlEntradas).toBeUndefined()
  })

  it("convierte hora local de la zona a UTC y de vuelta", () => {
    // Lima no tiene horario de verano: UTC-5 todo el año.
    expect(instanteDesdeLocal("2027-01-12", "20:00", "America/Lima")!.toISOString()).toBe("2027-01-13T01:00:00.000Z")
    expect(localDesdeInstante("2027-01-13T01:00:00Z", "America/Lima")).toEqual({ fecha: "2027-01-12", hora: "20:00" })
    // Madrid: invierno UTC+1, verano UTC+2.
    expect(instanteDesdeLocal("2027-01-12", "20:00", "Europe/Madrid")!.toISOString()).toBe("2027-01-12T19:00:00.000Z")
    expect(instanteDesdeLocal("2027-07-12", "20:00", "Europe/Madrid")!.toISOString()).toBe("2027-07-12T18:00:00.000Z")
    // La hora que el cambio de horario se salta no existe.
    expect(instanteDesdeLocal("2027-03-28", "02:30", "Europe/Madrid")).toBeNull()
    expect(instanteDesdeLocal("2027-02-30", "20:00", "America/Lima")).toBeNull()
    expect(instanteDesdeLocal("2027-01-12", "25:00", "America/Lima")).toBeNull()
    expect(instanteDesdeLocal("2027-01-12", "20:00", "Marte/Olympus")).toBeNull()
  })

  it("muestra la fecha en la zona del evento, no en la del servidor", () => {
    // 01:00 UTC del 13 es todavía el 12 en Lima y ya el 13 en Madrid.
    expect(textoDia("2027-01-13T01:00:00Z", "America/Lima")).toContain("12 de enero de 2027")
    expect(textoDia("2027-01-13T01:00:00Z", "Europe/Madrid")).toContain("13 de enero de 2027")
    expect(textoHora("2027-01-13T01:00:00Z", "America/Lima")).toMatch(/^20:00/)
    expect(insigniaFecha("2027-01-13T01:00:00Z", "America/Lima")).toEqual({ dia: "12", mes: "ene" })
    expect(textoDia("no es fecha", "America/Lima")).toBe("")
  })

  it("describe el lugar", () => {
    expect(textoLugar(leerEvento(FILA)!)).toBe("Teatro Ficticio · Lima, Perú")
    expect(textoLugar({ lugar: "YouTube", pais: "Perú", modalidad: "en_linea" })).toBe("En línea · YouTube")
  })

  it("los filtros de la URL ignoran valores desconocidos", () => {
    expect(leerFiltros({ q: "  cumbia ", ciudad: ["Lima", "Cusco"], desde: "2027-02-30" })).toEqual({ q: "cumbia", ciudad: "Lima", desde: "" })
    expect(leerFiltros({ desde: "2027-02-10" }).desde).toBe("2027-02-10")
  })

  it("valida igual que la base antes de guardar", () => {
    expect(validarEvento(borrador(), AHORA)).toEqual({})
    expect(Object.keys(validarEvento(borrador({ titulo: "Hi", lugar: "", ciudad: "" }), AHORA)).sort()).toEqual(["ciudad", "lugar", "titulo"])
    expect(validarEvento(borrador({ modalidad: "en_linea", ciudad: "", lugar: "YouTube" }), AHORA)).toEqual({})
    expect(validarEvento(borrador({ fecha: "2026-12-29" }), AHORA)).toHaveProperty("fecha")
    expect(validarEvento(borrador({ fecha: "2031-01-01" }), AHORA)).toHaveProperty("fecha")
    expect(validarEvento(borrador({ fecha: "" }), AHORA)).toHaveProperty("fecha")
    expect(validarEvento(borrador({ urlEntradas: "http://x.example.com" }), AHORA)).toHaveProperty("urlEntradas")
    expect(validarEvento(borrador({ urlEntradas: "https://x.example.com/e" }), AHORA)).toEqual({})
    expect(validarEvento(borrador({ zona: "Marte/Olympus" }), AHORA)).toHaveProperty("zona")
    expect(validarEvento(borrador({ descripcion: "corta" }), AHORA)).toHaveProperty("descripcion")
    // Editar el lugar de un concierto pasado, sin tocar la fecha, no se bloquea.
    const pasado = borrador({ fecha: "2026-01-10" })
    const original = instanteDesdeLocal("2026-01-10", "20:00", "America/Lima")!.toISOString()
    expect(validarEvento(pasado, AHORA)).toHaveProperty("fecha")
    expect(validarEvento(pasado, AHORA, original)).toEqual({})
  })

  it("arma los argumentos del RPC con la fecha en UTC", () => {
    const args = argumentosGuardar(borrador({ urlEntradas: "entradas.example.com/e", precio: " S/ 40 " }), { profileId: "p" })
    expect(args).toMatchObject({ p_id: null, p_profile_id: "p", p_inicia_at: "2027-01-13T01:00:00.000Z", p_zona: "America/Lima",
      p_url_entradas: "https://entradas.example.com/e", p_precio: "S/ 40" })
    expect(argumentosGuardar(borrador({ urlEntradas: "http://x.example.com" }), { id: "e" }).p_url_entradas).toBe("")
    expect(borradorDesde(leerEvento(FILA)!)).toMatchObject({ fecha: "2027-01-12", hora: "20:00", zona: "America/Lima" })
  })

  it("nunca muestra el texto de Postgres", () => {
    const interno = { code: "XX000", message: 'relation "public.eventos" does not exist' }
    expect(mensajeDeErrorEvento(interno)).not.toContain("eventos")
    expect(mensajeDeErrorEvento({ message: "limite_de_escritura: x" })).toContain("Espera")
    expect(mensajeDeErrorEvento({ code: "22023", message: "fecha_invalida" })).toContain("futura")
  })

  describe("calendario .ics", () => {
    it("escapa los valores TEXT", () => {
      expect(escaparIcs("a,b;c\\d\ne\r\nf")).toBe("a\\,b\\;c\\\\d\\ne\\nf")
    })

    it("no parte un carácter UTF-8 al plegar líneas", () => {
      const linea = `SUMMARY:${"ñ".repeat(60)}`
      const plegada = plegarLineaIcs(linea)
      const trozos = plegada.split("\r\n")
      expect(trozos.length).toBeGreaterThan(1)
      for (const trozo of trozos) expect(new TextEncoder().encode(trozo).length).toBeLessThanOrEqual(75)
      expect(trozos.map((t, i) => (i === 0 ? t : t.slice(1))).join("")).toBe(linea)
      expect(plegarLineaIcs("corta")).toBe("corta")
    })

    it("genera un VEVENT en UTC con saltos CRLF", () => {
      const ics = generarIcs(leerEvento(FILA)!, AHORA)
      expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true)
      expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true)
      expect(ics).not.toMatch(/[^\r]\n/)
      expect(ics).toContain("DTSTART:20270113T010000Z\r\n")
      expect(ics).toContain("DTEND:20270113T040000Z\r\n")
      expect(ics).toContain("DTSTAMP:20261230T120000Z\r\n")
      expect(ics).toContain("UID:2b1f6a1e-0000-4000-8000-000000000001@")
      expect(ics).toContain("STATUS:CONFIRMED")
      expect(ics).toContain("SUMMARY:Concierto de aniversario\r\n")
      expect(ics).toContain("LOCATION:Teatro Ficticio\\, Av. Imaginaria 123\\, Lima\\, Perú\r\n")
      // La coma y el punto y coma de la descripción llegan escapados.
      const sinPlegar = ics.replace(/\r\n /g, "")
      expect(sinPlegar).toContain("invitados especiales\\; puertas a las 7.")
    })

    it("marca como cancelado un evento cancelado", () => {
      const ics = generarIcs(leerEvento({ ...FILA, estado: "cancelado" })!, AHORA)
      expect(ics).toContain("STATUS:CANCELLED")
      expect(ics).toContain("SUMMARY:Cancelado: Concierto de aniversario")
    })

    it("nombra el archivo sin acentos ni símbolos", () => {
      expect(nombreArchivoIcs("¡Concierto de Año Nuevo! (Lima)")).toBe("concierto-de-ano-nuevo-lima.ics")
      expect(nombreArchivoIcs("***")).toBe("evento.ics")
    })
  })

  describe("datos estructurados", () => {
    it("MusicEvent presencial con entradas", () => {
      const ld = eventoJsonLd(leerEvento(FILA)!)
      expect(ld).toMatchObject({
        "@type": "MusicEvent", startDate: "2027-01-13T01:00:00.000Z",
        eventStatus: "https://schema.org/EventScheduled", eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
        location: { "@type": "Place", name: "Teatro Ficticio", address: { addressLocality: "Lima", addressCountry: "Perú" } },
        performer: { "@type": "MusicGroup" }, offers: { url: "https://entradas.example.com/concierto?ref=vibe" },
      })
    })

    it("evento en línea cancelado", () => {
      const ld = eventoJsonLd(leerEvento({ ...FILA, modalidad: "en_linea", estado: "cancelado", url_entradas: null, ciudad: null })!)
      expect(ld).toMatchObject({ eventStatus: "https://schema.org/EventCancelled",
        eventAttendanceMode: "https://schema.org/OnlineEventAttendanceMode", location: { "@type": "VirtualLocation" } })
      expect(ld).not.toHaveProperty("offers")
    })
  })
})
