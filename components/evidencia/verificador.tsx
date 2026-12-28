"use client"

import { useEffect, useId, useRef, useState } from "react"
import { CheckCircle2, FileSearch, Loader2, ShieldAlert, ShieldCheck } from "lucide-react"
import { supabase } from "@/lib/supabase"
import {
  GENESIS_HASH, independentCheckCommand, normalizeSha256, parseEvidenceRow, parsePublicEvidenceRow,
  sha256Hex, verifyEntry, type PublicEvidenceEntry,
} from "@/lib/evidence"
import { SITE_NAME } from "@/lib/site"

/** Techo para hashear en memoria del navegador; el archivo nunca se sube. */
export const MAX_VERIFY_BYTES = 300 * 1024 * 1024

type Comprobada = PublicEvidenceEntry & { hashOk: boolean; enlaceOk: boolean | null }
type Estado =
  | { fase: "inicio" }
  | { fase: "calculando" }
  | { fase: "consultando"; huella: string }
  | { fase: "resultado"; huella: string; entradas: Comprobada[] }
  | { fase: "error"; mensaje: string }

function fechaLegible(fecha: string) {
  const date = new Date(fecha)
  return Number.isNaN(date.getTime()) ? fecha : date.toLocaleString("es-PE", {
    dateStyle: "long", timeStyle: "medium", timeZone: "America/Lima",
  }) + " (hora de Perú)"
}

async function comprobar(entrada: PublicEvidenceEntry): Promise<Comprobada> {
  const hashOk = await verifyEntry(entrada)
  if (entrada.seq === 1) return { ...entrada, hashOk, enlaceOk: entrada.prevHash === GENESIS_HASH }
  const { data, error } = await supabase.rpc("evidencia_cadena", { p_desde: entrada.seq - 1, p_limite: 1 })
  const anterior = !error && Array.isArray(data) ? parseEvidenceRow(data[0]) : null
  const enlaceOk = anterior && anterior.seq === entrada.seq - 1
    ? anterior.entryHash === entrada.prevHash && (await verifyEntry(anterior))
    : null
  return { ...entrada, hashOk, enlaceOk }
}

async function buscar(huella: string): Promise<Estado> {
  try {
    const { data, error } = await supabase.rpc("evidencia_por_huella", { p_file_hash: huella })
    if (error || !Array.isArray(data)) throw new Error("consulta")
    const entradas = data.map(parsePublicEvidenceRow).filter((e): e is PublicEvidenceEntry => e !== null)
    return { fase: "resultado", huella, entradas: await Promise.all(entradas.map(comprobar)) }
  } catch {
    return { fase: "error", mensaje: "No se pudo consultar el libro de evidencias. Inténtalo de nuevo." }
  }
}

export function VerificadorDeEvidencia({ huellaInicial }: { huellaInicial: string | null }) {
  const [estado, setEstado] = useState<Estado>(huellaInicial ? { fase: "consultando", huella: huellaInicial } : { fase: "inicio" })
  const [manual, setManual] = useState(huellaInicial ?? "")
  const turno = useRef(0)
  const archivoId = useId()
  const huellaId = useId()

  async function consultar(huella: string) {
    const mio = ++turno.current
    setEstado({ fase: "consultando", huella })
    const resultado = await buscar(huella)
    if (mio === turno.current) setEstado(resultado)
  }

  // Enlace de verificación (?huella=): la consulta arranca al montar.
  useEffect(() => {
    if (!huellaInicial) return
    const mio = ++turno.current
    void buscar(huellaInicial).then(resultado => { if (mio === turno.current) setEstado(resultado) })
  }, [huellaInicial])

  async function alElegirArchivo(file: File | undefined) {
    if (!file) return
    if (file.size > MAX_VERIFY_BYTES) {
      setEstado({ fase: "error", mensaje: "El archivo supera 300 MB. Calcula la huella con la terminal (ver abajo) y pégala." })
      return
    }
    const mio = ++turno.current
    setEstado({ fase: "calculando" })
    try {
      const huella = await sha256Hex(await file.arrayBuffer())
      if (mio !== turno.current) return
      setManual(huella)
      await consultar(huella)
    } catch {
      if (mio === turno.current) setEstado({ fase: "error", mensaje: "No se pudo leer el archivo en este navegador." })
    }
  }

  function alEnviar(event: React.FormEvent) {
    event.preventDefault()
    const huella = normalizeSha256(manual)
    if (!huella) { setEstado({ fase: "error", mensaje: "La huella debe tener 64 caracteres hexadecimales (0-9, a-f)." }); return }
    void consultar(huella)
  }

  const ocupado = estado.fase === "calculando" || estado.fase === "consultando"

  return (
    <div className="mt-6 space-y-6">
      <section aria-labelledby={`${archivoId}-t`} className="rounded-2xl border border-border bg-card/40 p-5">
        <h2 id={`${archivoId}-t`} className="flex items-center gap-2 text-base font-semibold">
          <FileSearch className="size-4 text-primary" aria-hidden /> Comprobar un archivo
        </h2>
        <label htmlFor={archivoId} className="mt-3 block text-sm text-muted-foreground">Archivo a verificar</label>
        <input id={archivoId} type="file" disabled={ocupado}
          onChange={(e) => { void alElegirArchivo(e.currentTarget.files?.[0]); e.currentTarget.value = "" }}
          className="mt-1 block min-h-11 w-full text-sm file:mr-3 file:min-h-11 file:rounded-lg file:border file:border-border file:bg-background file:px-3 file:text-sm file:font-medium" />
        <form onSubmit={alEnviar} className="mt-4">
          <label htmlFor={huellaId} className="block text-sm text-muted-foreground">O pega una huella SHA-256</label>
          <div className="mt-1 flex flex-col gap-2 sm:flex-row">
            <input id={huellaId} value={manual} onChange={(e) => setManual(e.target.value)} spellCheck={false}
              autoComplete="off" inputMode="text" maxLength={80}
              className="min-h-11 flex-1 rounded-lg border border-border bg-background px-3 font-mono text-xs" />
            <button type="submit" disabled={ocupado}
              className="min-h-11 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-60">
              Verificar
            </button>
          </div>
        </form>
      </section>

      <div aria-live="polite">
        {estado.fase === "calculando" && <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" aria-hidden /> Calculando la huella en tu navegador...</p>}
        {estado.fase === "consultando" && <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" aria-hidden /> Consultando el libro público...</p>}
        {estado.fase === "error" && <p role="alert" className="text-sm text-destructive">{estado.mensaje}</p>}
        {estado.fase === "resultado" && <Resultado huella={estado.huella} entradas={estado.entradas} />}
      </div>

      <section aria-labelledby={`${archivoId}-i`} className="rounded-2xl border border-border p-5 text-sm leading-relaxed text-muted-foreground">
        <h2 id={`${archivoId}-i`} className="text-base font-semibold text-foreground">Cómo comprobarlo sin confiar en {SITE_NAME}</h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5">
          <li>Calcula la huella del archivo en tu computadora: <code className="font-mono text-xs">sha256sum archivo.mp3</code> (Linux), <code className="font-mono text-xs">shasum -a 256 archivo.mp3</code> (macOS) o <code className="font-mono text-xs">certutil -hashfile archivo.mp3 SHA256</code> (Windows).</li>
          <li>Cada entrada del libro tiene una forma canónica de seis líneas: <code className="font-mono text-xs">vibe-evidencia-v1</code>, número, huella del archivo, huella de la entrada anterior, fecha UTC con microsegundos y origen. Su SHA-256 es la huella de la entrada.</li>
          <li>Como cada entrada incluye la huella de la anterior, alterar una entrada antigua rompe todas las siguientes. La cadena completa se puede descargar por tramos con la función pública <code className="font-mono text-xs">evidencia_cadena</code>.</li>
          <li>Si la entrada tiene sello OpenTimestamps, su titular puede darte el archivo <code className="font-mono text-xs">.ots</code> para comprobarlo con <code className="font-mono text-xs">ots verify</code> contra la cadena de bloques de Bitcoin.</li>
        </ol>
        <p className="mt-3 text-xs">
          Esta verificación demuestra que una huella figura en el libro desde la fecha indicada. No acredita autoría,
          titularidad ni fecha de creación de la obra, y no reemplaza el registro ante INDECOPI.
        </p>
      </section>
    </div>
  )
}

function Resultado({ huella, entradas }: { huella: string; entradas: Comprobada[] }) {
  if (entradas.length === 0) {
    return (
      <div className="rounded-2xl border border-border p-5">
        <p className="flex items-center gap-2 font-semibold"><ShieldAlert className="size-5 text-amber-500" aria-hidden /> Esta huella no figura en el libro</p>
        <p className="mt-1 break-all font-mono text-xs text-muted-foreground">{huella}</p>
        <p className="mt-2 text-sm text-muted-foreground">Basta con cambiar un solo byte del archivo para que la huella sea distinta.</p>
      </div>
    )
  }
  return (
    <ul className="space-y-3">
      {entradas.map((e) => {
        const integra = e.hashOk && e.enlaceOk !== false
        return (
          <li key={e.seq} className="rounded-2xl border border-border bg-card/40 p-5">
            <p className="flex items-center gap-2 font-semibold">
              {integra ? <ShieldCheck className="size-5 text-emerald-500" aria-hidden /> : <ShieldAlert className="size-5 text-destructive" aria-hidden />}
              {integra ? `Registrada en el libro con el número ${e.seq}` : `La entrada ${e.seq} no supera la comprobación`}
            </p>
            <dl className="mt-3 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
              <dt className="text-muted-foreground">Fecha</dt><dd>{fechaLegible(e.fecha)}</dd>
              <dt className="text-muted-foreground">Artista</dt><dd>{e.artista ?? "No disponible (perfil retirado, suspendido o sin nombre)"}</dd>
              <dt className="text-muted-foreground">Huella del archivo</dt><dd className="break-all font-mono text-xs">{e.fileHash}</dd>
              <dt className="text-muted-foreground">Huella de la entrada</dt><dd className="break-all font-mono text-xs">{e.entryHash}</dd>
              <dt className="text-muted-foreground">Entrada anterior</dt><dd className="break-all font-mono text-xs">{e.prevHash}</dd>
            </dl>
            <ul className="mt-3 space-y-1 text-xs">
              <li className="flex items-center gap-1.5"><CheckCircle2 className={`size-3.5 ${e.hashOk ? "text-emerald-500" : "text-destructive"}`} aria-hidden />{e.hashOk ? "La huella de la entrada se recalculó en tu navegador y coincide." : "La huella de la entrada no coincide con su contenido."}</li>
              <li className="flex items-center gap-1.5"><CheckCircle2 className={`size-3.5 ${e.enlaceOk ? "text-emerald-500" : e.enlaceOk === null ? "text-muted-foreground" : "text-destructive"}`} aria-hidden />{e.enlaceOk ? "Enlaza correctamente con la entrada anterior." : e.enlaceOk === null ? "No se pudo comprobar el enlace con la entrada anterior." : "No enlaza con la entrada anterior."}</li>
              {e.origen === "migracion" && <li className="text-muted-foreground">Constancia anterior al libro encadenado: su fecha proviene del registro interno original.</li>}
            </ul>
            <details className="mt-3 text-xs text-muted-foreground">
              <summary className="min-h-11 cursor-pointer py-3">Recalcular esta entrada en la terminal</summary>
              <code className="block break-all rounded-lg bg-background p-3 font-mono">{independentCheckCommand(e)}</code>
            </details>
          </li>
        )
      })}
    </ul>
  )
}
