// Hoja de reparto de una canción ("split sheet"): quién hizo qué y con qué
// porcentaje. Todo ocurre en el navegador; nada de esto se envía ni se guarda.

export const SPLIT_ROLES = ["Letra", "Música", "Letra y música", "Arreglo", "Producción", "Interpretación", "Otro"] as const
export type SplitRole = (typeof SPLIT_ROLES)[number]
export type SplitPerson = { id: number; name: string; role: SplitRole; percent: string }
export type SplitSheet = { title: string; date: string; people: SplitPerson[]; notes: string }
export const SPLIT_LIMITS = { people: 12, title: 120, name: 100, notes: 800 } as const

/**
 * Centésimas de punto, en enteros: 33,33 + 33,33 + 33,34 debe dar exactamente 100
 * y con decimales binarios no siempre lo da. `null` = no es un porcentaje válido.
 */
export function percentToHundredths(value: string): number | null {
  const match = /^(\d{1,3})(?:[.,](\d{1,2}))?$/.exec(value.trim())
  if (!match) return null
  const total = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"))
  return total > 0 && total <= 10_000 ? total : null
}
export function formatHundredths(value: number): string {
  return `${(value / 100).toLocaleString("es-PE", { minimumFractionDigits: 0, maximumFractionDigits: 2 })} %`
}
export function splitTotal(people: SplitPerson[]): number {
  return people.reduce((sum, person) => sum + (percentToHundredths(person.percent) ?? 0), 0)
}

/** Reparte en partes iguales; las centésimas que sobran van a las primeras personas. */
export function evenSplit(count: number): string[] {
  const base = Math.floor(10_000 / count), extra = 10_000 % count
  return Array.from({ length: count }, (_, index) => String((base + (index < extra ? 1 : 0)) / 100))
}

export function splitSheetErrors(sheet: SplitSheet): string[] {
  const errors: string[] = []
  if (!sheet.title.trim()) errors.push("Escribe el título de la canción.")
  if (sheet.people.some(person => !person.name.trim())) errors.push("Completa el nombre de cada persona.")
  if (sheet.people.some(person => percentToHundredths(person.percent) === null)) errors.push("Cada porcentaje debe ser mayor que 0 y tener como máximo dos decimales.")
  else if (splitTotal(sheet.people) !== 10_000) errors.push(`Los porcentajes suman ${formatHundredths(splitTotal(sheet.people))}; deben sumar 100 %.`)
  return errors
}
