// components/feed/VinylCover.tsx
"use client";

import { useEffect, useRef, useState } from "react";
import { Music2, Play } from "lucide-react";
import { useLocale } from "@/components/locale-provider";

interface VinylCoverProps {
  coverImageUrl?: string;
  isActive: boolean;
  isPlaying: boolean;
  onTap: () => void;
}

type Phase = "idle" | "entering" | "settled" | "leaving";

export default function VinylCover({
  coverImageUrl,
  isActive,
  isPlaying,
  onTap,
}: VinylCoverProps) {
  const { t } = useLocale();
  const [coverFailed, setCoverFailed] = useState(false);
  const [phase, setPhase] = useState<Phase>(isActive ? "entering" : "idle");
  const wasActive = useRef(isActive);

  useEffect(() => {
    if (isActive && !wasActive.current) {
      setPhase("entering");
      wasActive.current = true;
      const t = setTimeout(() => setPhase("settled"), 350);
      return () => clearTimeout(t);
    }
    if (!isActive && wasActive.current) {
      setPhase("leaving");
      wasActive.current = false;
      const t = setTimeout(() => setPhase("idle"), 280);
      return () => clearTimeout(t);
    }
  }, [isActive]);

  const animationClass =
    phase === "entering" ? "animate-vinyl-drop" : phase === "leaving" ? "animate-vinyl-retract" : "";

  return (
    <button
      type="button"
      onClick={onTap}
      className="vimbral-vinyl-button group relative flex aspect-square w-64 max-w-[max(5rem,calc(100dvh-31rem))] shrink-0 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary sm:w-72 lg:max-w-none"
      aria-label={isPlaying ? "Pausar" : "Reproducir"}
    >
      <div
        className={`vimbral-layer relative h-full w-full overflow-visible rounded-full border-4 border-border bg-card shadow-2xl ${animationClass}`}
      >
        <div
          aria-hidden="true"
          className={`vimbral-layer vimbral-record-disc absolute inset-0 overflow-hidden rounded-full border border-white/10 ${isPlaying ? "vimbral-record-playing" : ""}`}
        >
          <span className="absolute inset-[8%] rounded-full border border-white/10" />
          <span className="absolute inset-[15%] rounded-full border border-white/10 opacity-60" />
          <span className="absolute inset-[16%] rounded-full border-[5px] border-primary/90 bg-primary shadow-[0_0_20px_color-mix(in_oklch,var(--primary)_45%,transparent)]" />
          <span className="absolute left-1/2 top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-background/75" />
        </div>
        {coverImageUrl && !coverFailed ? (
          <img
            src={coverImageUrl}
            alt=""
            onError={() => setCoverFailed(true)}
            className="vimbral-layer vimbral-vinyl-artwork absolute left-1/2 top-1/2 z-10 size-[62%] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-primary/80 object-cover shadow-xl ring-2 ring-black/70"
            draggable={false}
          />
        ) : (
          <div className="vimbral-layer absolute left-1/2 top-1/2 z-10 flex size-[62%] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-primary/80 bg-primary text-primary-foreground shadow-xl">
            <span className="flex flex-col items-center gap-1 text-center text-[10px] font-semibold leading-tight">
              <Music2 aria-hidden="true" className="size-8" />
              {coverFailed && <span>{t("feed_cover_unavailable")}</span>}
            </span>
          </div>
        )}
        <div className="pointer-events-none absolute inset-0 rounded-full ring-4 ring-inset ring-background/25" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-[2%] rounded-full border border-white/10 shadow-[0_1px_5px_2px_rgba(255,255,255,0.08)_inset]" />
      </div>

      {!isPlaying && (
        <span className="vimbral-layer absolute inset-0 z-20 flex items-center justify-center rounded-full bg-background/25 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
          <Play className="h-10 w-10 fill-primary-foreground text-primary-foreground" />
        </span>
      )}
    </button>
  );
}
