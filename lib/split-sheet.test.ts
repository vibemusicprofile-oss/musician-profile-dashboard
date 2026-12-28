import { describe, expect, it } from "vitest"
import { evenSplit, percentToHundredths, splitSheetErrors, splitTotal, type SplitPerson } from "./split-sheet"

const people = (...values: string[]): SplitPerson[] => values.map((percent, id) => ({ id, name: `Persona ${id}`, role: "Letra", percent }))
const sheet = (list: SplitPerson[], title = "Tema") => ({ title, date: "", notes: "", people: list })

describe("hoja de reparto", () => {
  it("acepta coma o punto y rechaza lo que no es un porcentaje", () => {
    expect(percentToHundredths("33,33")).toBe(3333)
    expect(percentToHundredths("12.5")).toBe(1250)
    for (const value of ["", "0", "-5", "101", "10,555", "diez", "1e2"]) expect(percentToHundredths(value), value).toBeNull()
  })
  it("suma sin errores de decimales", () => {
    expect(splitTotal(people("33,33", "33,33", "33,34"))).toBe(10_000)
    expect(splitTotal(people("0.1", "0.2", "99.7"))).toBe(10_000)
  })
  it("el reparto igual siempre suma 100, para cualquier cantidad", () => {
    for (let count = 1; count <= 12; count++) expect(splitTotal(people(...evenSplit(count))), String(count)).toBe(10_000)
  })
  it("no deja descargar una hoja incompleta o que no suma 100", () => {
    expect(splitSheetErrors(sheet(people("50", "50")))).toEqual([])
    expect(splitSheetErrors(sheet(people("50", "40")))[0]).toContain("90 %")
    expect(splitSheetErrors(sheet([{ id: 0, name: " ", role: "Letra", percent: "100" }], ""))).toHaveLength(2)
  })
})
