"use client";

import Image from "next/image";
import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ArrowRight } from "lucide-react";

gsap.registerPlugin(ScrollTrigger);
import { SHOWCASE_LOOKS } from "@/components/home/showcaseLooks";
import { Button } from "@/components/ui/button";
import { href } from "@/lib/router";
import type { Category } from "@/lib/types";
import { cn } from "@/lib/utils";

interface StorytellingChaptersSectionProps {
  selectedLookIdx: number;
  onSelectLook: (index: number) => void;
  categories: Category[];
}

const CHAPTER_TRANSFORMS = [
  "scale(0.97) translate3d(0%, 0%, 0) rotate(0deg)",
  "scale(1.09) translate3d(-2%, 2%, 0) rotate(-1.5deg)",
  "scale(1.07) translate3d(2%, -3%, 0) rotate(1.5deg)",
] as const;

export function StorytellingChaptersSection({
  selectedLookIdx,
  onSelectLook,
  categories,
}: StorytellingChaptersSectionProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const bgWordRef = useRef<HTMLDivElement>(null);
  const glowLayerRef = useRef<HTMLDivElement>(null);
  const garmentDriftRef = useRef<HTMLDivElement>(null);
  const pointerTiltRef = useRef<HTMLDivElement>(null);
  const modelWrapRef = useRef<HTMLDivElement>(null);
  const storyFlightTargetRef = useRef<HTMLDivElement>(null);
  const hasMountedLookRef = useRef(false);
  const railFillRef = useRef<HTMLDivElement>(null);

  const quickTiltXRef = useRef<((v: number) => void) | null>(null);
  const quickTiltYRef = useRef<((v: number) => void) | null>(null);
  const quickShiftXRef = useRef<((v: number) => void) | null>(null);
  const quickShiftYRef = useRef<((v: number) => void) | null>(null);

  const [activeChapter, setActiveChapter] = useState(0);
  const activeLook = SHOWCASE_LOOKS[selectedLookIdx] ?? SHOWCASE_LOOKS[0];

  const categoryTargetHref = useMemo(() => {
    const match = categories.find((c) =>
      c.slug.toLowerCase().includes(activeLook.categoryHint)
    );
    return match ? href(`/categoria/${match.slug}`) : href("/catalogo");
  }, [categories, activeLook.categoryHint]);

  // Parallax sutil al puntero dentro de la vitrina macro (solo escritorio)
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      !window.matchMedia("(hover: hover) and (pointer: fine)").matches ||
      !pointerTiltRef.current
    ) {
      return;
    }

    const target = pointerTiltRef.current;
    quickTiltXRef.current = gsap.quickTo(target, "rotationX", {
      duration: 0.55,
      ease: "power3.out",
    });
    quickTiltYRef.current = gsap.quickTo(target, "rotationY", {
      duration: 0.55,
      ease: "power3.out",
    });
    quickShiftXRef.current = gsap.quickTo(target, "x", {
      duration: 0.55,
      ease: "power3.out",
    });
    quickShiftYRef.current = gsap.quickTo(target, "y", {
      duration: 0.55,
      ease: "power3.out",
    });

    return () => {
      quickTiltXRef.current = null;
      quickTiltYRef.current = null;
      quickShiftXRef.current = null;
      quickShiftYRef.current = null;
    };
  }, []);

  const handleStagePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!quickTiltXRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    quickTiltYRef.current?.(nx * 5.5);
    quickTiltXRef.current?.(-ny * 4);
    quickShiftXRef.current?.(nx * 8);
    quickShiftYRef.current?.(ny * 5);
  };

  const handleStagePointerLeave = () => {
    quickTiltYRef.current?.(0);
    quickTiltXRef.current?.(0);
    quickShiftXRef.current?.(0);
    quickShiftYRef.current?.(0);
  };

  // Caída suave al cambiar de look dentro de la vitrina de detalles
  useEffect(() => {
    if (!hasMountedLookRef.current) {
      hasMountedLookRef.current = true;
      return;
    }
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    const target = storyFlightTargetRef.current;
    if (!target) return;
    gsap.killTweensOf(target);
    gsap
      .timeline({
        onComplete: () => {
          gsap.set(target, { clearProps: "transform" });
        },
      })
      .fromTo(
        target,
        { y: -28, scaleY: 1.04, scaleX: 0.95, rotation: -2.2, transformOrigin: "50% 8%" },
        { y: 4, scaleY: 0.976, scaleX: 1.018, rotation: 0.8, duration: 0.42, ease: "power2.out" }
      )
      .to(target, { y: 0, scaleY: 1, scaleX: 1, rotation: 0, duration: 0.34, ease: "power2.out" });
  }, [selectedLookIdx]);

  // Caída suave al entrar en móvil (< 1024px) cuando la prenda asoma en pantalla
  useEffect(() => {
    const mm = gsap.matchMedia();
    mm.add("(max-width: 1023px) and (prefers-reduced-motion: no-preference)", () => {
      const target = storyFlightTargetRef.current;
      if (!target) return;
      gsap.fromTo(
        target,
        { y: -38, scaleY: 1.05, scaleX: 0.94, rotation: -2, opacity: 0.2, transformOrigin: "50% 8%" },
        {
          y: 0,
          scaleY: 1,
          scaleX: 1,
          rotation: 0,
          opacity: 1,
          duration: 0.72,
          ease: "power3.out",
          clearProps: "transform,opacity",
          scrollTrigger: {
            trigger: target,
            start: "top 86%",
            once: true,
          },
        }
      );
    });
    return () => mm.revert();
  }, []);

  // Scrollytelling contextual guiado por progreso + parallax multiplano
  useEffect(() => {
    let rafId: number | null = null;
    let lastChapter = -1;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const updateOnScroll = () => {
      rafId = null;
      const track = sectionRef.current;
      if (!track) return;

      const rect = track.getBoundingClientRect();

      if (window.innerWidth < 1024) {
        if (glowLayerRef.current) {
          glowLayerRef.current.style.transform = "translate3d(0, 0, 0)";
        }
        if (garmentDriftRef.current) {
          garmentDriftRef.current.style.transform = "translate3d(0, 0, 0)";
        }
        if (bgWordRef.current) {
          if (reduced) {
            bgWordRef.current.style.transform = "translate3d(0, 0, 0)";
          } else {
            const vp = Math.min(1, Math.max(0, (window.innerHeight - rect.top) / (window.innerHeight + rect.height)));
            bgWordRef.current.style.transform = `translate3d(${(0.5 - vp) * 16}%, 0, 0)`;
          }
        }
        return;
      }

      const scrollable = Math.max(1, track.offsetHeight - window.innerHeight);
      const p = Math.min(1, Math.max(0, -rect.top / scrollable));

      if (railFillRef.current) {
        railFillRef.current.style.transform = `scaleY(${Math.max(0.08, p)})`;
      }
      if (!reduced) {
        if (bgWordRef.current) {
          bgWordRef.current.style.transform = `translate3d(${(0.5 - p) * 26}%, ${(p - 0.5) * -42}px, 0)`;
        }
        if (glowLayerRef.current) {
          glowLayerRef.current.style.transform = `translate3d(0, ${(p - 0.5) * 44}px, 0)`;
        }
        if (garmentDriftRef.current) {
          garmentDriftRef.current.style.transform = `translate3d(0, ${(0.5 - p) * 24}px, 0)`;
        }
      }

      const nextIdx = Math.min(2, Math.floor(p * 2.999));
      if (nextIdx !== lastChapter) {
        lastChapter = nextIdx;
        setActiveChapter(nextIdx);
      }
    };

    const onScroll = () => {
      if (rafId === null) {
        rafId = window.requestAnimationFrame(updateOnScroll);
      }
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    updateOnScroll();

    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, []);

  const jumpToChapter = (chapterIndex: number) => {
    setActiveChapter(chapterIndex);
    const track = sectionRef.current;
    if (!track || window.innerWidth < 1024) return;
    const absTop = track.getBoundingClientRect().top + window.scrollY;
    const scrollable = Math.max(0, track.offsetHeight - window.innerHeight);
    window.scrollTo({
      top: absTop + (chapterIndex / 2) * scrollable,
      behavior: "smooth",
    });
  };

  const currentHotspot = activeLook.hotspots[activeChapter] ?? activeLook.hotspots[0];
  const currentWord = activeLook.chapterWords[activeChapter] ?? activeLook.wordmark;

  return (
    <section
      id="atelier-detalles"
      ref={sectionRef}
      aria-label="Detalles de confección y textura"
      className="relative w-full scroll-mt-[90px] bg-cream-deep text-foreground lg:h-[235vh]"
    >
      <div className="relative flex w-full flex-col justify-between overflow-hidden px-4 py-12 sm:px-6 lg:sticky lg:top-[90px] lg:h-[calc(100svh-90px)] lg:py-8">
        {/* Tipografía editorial gigante en paralaje horizontal + vertical detrás de la prenda */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 overflow-hidden select-none"
        >
          <div ref={bgWordRef} className="text-center will-change-transform">
            <span className="block whitespace-nowrap font-editorial text-[22vw] font-bold italic leading-none tracking-[-0.04em] text-camel/[0.08] uppercase lg:text-[17vw]">
              {currentWord}
            </span>
          </div>
        </div>

        <div className="relative z-10 mx-auto grid w-full max-w-6xl flex-1 items-center gap-8 lg:grid-cols-[0.9fr_1.1fr] lg:gap-12">
          {/* Columna izquierda: capítulos narrativos + selector de prenda */}
          <div className="order-2 flex flex-col gap-5 lg:order-1">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-camel-deep">
                CONFECCIÓN AL DETALLE · {activeLook.code}
              </p>
              <h2 className="mt-2 font-editorial text-4xl font-semibold leading-[1.02] tracking-tight sm:text-5xl">
                {activeLook.name}
              </h2>
              <p className="mt-2.5 max-w-md text-sm leading-relaxed text-muted-foreground">
                {activeLook.subtitle}
              </p>
            </div>

            {/* Selector rápido entre las 3 siluetas */}
            <div className="flex flex-wrap gap-2">
              {SHOWCASE_LOOKS.map((look, idx) => (
                <button
                  key={look.id}
                  type="button"
                  onClick={() => onSelectLook(idx)}
                  className={cn(
                    "inline-flex h-9 items-center gap-2 rounded-full border px-3.5 text-xs font-medium transition",
                    idx === selectedLookIdx
                      ? "border-foreground bg-foreground text-background shadow-card"
                      : "border-border bg-card/85 text-foreground hover:border-camel"
                  )}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: look.swatchHex }}
                  />
                  {look.shortLabel}
                </button>
              ))}
            </div>

            {/* Lista de los 3 capítulos interactivos */}
            <div className="flex flex-col gap-2.5">
              {activeLook.hotspots.map((spot, idx) => {
                const isActive = idx === activeChapter;
                return (
                  <button
                    key={spot.title}
                    type="button"
                    onClick={() => jumpToChapter(idx)}
                    aria-current={isActive ? "step" : undefined}
                    className={cn(
                      "group flex items-start gap-3.5 rounded-[1.3rem] border p-4 text-left transition duration-200",
                      isActive
                        ? "border-camel bg-card shadow-card"
                        : "border-transparent bg-card/45 opacity-75 hover:bg-card/80 hover:opacity-100"
                    )}
                  >
                    <span
                      className={cn(
                        "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-semibold tabular-nums transition",
                        isActive
                          ? "bg-foreground text-background"
                          : "bg-secondary text-muted-foreground"
                      )}
                    >
                      0{idx + 1}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[13.5px] font-semibold">
                        {spot.title}
                      </span>
                      <span className="mt-1 block text-[12.5px] leading-relaxed text-muted-foreground">
                        {spot.description}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button asChild className="h-11 rounded-full px-6 text-xs font-semibold">
                <a href={categoryTargetHref}>
                  Ver piezas similares
                  <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                </a>
              </Button>
            </div>
          </div>

          {/* Columna derecha: escena central con paralaje multiplano + zoom contextual + pin luminoso */}
          <div className="relative order-1 flex flex-col items-center justify-center lg:order-2">
            <div
              onPointerMove={handleStagePointerMove}
              onPointerLeave={handleStagePointerLeave}
              style={{ perspective: "1100px" }}
              className="relative flex h-[380px] w-full items-center justify-center overflow-hidden rounded-[2rem] border border-border/80 bg-[#FAF6EE] shadow-soft sm:h-[440px] lg:h-[min(74svh,620px)]"
            >
              {/* Luz ambiental cálida en paralaje detrás de la prenda */}
              <div
                ref={glowLayerRef}
                aria-hidden="true"
                className="pointer-events-none absolute -inset-8 will-change-transform"
                style={{
                  background:
                    "radial-gradient(circle at 50% 45%, rgba(176,137,104,0.22) 0%, transparent 66%)",
                }}
              />

              {/* Capas separadas: deriva al scroll -> inclinación al puntero -> zoom por capítulo */}
              <div
                ref={garmentDriftRef}
                className="relative flex h-full w-full items-center justify-center will-change-transform"
              >
                <div
                  ref={pointerTiltRef}
                  className="relative flex h-full w-full items-center justify-center will-change-transform"
                  style={{ transformStyle: "preserve-3d" }}
                >
                  <div
                    ref={modelWrapRef}
                    style={{
                      transform: CHAPTER_TRANSFORMS[activeChapter],
                      transition: "transform 0.72s cubic-bezier(0.16, 1, 0.3, 1)",
                    }}
                    className="relative aspect-[9/11] h-[84%] max-h-[505px] w-auto will-change-transform"
                  >
                    {/* Blanco receptor del puente Hero -> Storytelling */}
                    <div
                      ref={storyFlightTargetRef}
                      data-flight-target="story"
                      className="relative h-full w-full will-change-transform"
                    >
                      <Image
                        src={activeLook.cutoutSrc}
                        alt={activeLook.name}
                        fill
                        sizes="(max-width: 1024px) 78vw, 460px"
                        className="object-contain drop-shadow-[0_24px_34px_rgba(34,28,21,0.26)]"
                      />
                    </div>

                    {/* Hotspots anclados a coordenadas anatómicas exactas */}
                    <div
                      data-flight-hotspots="story"
                      className="pointer-events-none absolute inset-0 z-20 will-change-transform [&>button]:pointer-events-auto"
                    >
                      {activeLook.hotspots.map((spot, idx) => {
                        const active = idx === activeChapter;
                        return (
                          <button
                            key={spot.title}
                            type="button"
                            onClick={() => jumpToChapter(idx)}
                            aria-label={`Detalle 0${idx + 1}: ${spot.title}`}
                            style={{ top: spot.top, left: spot.left }}
                            className={cn(
                              "absolute -translate-x-1/2 -translate-y-1/2 transition duration-300",
                              active ? "scale-100 opacity-100" : "scale-90 opacity-60 hover:opacity-100"
                            )}
                          >
                            <span
                              className={cn(
                                "relative flex h-5 w-5 items-center justify-center rounded-full border-2 shadow-card",
                                active
                                  ? "border-[#FFFDF9] bg-foreground"
                                  : "border-foreground/40 bg-[#FFFDF9]"
                              )}
                            >
                              {active && (
                                <span className="absolute inset-0 animate-ping rounded-full bg-camel/65" />
                              )}
                              <span
                                className={cn(
                                  "relative h-1.5 w-1.5 rounded-full",
                                  active ? "bg-[#F7F1E8]" : "bg-foreground"
                                )}
                              />
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              {/* Sombra de contacto suave bajo la prenda al aterrizar en #FAF6EE */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute bottom-10 left-1/2 -translate-x-1/2"
              >
                <div
                  data-flight-shadow="story"
                  className="h-5 w-44 rounded-full blur-md will-change-transform sm:w-52"
                  style={{
                    background:
                      "radial-gradient(ellipse at center, rgba(34, 28, 21, 0.22) 0%, transparent 72%)",
                  }}
                />
              </div>

              {/* Etiqueta contextual flotante del detalle iluminado */}
              <div className="pointer-events-none absolute inset-x-4 bottom-4 flex items-center justify-between gap-2">
                <div className="rounded-full border border-border bg-card/92 px-3.5 py-1.5 text-xs font-medium text-foreground shadow-card backdrop-blur-md">
                  <span className="mr-1.5 font-mono text-[10.5px] font-semibold text-camel-deep">
                    0{activeChapter + 1}
                  </span>
                  {currentHotspot.title}
                </div>
              </div>

              {/* Carril de progreso vertical en escritorio */}
              <div
                aria-hidden="true"
                className="absolute right-4 top-1/2 hidden h-32 w-1 -translate-y-1/2 overflow-hidden rounded-full bg-foreground/10 lg:block"
              >
                <div
                  ref={railFillRef}
                  className="h-full w-full origin-top rounded-full bg-camel-deep will-change-transform"
                  style={{ transform: "scaleY(0.15)" }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
