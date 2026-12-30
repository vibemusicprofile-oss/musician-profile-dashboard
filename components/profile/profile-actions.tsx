"use client"

import Link from "@/components/link"
import { CalendarCheck, GraduationCap, Newspaper } from "lucide-react"
import { useLocale } from "@/components/locale-provider"
import { TrackButton } from "@/components/profile/track-button"
import type { ResolvedPrimaryAction } from "@/lib/primary-action"

const PRINCIPAL = "inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-foreground px-6 text-sm font-semibold text-background transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"

/** Acción que eligió el artista y acceso a su kit de prensa. */
export function ProfileActions({ action, artistName, pressKitHref }: {
  action: ResolvedPrimaryAction | null
  artistName: string
  pressKitHref?: string
}) {
  const { t } = useLocale()
  if (!action && !pressKitHref) return null

  return (
    <div className="flex flex-wrap items-center justify-center gap-3">
      {action?.action === "listen" && (
        <TrackButton url={action.track.url} label={t("profile_action_listen")} showState className={PRINCIPAL}
          metadata={{ title: action.track.title, artist: artistName, artwork: action.track.cover }} />
      )}
      {action && action.action !== "listen" && (() => {
        const Icon = action.action === "class" ? GraduationCap : CalendarCheck
        const content = <><Icon aria-hidden="true" className="size-4" />{t(`profile_action_${action.action}`)}</>
        return action.external
          ? <a href={action.href} target="_blank" rel="noopener noreferrer" className={PRINCIPAL}>{content}</a>
          : <Link href={action.href} className={PRINCIPAL}>{content}</Link>
      })()}
      {pressKitHref && (
        <Link href={pressKitHref}
          className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-border bg-card/80 px-5 text-sm font-medium hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary">
          <Newspaper aria-hidden="true" className="size-4" />{t("profile_press_kit")}
        </Link>
      )}
    </div>
  )
}
