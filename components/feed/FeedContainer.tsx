// components/feed/FeedContainer.tsx
"use client";

import { useCallback, useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import type { FeedItem } from "@/lib/feed/publicPosts";
import * as audioEngine from "@/lib/audio-engine";
import { handOff } from "@/lib/play-queue";
import { songPath } from "@/lib/songs";
import { useReducedMotion } from "framer-motion";
import TrackScreen from "./TrackScreen";
import PostScreen from "./PostScreen";
import CommentsPanel, { type CommentTarget } from "./CommentsPanel";
import FeedScrollNav from "./FeedScrollNav";
import FeedShareButton from "./FeedShareButton";
import { USERNAME_PATTERN } from "@/lib/username";
import { FollowButton } from "@/components/red/follow-button";
import { useToast } from "@/components/toast-provider";
import { useFeedLikes } from "@/hooks/use-feed-likes";
import type { FollowedProfiles } from "@/hooks/use-followed-profiles";

interface FeedContainerProps {
  items: FeedItem[];
  isSampleFeed: boolean;
  suspended?: boolean;
  footer?: ReactNode;
  follows: FollowedProfiles;
}

export default function FeedContainer({ items, isSampleFeed, suspended = false, footer, follows }: FeedContainerProps) {
  const reducedMotion = useReducedMotion();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sectionRefs = useRef<(HTMLDivElement | null)[]>([]);

  const [selectedIndex, setActiveIndex] = useState(0);
  const [previousCount, setPreviousCount] = useState(items.length);
  const lastIndex = Math.max(0, items.length - (footer ? 0 : 1));
  const activeIndex = Math.min(selectedIndex, lastIndex);
  if (previousCount !== items.length) {
    setPreviousCount(items.length);
    if (selectedIndex !== activeIndex) setActiveIndex(activeIndex);
  }
  // Reproducción centralizada en el motor global (lib/audio-engine): un único
  // <audio> para toda la app, sin colisiones con la discografía del perfil.
  const [engine, setEngine] = useState<audioEngine.AudioEngineState>(audioEngine.getState);
  useEffect(() => audioEngine.subscribe(setEngine), []);
  const { likeOf, toggle } = useFeedLikes(items, !isSampleFeed);
  const { showToast } = useToast();
  // En escritorio el panel de comentarios está siempre abierto y sigue a la
  // pista activa; en móvil este estado controla la hoja inferior.
  const [mobileCommentsOpen, setMobileCommentsOpen] = useState(false);

  const itemsRef = useRef(items);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  const activeItem = items[activeIndex];
  const activeTrack = activeItem?.kind === "track" ? activeItem.track : null;
  const activeAudioUrl = activeTrack?.audioUrl;

  // Elemento comentable activo (canción o publicación) — el panel de
  // comentarios sigue a cualquiera de los dos, no solo a canciones.
  const activeCommentsTarget: CommentTarget | null =
    activeItem?.kind === "track"
      ? { kind: "track", id: activeItem.track.id, title: `${activeItem.track.title} — ${activeItem.track.artistName}` }
      : activeItem?.kind === "post"
        ? { kind: "post", id: activeItem.post.id, title: activeItem.post.caption || activeItem.post.authorName }
        : null;

  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
            const index = sectionRefs.current.findIndex((el) => el === entry.target);
            if (index !== -1) setActiveIndex(index);
          }
        });
      },
      { root, threshold: [0.6] }
    );
    sectionRefs.current.forEach((el) => el && observer.observe(el));
    return () => observer.disconnect();
  }, [items, suspended]);

  // Al cambiar la pista activa (por scroll), el motor la reproduce desde 0 y,
  // al terminar, avanza al siguiente ítem del feed. Una publicación no tiene
  // audio propio: se pausa el motor (el video, si lo hay, lo maneja PostScreen).
  //
  const playTrack = (url: string) => {
    const goTo = (index: number) => {
      const section = sectionRefs.current[index];
      if (!section) return;
      // En segundo plano el navegador no avisa qué sección se ve, así que el
      // desplazamiento solo no cambiaría de pista: se activa directamente.
      if (document.hidden) setActiveIndex(index);
      section.scrollIntoView({
        behavior: document.hidden || window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
        block: "start",
      });
    };
    const trackFrom = (step: 1 | -1) => {
      const list = itemsRef.current;
      for (let i = activeIndex + step; i >= 0 && i < list.length; i += step) {
        if (list[i].kind === "track") return i;
      }
      return -1;
    };
    const skip = (step: 1 | -1) => () => {
      const target = trackFrom(step);
      if (target >= 0) goTo(target);
    };
    audioEngine.play(url, {
      // Con la pantalla bloqueada no tiene sentido detenerse en una foto.
      onEnded: () => (document.hidden ? skip(1)() : goTo(activeIndex + 1)),
      metadata: activeTrack
        ? { title: activeTrack.title, artist: activeTrack.artistName, artwork: activeTrack.coverImageUrl, href: isSampleFeed ? "/" : songPath(activeTrack.id) }
        : undefined,
      onNext: skip(1),
      onPrevious: skip(-1),
      ownControls: true,
    });
  };
  // Es un Effect Event para leer la lista y los datos de la pista sin depender
  // de ellos: si el efecto dependiera de `items`, cargar más contenido volvería
  // a reproducir una canción que la persona había pausado.
  const startTrack = useEffectEvent(playTrack);
  // Quien vuelve al feed escuchando algo no pierde su canción: lo primero del feed
  // espera a que se desplace o pulse reproducir.
  const waitForGesture = useRef<boolean | null>(null);
  useEffect(() => {
    if (waitForGesture.current === null) {
      waitForGesture.current = audioEngine.getState().playing && audioEngine.getNowPlaying()?.ownControls === false;
      if (waitForGesture.current) return;
    }
    if (!activeAudioUrl || suspended) {
      audioEngine.pause();
      return;
    }
    startTrack(activeAudioUrl);
  }, [activeIndex, activeAudioUrl, suspended]);

  // Al salir del feed la música sigue en la barra inferior, con lo que queda por
  // oír. Si estaba en pausa, se detiene como siempre.
  useEffect(() => () => handOff(itemsRef.current.flatMap(item => item.kind === "track" ? [{
    audioUrl: item.track.audioUrl, title: item.track.title, artist: item.track.artistName,
    artwork: item.track.coverImageUrl, href: songPath(item.track.id),
  }] : [])), []);

  const isPlaying = activeTrack != null && engine.url === activeTrack.audioUrl && engine.playing;
  const isActiveLoaded = activeTrack != null && engine.url === activeTrack.audioUrl;
  const currentTime = isActiveLoaded ? engine.currentTime : 0;
  const duration = isActiveLoaded ? engine.duration : 0;

  const togglePlay = () => {
    if (!activeTrack || suspended) return;
    if (audioEngine.isCurrent(activeTrack.audioUrl) && audioEngine.getState().playing) audioEngine.pause();
    else playTrack(activeTrack.audioUrl);
  };

  const seek = useCallback(
    (time: number) => {
      if (activeTrack && audioEngine.isCurrent(activeTrack.audioUrl)) audioEngine.seek(time);
    },
    [activeTrack]
  );

  const toggleLike = useCallback(async (item: FeedItem) => {
    const result = await toggle(item);
    if (result === "signed-out") showToast("Inicia sesión para guardar tus me gusta.", "error");
    if (result === "error") showToast("No pudimos guardar tu me gusta. Inténtalo de nuevo.", "error");
  }, [toggle, showToast]);

  // El feed de muestra no tiene perfiles reales a los que seguir.
  const followFor = (profileId: string, name: string) => isSampleFeed ? null
    : <FollowButton compact profileId={profileId} name={name} follows={follows} />;

  const registerSection = useCallback(
    (index: number) => (el: HTMLDivElement | null) => {
      sectionRefs.current[index] = el;
    },
    []
  );

  const scrollToIndex = useCallback((index: number) => {
    sectionRefs.current[index]?.scrollIntoView({ behavior: reducedMotion ? "instant" : "smooth", block: "start" });
  }, [reducedMotion]);

  // Info de compartir del ítem activo — el botón de compartir vive una sola
  // vez, debajo de la cápsula de subir/bajar, en vez de repetirse dentro de
  // cada tarjeta del feed.
  const activeUsername = activeItem?.kind === "track" ? activeItem.track.username : activeItem?.post.username;
  const sharePath = isSampleFeed ? "/" : activeUsername && USERNAME_PATTERN.test(activeUsername) ? `/${encodeURIComponent(activeUsername)}` : null;
  const activeShare = activeItem && sharePath
    ? activeItem.kind === "track"
      ? {
          // La canción tiene página propia: quien abre el enlace oye esa y no otra.
          url: isSampleFeed ? sharePath : songPath(activeItem.track.id),
          title: `${activeItem.track.title} — ${activeItem.track.artistName}`,
        }
      : {
          url: sharePath,
          title: activeItem.post.caption || activeItem.post.authorName,
        }
    : null;

  return (
    <div className="flex h-dvh w-full">
      <div className="relative h-dvh min-w-0 flex-1">
        <div
          ref={containerRef}
          className="h-dvh w-full snap-y snap-mandatory overflow-y-scroll overscroll-y-contain scroll-smooth motion-reduce:scroll-auto scrollbar-none [&::-webkit-scrollbar]:hidden"
        >
          {items.map((item, index) =>
            item.kind === "track" ? (
              <TrackScreen
                key={item.id}
                ref={registerSection(index)}
                track={item.track}
                followAction={followFor(item.track.profileId, item.track.artistName)}
                isActive={!suspended && index === activeIndex}
                isPlaying={index === activeIndex && isPlaying}
                playbackFailed={index === activeIndex && isActiveLoaded && Boolean(engine.error)}
                currentTime={index === activeIndex ? currentTime : 0}
                duration={index === activeIndex ? duration : item.track.durationSeconds ?? 0}
                isLiked={likeOf(item.id).liked}
                likeCount={likeOf(item.id).total}
                onTogglePlay={togglePlay}
                onSeek={seek}
                onToggleLike={() => void toggleLike(item)}
                onOpenComments={() => setMobileCommentsOpen(true)}
              />
            ) : (
              <PostScreen
                key={item.id}
                ref={registerSection(index)}
                post={item.post}
                followAction={followFor(item.post.profileId, item.post.authorName)}
                isActive={!suspended && index === activeIndex}
                isLiked={likeOf(item.id).liked}
                likeCount={likeOf(item.id).total}
                onToggleLike={() => void toggleLike(item)}
                onOpenComments={() => setMobileCommentsOpen(true)}
              />
            )
          )}
          {footer && <div ref={registerSection(items.length)} className="flex h-dvh snap-start snap-always items-center justify-center px-6 pb-32 pt-48 lg:pt-24">
            {footer}
          </div>}
        </div>

        <div className="pointer-events-none absolute right-4 top-1/2 z-20 flex -translate-y-1/2 flex-col items-center gap-3 sm:right-6">
          <FeedScrollNav
            canGoPrev={activeIndex > 0}
            canGoNext={activeIndex < lastIndex}
            onPrev={() => scrollToIndex(activeIndex - 1)}
            onNext={() => scrollToIndex(activeIndex + 1)}
          />
          {activeShare && <FeedShareButton key={`${activeItem?.id}:${activeShare.url}`} shareUrl={activeShare.url} shareTitle={activeShare.title} />}
        </div>
      </div>

      <CommentsPanel
        target={activeCommentsTarget}
        isSample={isSampleFeed}
        mobileOpen={mobileCommentsOpen && !suspended}
        onCloseMobile={() => setMobileCommentsOpen(false)}
      />
    </div>
  );
}
