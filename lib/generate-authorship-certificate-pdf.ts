import { jsPDF } from "jspdf"
import QRCode from "qrcode"
import { SITE_NAME, SITE_URL } from "@/lib/site"
import { verificationPath } from "@/lib/evidence"

export type CertificatePdfInput = {
  artistName: string
  songTitle: string
  fileHash: string
  registeredAt: string // ISO timestamp real, tal como quedó en Supabase
  /** Entrada del libro público de evidencias (0078), si existe. */
  evidence?: { seq: number; entryHash: string } | null
}

/** Enlace absoluto de verificación pública; sólo lleva la huella. */
export function certificateVerificationUrl(fileHash: string, origin: string = SITE_URL): string {
  return `${origin}${verificationPath(fileHash)}`
}

function formatTimestamp(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleString("es-PE", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "short",
    timeZone: "America/Lima",
  })
}

function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "") || "obra"
  )
}

/**
 * Constancia del registro interno de una huella declarada por el cliente.
 * La fecha es la de inserción en la base; no acredita identidad, posesión,
 * autoría ni un sellado de tiempo independiente.
 */
export async function generateAuthorshipCertificatePdf(input: CertificatePdfInput): Promise<void> {
  const verifyUrl = certificateVerificationUrl(input.fileHash)
  const qrDataUrl = input.evidence
    ? await QRCode.toDataURL(verifyUrl, { errorCorrectionLevel: "M", margin: 1, width: 320 })
    : null
  const doc = new jsPDF({ unit: "mm", format: "a4" })
  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const margin = 14

  // Marco decorativo doble, estilo diploma.
  doc.setDrawColor(180, 150, 60)
  doc.setLineWidth(1.1)
  doc.rect(margin, margin, pageWidth - margin * 2, pageHeight - margin * 2)
  doc.setLineWidth(0.3)
  doc.rect(margin + 3, margin + 3, pageWidth - (margin + 3) * 2, pageHeight - (margin + 3) * 2)

  let y = margin + 22

  doc.setTextColor(24, 24, 27)
  doc.setFont("helvetica", "bold")
  doc.setFontSize(11)
  doc.text("CONSTANCIA DE REGISTRO DE HUELLA DIGITAL", pageWidth / 2, y, { align: "center" })
  y += 6
  doc.setFont("helvetica", "normal")
  doc.setFontSize(9)
  doc.setTextColor(120, 120, 120)
  doc.text(`Registro interno de ${SITE_NAME} — huella SHA-256 declarada por el usuario`, pageWidth / 2, y, {
    align: "center",
  })

  y += 18
  doc.setDrawColor(180, 150, 60)
  doc.setLineWidth(0.4)
  doc.line(pageWidth / 2 - 30, y, pageWidth / 2 + 30, y)

  y += 14
  doc.setTextColor(30, 30, 30)
  doc.setFont("helvetica", "normal")
  doc.setFontSize(11)
  doc.text("Se registró una huella digital asociada al título declarado", pageWidth / 2, y, { align: "center" })

  y += 12
  doc.setFont("helvetica", "bold")
  doc.setFontSize(18)
  const titleLines = doc.splitTextToSize(`"${input.songTitle || "Sin título"}"`, pageWidth - margin * 2 - 20) as string[]
  doc.text(titleLines, pageWidth / 2, y, { align: "center" })
  y += titleLines.length * 8 + 6

  doc.setFont("helvetica", "normal")
  doc.setFontSize(11)
  doc.text("con el siguiente nombre de artista indicado en el perfil", pageWidth / 2, y, { align: "center" })
  y += 10
  doc.setFont("helvetica", "bold")
  doc.setFontSize(15)
  doc.text(input.artistName || "—", pageWidth / 2, y, { align: "center" })
  y += 12

  doc.setFont("helvetica", "normal")
  doc.setFontSize(11)
  doc.text("Fecha del registro interno (hora de Perú)", pageWidth / 2, y, { align: "center" })
  y += 8
  doc.setFont("helvetica", "bold")
  doc.setFontSize(12)
  doc.text(formatTimestamp(input.registeredAt), pageWidth / 2, y, { align: "center" })

  y += 18
  const boxWidth = pageWidth - margin * 2 - 20
  const boxX = margin + 10
  doc.setDrawColor(200, 200, 200)
  doc.setFillColor(248, 248, 246)
  doc.roundedRect(boxX, y, boxWidth, 22, 2, 2, "FD")
  doc.setFont("courier", "normal")
  doc.setFontSize(8.5)
  doc.setTextColor(60, 60, 60)
  doc.text("Huella digital SHA-256 del archivo de audio:", boxX + 5, y + 7)
  doc.setFont("courier", "bold")
  const hashLines = doc.splitTextToSize(input.fileHash, boxWidth - 10) as string[]
  doc.text(hashLines, boxX + 5, y + 13)

  y += 22 + 8
  if (input.evidence && qrDataUrl) {
    const qrSize = 30
    const textWidth = boxWidth - qrSize - 14
    doc.setDrawColor(200, 200, 200)
    doc.setFillColor(248, 248, 246)
    doc.roundedRect(boxX, y, boxWidth, qrSize + 6, 2, 2, "FD")
    doc.addImage(qrDataUrl, "PNG", boxX + boxWidth - qrSize - 3, y + 3, qrSize, qrSize)
    doc.setFont("helvetica", "bold")
    doc.setFontSize(9)
    doc.setTextColor(40, 40, 40)
    doc.text(`Libro público de evidencias — entrada N.º ${input.evidence.seq}`, boxX + 5, y + 7)
    doc.setFont("courier", "normal")
    doc.setFontSize(7.5)
    doc.setTextColor(60, 60, 60)
    doc.text("Huella de la entrada (SHA-256 de su forma canónica):", boxX + 5, y + 12)
    doc.setFont("courier", "bold")
    doc.text(doc.splitTextToSize(input.evidence.entryHash, textWidth) as string[], boxX + 5, y + 16)
    doc.setFont("helvetica", "normal")
    doc.setFontSize(7.5)
    doc.text("Verifícala con el código QR o en:", boxX + 5, y + 26)
    doc.setTextColor(30, 80, 160)
    const linkLines = doc.splitTextToSize(verifyUrl, textWidth) as string[]
    doc.text(linkLines, boxX + 5, y + 30)
    doc.link(boxX + 5, y + 27, textWidth, linkLines.length * 3.5, { url: verifyUrl })
    y += qrSize + 6 + 10
  } else {
    y += 8
  }
  doc.setFont("helvetica", "normal")
  doc.setFontSize(8)
  doc.setTextColor(130, 130, 130)
  const disclaimer = doc.splitTextToSize(
    `Esta constancia reproduce una huella declarada y su fecha de registro en ${SITE_NAME}. No acredita identidad, autoría, titularidad, posesión del archivo ni fecha de creación. El libro público encadenado permite detectar alteraciones posteriores, pero por sí solo no es un sellado de tiempo de un tercero ni un registro ante INDECOPI, y no lo reemplaza. El nombre y el título son datos declarados; ${SITE_NAME} no verifica los derechos sobre la obra. Su alcance probatorio requiere evaluación profesional.`,
    pageWidth - margin * 2 - 20
  ) as string[]
  doc.text(disclaimer, pageWidth / 2, y, { align: "center" })

  doc.setFontSize(7)
  doc.setTextColor(160, 160, 160)
  doc.text(`Generado el ${formatTimestamp(new Date().toISOString())}`, pageWidth / 2, pageHeight - margin - 6, {
    align: "center",
  })

  doc.save(`constancia-huella-${slugify(input.songTitle)}.pdf`)
}
