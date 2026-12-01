"use client"

import Link from "next/link"
import { cn } from "@/lib/utils"
import styles from "./logo.module.css"

function VimbralSymbol({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 112 104"
      className={cn(styles.symbol, className)}
      focusable="false"
    >
      <g className={styles.extrusion}>
        <path d="M8 20h14l16 36 12-36h14L40 80h-8L8 20Z" />
        <path d="M44 80 58 20h11l13 24 13-24h11v60H92V48L83 65h-3L70 48l-6 32H44Z" />
      </g>
      <g className={styles.front}>
        <path d="M8 20h14l16 36 12-36h14L40 80h-8L8 20Z" />
        <path d="M44 80 58 20h11l13 24 13-24h11v60H92V48L83 65h-3L70 48l-6 32H44Z" />
      </g>
      <path className={styles.highlight} d="m11 23 9 0 16 36-4 11L11 23Zm50 0h6l13 24-4 8-15-27Zm30 0h8L83 65h-3l-3-5 16-37Z" />
    </svg>
  )
}

export function LogoMark({
  className,
  onNavigate,
}: {
  className?: string
  onNavigate?: (event: { preventDefault: () => void }) => void
}) {
  return (
    <Link
      href="/"
      onNavigate={onNavigate}
      aria-label="Ir al feed principal"
      className={cn(styles.markLink, "size-8", className)}
    >
      <span aria-hidden="true" className={styles.markGlow} />
      <VimbralSymbol />
    </Link>
  )
}

export function Logo({
  className,
  markClassName,
  showWordmark = true,
  onNavigate,
}: {
  className?: string
  markClassName?: string
  showWordmark?: boolean
  onNavigate?: (event: { preventDefault: () => void }) => void
}) {
  if (!showWordmark) {
    return <LogoMark className={markClassName} onNavigate={onNavigate} />
  }

  return (
    <Link
      href="/"
      onNavigate={onNavigate}
      aria-label="Ir al feed principal"
      className={cn(styles.wordmarkLink, className)}
    >
      <VimbralSymbol className={cn(styles.wordmarkSymbol, markClassName)} />
      <span className={styles.wordmark}>Vimbral</span>
    </Link>
  )
}
