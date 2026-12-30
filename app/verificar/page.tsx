import type { Metadata } from "next"
import Link from "@/components/link"
import { ArrowLeft } from "lucide-react"
import { Logo } from "@/components/logo"
import { VerificadorDeEvidencia } from "@/components/evidencia/verificador"
import { normalizeSha256 } from "@/lib/evidence"
import { SITE_NAME } from "@/lib/site"

export const metadata: Metadata = {
  title: `Verificar una huella | ${SITE_NAME}`,
  description: `Comprueba en tu navegador si la huella SHA-256 de un archivo figura en el libro público de evidencias de ${SITE_NAME}.`,
  alternates: { canonical: "/verificar" },
}

export default async function VerificarPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  const { huella } = await searchParams
  const inicial = normalizeSha256(Array.isArray(huella) ? huella[0] : huella)
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-card/40">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-5 py-4">
          <Logo />
          <Link href="/" className="inline-flex min-h-11 items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground">
            <ArrowLeft className="size-3.5" aria-hidden /> Volver al feed
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-5 py-10">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Verificar una huella digital</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Elige el archivo y tu navegador calcula su huella SHA-256. El archivo nunca sale de tu dispositivo:
          sólo se consulta la huella en el libro público de evidencias de {SITE_NAME}.
        </p>
        <VerificadorDeEvidencia huellaInicial={inicial} />
      </main>
    </div>
  )
}
