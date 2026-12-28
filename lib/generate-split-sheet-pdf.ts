import { jsPDF } from "jspdf"
import { formatHundredths, percentToHundredths, type SplitSheet } from "@/lib/split-sheet"
import { SITE_NAME } from "@/lib/site"

const LEFT = 20, WIDTH = 170, BOTTOM = 277

export function buildSplitSheetPdf(sheet: SplitSheet): jsPDF {
  const doc = new jsPDF({ unit: "mm", format: "a4" })
  let y = 25
  // Sin esto, doce personas y sus firmas se salían de la hoja.
  const room = (height: number) => { if (y + height > BOTTOM) { doc.addPage(); y = 25 } }
  const write = (text: string, size: number, style: "normal" | "bold" = "normal", gap = 2) => {
    doc.setFont("helvetica", style).setFontSize(size)
    const lines = doc.splitTextToSize(text, WIDTH) as string[]
    const line = size * 0.45
    for (const value of lines) { room(line); doc.text(value, LEFT, y); y += line }
    y += gap
  }

  write("Hoja de reparto de autoría", 18, "bold", 3)
  write(`Canción: ${sheet.title.trim()}`, 12, "normal", 1)
  write(`Fecha del acuerdo: ${sheet.date || "____ / ____ / ______"}`, 12, "normal", 5)
  write("Quienes firman declaran que participaron en esta obra y aceptan el siguiente reparto:", 11, "normal", 4)
  for (const person of sheet.people) {
    room(9)
    doc.setFont("helvetica", "bold").setFontSize(11)
    doc.text(doc.splitTextToSize(person.name.trim(), 95)[0] as string, LEFT, y)
    doc.setFont("helvetica", "normal")
    doc.text(person.role, LEFT + 100, y)
    doc.text(formatHundredths(percentToHundredths(person.percent) ?? 0), LEFT + WIDTH, y, { align: "right" })
    y += 3
    doc.setDrawColor(200).line(LEFT, y, LEFT + WIDTH, y)
    y += 6
  }
  if (sheet.notes.trim()) { y += 2; write("Acuerdos adicionales", 11, "bold", 1); write(sheet.notes.trim(), 10, "normal", 4) }
  write("Firmas", 11, "bold", 2)
  for (const person of sheet.people) {
    room(24)
    y += 14
    doc.setDrawColor(60).line(LEFT, y, LEFT + 80, y)
    doc.line(LEFT + 95, y, LEFT + WIDTH, y)
    doc.setFont("helvetica", "normal").setFontSize(9)
    doc.text(doc.splitTextToSize(person.name.trim(), 80)[0] as string, LEFT, y + 4)
    doc.text("Documento de identidad y fecha", LEFT + 95, y + 4)
    y += 8
  }
  y += 4
  write(`Documento preparado con ${SITE_NAME} a partir de lo que escribió quien lo generó. No fue revisado por un abogado ni registrado ante Indecopi.`, 8)
  return doc
}

export function downloadSplitSheetPdf(sheet: SplitSheet): void {
  const name = sheet.title.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60)
  buildSplitSheetPdf(sheet).save(`reparto-${name || "cancion"}.pdf`)
}
