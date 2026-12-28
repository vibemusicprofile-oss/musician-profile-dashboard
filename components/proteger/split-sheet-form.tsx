"use client"

import { useRef, useState } from "react"
import { Download, Plus, Trash2 } from "lucide-react"
import { SPLIT_LIMITS, SPLIT_ROLES, evenSplit, formatHundredths, splitSheetErrors, splitTotal, type SplitPerson, type SplitRole } from "@/lib/split-sheet"

const FIELD = "min-h-11 w-full rounded-xl border border-input bg-background px-3 text-sm focus-visible:outline-2 focus-visible:outline-primary"
const SECONDARY = "inline-flex min-h-11 items-center gap-2 rounded-full border border-border px-4 text-sm font-semibold hover:bg-accent disabled:opacity-50"

export function SplitSheetForm() {
  const nextId = useRef(2)
  const [title, setTitle] = useState("")
  const [date, setDate] = useState("")
  const [notes, setNotes] = useState("")
  const [people, setPeople] = useState<SplitPerson[]>([
    { id: 0, name: "", role: "Letra", percent: "50" }, { id: 1, name: "", role: "Música", percent: "50" },
  ])
  const [errors, setErrors] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const total = splitTotal(people)
  const change = (id: number, patch: Partial<SplitPerson>) => setPeople(list => list.map(person => person.id === id ? { ...person, ...patch } : person))

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    const sheet = { title, date: date ? date.split("-").reverse().join("/") : "", people, notes }
    const found = splitSheetErrors(sheet)
    setErrors(found)
    if (found.length || busy) return
    setBusy(true)
    try { (await import("@/lib/generate-split-sheet-pdf")).downloadSplitSheetPdf(sheet) }
    catch { setErrors(["No pudimos generar el PDF. Inténtalo de nuevo."]) }
    finally { setBusy(false) }
  }

  return <form onSubmit={submit} noValidate className="space-y-5 rounded-3xl border border-border bg-card p-5 sm:p-7">
    <div className="grid gap-4 sm:grid-cols-[1fr_12rem]">
      <label className="grid gap-1.5 text-xs font-medium">Título de la canción<input value={title} maxLength={SPLIT_LIMITS.title} onChange={event => setTitle(event.target.value)} className={FIELD} /></label>
      <label className="grid gap-1.5 text-xs font-medium">Fecha del acuerdo<input type="date" value={date} onChange={event => setDate(event.target.value)} className={FIELD} /></label>
    </div>
    <ul className="space-y-3">{people.map((person, index) => <li key={person.id}>
      <fieldset className="grid grid-cols-[1fr_auto] items-end gap-3 rounded-2xl border border-border p-3 sm:grid-cols-[1fr_11rem_7rem_auto]">
        <legend className="px-1 text-xs text-muted-foreground">Persona {index + 1}</legend>
        <label className="col-span-2 grid gap-1.5 text-xs font-medium sm:col-span-1">Nombre completo<input value={person.name} maxLength={SPLIT_LIMITS.name} autoComplete="off" onChange={event => change(person.id, { name: event.target.value })} className={FIELD} /></label>
        <label className="col-span-2 grid gap-1.5 text-xs font-medium sm:col-span-1">Aporte<select value={person.role} onChange={event => change(person.id, { role: event.target.value as SplitRole })} className={FIELD}>{SPLIT_ROLES.map(role => <option key={role}>{role}</option>)}</select></label>
        <label className="grid gap-1.5 text-xs font-medium">Porcentaje<input inputMode="decimal" value={person.percent} maxLength={6} onChange={event => change(person.id, { percent: event.target.value })} className={FIELD} /></label>
        <button type="button" aria-label={`Quitar a la persona ${index + 1}`} disabled={people.length === 1} onClick={() => setPeople(list => list.filter(item => item.id !== person.id))}
          className="flex size-11 items-center justify-center rounded-xl border border-border hover:bg-accent disabled:opacity-40"><Trash2 aria-hidden="true" className="size-4" /></button>
      </fieldset>
    </li>)}</ul>
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" disabled={people.length >= SPLIT_LIMITS.people} onClick={() => setPeople(list => [...list, { id: nextId.current++, name: "", role: "Letra", percent: "" }])} className={SECONDARY}><Plus aria-hidden="true" className="size-4" /> Agregar persona</button>
      <button type="button" onClick={() => setPeople(list => { const parts = evenSplit(list.length); return list.map((person, index) => ({ ...person, percent: parts[index] })) })} className={SECONDARY}>Repartir en partes iguales</button>
      <p role="status" className="ml-auto text-sm">Total: <strong>{formatHundredths(total)}</strong></p>
    </div>
    <label className="grid gap-1.5 text-xs font-medium">Acuerdos adicionales (opcional)<textarea rows={3} value={notes} maxLength={SPLIT_LIMITS.notes} onChange={event => setNotes(event.target.value)} className={`${FIELD} py-3`} /></label>
    {errors.length > 0 && <ul role="alert" className="space-y-1 text-sm text-destructive">{errors.map(error => <li key={error}>{error}</li>)}</ul>}
    <button type="submit" disabled={busy} className="inline-flex min-h-12 items-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground disabled:opacity-50"><Download aria-hidden="true" className="size-4" />{busy ? "Preparando…" : "Descargar PDF para firmar"}</button>
    <p className="text-xs text-muted-foreground">Lo que escribes aquí no sale de tu dispositivo.</p>
  </form>
}
