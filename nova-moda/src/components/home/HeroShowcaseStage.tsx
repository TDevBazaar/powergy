"use client";

import Image from "next/image";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  type PointerEvent as ReactPointerEvent,
} from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { ArrowRight, ChevronLeft, ChevronRight, Sparkles } from "lucide-react";
import { SHOWCASE_LOOKS } from "@/components/home/showcaseLooks";
import { LazyImage } from "@/components/shop/LazyImage";
import { Button } from "@/components/ui/button";
import { formatPrice, formatPriceLabel } from "@/lib/format";
import { href, navigate } from "@/lib/router";
import type { Category, Product } from "@/lib/types";
import { cn } from "@/lib/utils";

gsap.registerPlugin(ScrollTrigger, useGSAP);

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

interface HeroShowcaseStageProps {
  selectedLookIdx: number;
  onSelectLook: (index: number) => void;
  promo: Product | null;
  primaryCategory?: Category;
  onExploreDetails: () => void;
}

export function HeroShowcaseStage({
  selectedLookIdx,
  onSelectLook,
  promo,
  primaryCategory,
  onExploreDetails,
}: HeroShowcaseStageProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const glowScrollRef = useRef<HTMLDivElement>(null);
  const glowPointerRef = useRef<HTMLDivElement>(null);
  const wordBackScrollRef = useRef<HTMLDivElement>(null);
  const wordBackPointerRef = useRef<HTMLDivElement>(null);
  const wordBackRef = useRef<HTMLDivElement>(null);
  const wordFrontRef = useRef<HTMLDivElement>(null);
  const copyScrollRef = useRef<HTMLDivElement>(null);
  const garmentScrollRef = useRef<HTMLDivElement>(null);
  const heroFlightSlotRef = useRef<HTMLDivElement>(null);
  const tiltLayerRef = useRef<HTMLDivElement>(null);
  const shadowRef = useRef<HTMLDivElement>(null);
  const garmentStageRef = useRef<HTMLDivElement>(null);
  const prevLookIdxRef = useRef<number | null>(null);
  const pointerDownXRef = useRef<number | null>(null);

  const quickRotXRef = useRef<((v: number) => void) | null>(null);
  const quickRotYRef = useRef<((v: number) => void) | null>(null);
  const quickMoveXRef = useRef<((v: number) => void) | null>(null);
  const quickMoveYRef = useRef<((v: number) => void) | null>(null);
  const quickShadowXRef = useRef<((v: number) => void) | null>(null);
  const quickWordXRef = useRef<((v: number) => void) | null>(null);
  const quickWordYRef = useRef<((v: number) => void) | null>(null);
  const quickGlowXRef = useRef<((v: number) => void) | null>(null);
  const quickGlowYRef = useRef<((v: number) => void) | null>(null);

  const activeLook = SHOWCASE_LOOKS[selectedLookIdx] ?? SHOWCASE_LOOKS[0];

  const stepLook = useCallback(
    (delta: number) => {
      const len = SHOWCASE_LOOKS.length;
      onSelectLook((selectedLookIdx + delta + len) % len);
    },
    [selectedLookIdx, onSelectLook]
  );

  // Entrada editorial inicial + parallax multiplano al scroll y al puntero
  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add("(prefers-reduced-motion: no-preference)", () => {
        if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
          if (tiltLayerRef.current && shadowRef.current) {
            quickRotXRef.current = gsap.quickTo(tiltLayerRef.current, "rotationX", {
              duration: 0.55,
              ease: "power3.out",
            });
            quickRotYRef.current = gsap.quickTo(tiltLayerRef.current, "rotationY", {
              duration: 0.55,
              ease: "power3.out",
            });
            quickMoveXRef.current = gsap.quickTo(tiltLayerRef.current, "x", {
              duration: 0.55,
              ease: "power3.out",
            });
            quickMoveYRef.current = gsap.quickTo(tiltLayerRef.current, "y", {
              duration: 0.55,
              ease: "power3.out",
            });
            quickShadowXRef.current = gsap.quickTo(shadowRef.current, "x", {
              duration: 0.55,
              ease: "power3.out",
            });
          }

          if (wordBackPointerRef.current) {
            quickWordXRef.current = gsap.quickTo(wordBackPointerRef.current, "x", {
              duration: 0.72,
              ease: "power3.out",
            });
            quickWordYRef.current = gsap.quickTo(wordBackPointerRef.current, "y", {
              duration: 0.72,
              ease: "power3.out",
            });
          }

          if (glowPointerRef.current) {
            quickGlowXRef.current = gsap.quickTo(glowPointerRef.current, "x", {
              duration: 0.85,
              ease: "power2.out",
            });
            quickGlowYRef.current = gsap.quickTo(glowPointerRef.current, "y", {
              duration: 0.85,
              ease: "power2.out",
            });
          }
        }
      });

      mm.add("(min-width: 1024px) and (prefers-reduced-motion: no-preference)", () => {
        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: sectionRef.current,
            start: "top 92px",
            end: "bottom top",
            scrub: 0.35,
            invalidateOnRefresh: true,
          },
        });

        if (glowScrollRef.current) {
          tl.fromTo(
            glowScrollRef.current,
            { yPercent: 0, scale: 1 },
            { yPercent: 22, scale: 1.1, ease: "none" },
            0
          );
        }
        if (wordBackScrollRef.current) {
          tl.fromTo(
            wordBackScrollRef.current,
            { y: 0, xPercent: 0 },
            { y: 155, xPercent: -6, ease: "none" },
            0
          );
        }
        if (copyScrollRef.current) {
          tl.fromTo(
            copyScrollRef.current,
            { y: 0 },
            { y: -44, ease: "none" },
            0
          );
        }
      });

      mm.add("(max-width: 1023px) and (prefers-reduced-motion: no-preference)", () => {
        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: sectionRef.current,
            start: "top 92px",
            end: "bottom top",
            scrub: 0.35,
            invalidateOnRefresh: true,
          },
        });

        if (glowScrollRef.current) {
          tl.fromTo(
            glowScrollRef.current,
            { yPercent: 0 },
            { yPercent: 14, ease: "none" },
            0
          );
        }
        if (wordBackScrollRef.current) {
          tl.fromTo(
            wordBackScrollRef.current,
            { y: 0 },
            { y: 78, ease: "none" },
            0
          );
        }
        if (garmentScrollRef.current) {
          tl.fromTo(
            garmentScrollRef.current,
            { y: 0 },
            { y: -52, ease: "none" },
            0
          );
        }
      });
    },
    { scope: sectionRef }
  );

  // Entrada editorial sincronizada tras el splash + caída física de tela real
  useIsomorphicLayoutEffect(() => {
    const prevIdx = prevLookIdxRef.current;
    const isInitialMount = prevIdx === null || prevIdx === selectedLookIdx;

    if (
      typeof window !== "undefined" &&
      (window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
        (isInitialMount && window.scrollY > 40))
    ) {
      delete document.documentElement.dataset.heroIntro;
      prevLookIdxRef.current = selectedLookIdx;
      return;
    }

    const stage = garmentStageRef.current;
    const shadow = shadowRef.current;
    const section = sectionRef.current;
    if (!stage || !section) {
      delete document.documentElement.dataset.heroIntro;
      return;
    }

    let cancelled = false;
    let activeTl: gsap.core.Timeline | null = null;
    let shadowTl: gsap.core.Timeline | null = null;
    let copyTl: gsap.core.Tween | null = null;
    let titleTl: gsap.core.Tween | null = null;
    let wordBackTl: gsap.core.Tween | null = null;
    let promoTl: gsap.core.Tween | null = null;
    let observer: MutationObserver | null = null;
    let fallbackTimer: number | null = null;
    let imgEl: HTMLImageElement | null = null;
    let onImgLoad: (() => void) | null = null;

    if (isInitialMount) {
      const mobile = window.innerWidth < 1024;
      const startY = mobile ? -200 : -280;
      const titleLines = section.querySelectorAll(".hero-title-line");
      const copyBeats = section.querySelectorAll(".hero-copy-beat");
      const promoCard = section.querySelector(".hero-promo-card");

      // Estado inicial suspendido antes de caer la tela y revelarse las letras (evita flash estático)
      gsap.set(stage, {
        opacity: 0,
        y: startY,
        scaleX: 0.84,
        scaleY: 1.14,
        skewX: -3,
        rotation: -5.5,
        rotationX: 22,
        clipPath: "inset(0% 0% 24% 0%)",
        transformOrigin: "50% 8%",
      });
      if (shadow && window.scrollY < 16) {
        gsap.set(shadow, { scaleX: 0.25, scaleY: 0.45, opacity: 0.08 });
      }
      if (titleLines.length) {
        gsap.set(titleLines, { yPercent: 112, opacity: 0 });
      }
      if (copyBeats.length) {
        gsap.set(copyBeats, { y: 28, opacity: 0 });
      }
      if (promoCard) {
        gsap.set(promoCard, { y: 20, opacity: 0 });
      }
      if (wordBackRef.current) {
        gsap.set(wordBackRef.current, { x: 56, opacity: 0 });
      }

      const startDropSequence = () => {
        if (cancelled) return;
        prevLookIdxRef.current = selectedLookIdx;
        delete document.documentElement.dataset.heroIntro;

        // Entrada lenta y pausada de las letras del Hero (título en máscara + bloques escalonados)
        if (wordBackRef.current) {
          wordBackTl = gsap.to(wordBackRef.current, {
            x: 0,
            opacity: 1,
            duration: 1.85,
            delay: 0.12,
            ease: "power2.out",
            clearProps: "transform,opacity",
          });
        }

        if (titleLines.length) {
          titleTl = gsap.to(titleLines, {
            yPercent: 0,
            opacity: 1,
            duration: 1.5,
            delay: 0.18,
            stagger: 0.28,
            ease: "expo.out",
            clearProps: "transform,opacity",
          });
        }

        copyTl = gsap.to(copyBeats, {
          y: 0,
          opacity: 1,
          duration: 1.25,
          delay: 0.08,
          stagger: 0.22,
          ease: "power3.out",
          clearProps: "transform,opacity",
        });

        if (promoCard) {
          promoTl = gsap.to(promoCard, {
            y: 0,
            opacity: 1,
            duration: 1.05,
            delay: 1.12,
            ease: "power3.out",
            clearProps: "transform,opacity",
          });
        }

        // Caída gravitacional desde arriba + despliegue de tela + embolsado de aire + vaivén amortiguado
        activeTl = gsap.timeline({
          onComplete: () => {
            if (garmentStageRef.current) {
              gsap.set(garmentStageRef.current, {
                clearProps: "clipPath,transform,opacity",
              });
            }
          },
        });

        activeTl
          .to(stage, {
            opacity: 1,
            clipPath: "inset(0% 0% 0% 0%)",
            duration: 0.24,
            ease: "power2.out",
          })
          .to(
            stage,
            {
              y: 22,
              scaleX: 1.07,
              scaleY: 0.905,
              skewX: 2.2,
              rotation: 2.6,
              rotationX: -9,
              duration: 0.68,
              ease: "power2.in",
            },
            0
          )
          .to(stage, {
            y: -11,
            scaleX: 0.975,
            scaleY: 1.04,
            skewX: -1.1,
            rotation: -1.2,
            rotationX: 4,
            duration: 0.4,
            ease: "sine.inOut",
          })
          .to(stage, {
            y: 4,
            scaleX: 1.012,
            scaleY: 0.985,
            skewX: 0.4,
            rotation: 0.5,
            rotationX: -1.5,
            duration: 0.34,
            ease: "sine.inOut",
          })
          .to(stage, {
            y: 0,
            scaleX: 1,
            scaleY: 1,
            skewX: 0,
            rotation: 0,
            rotationX: 0,
            duration: 0.34,
            ease: "power2.out",
          });

        if (shadow && window.scrollY < 16) {
          shadowTl = gsap.timeline({
            onComplete: () => {
              if (shadowRef.current) {
                gsap.set(shadowRef.current, { clearProps: "transform" });
              }
            },
          });
          shadowTl
            .to(shadow, {
              scaleX: 1.16,
              scaleY: 1.05,
              opacity: 1,
              duration: 0.68,
              ease: "power2.in",
            })
            .to(shadow, {
              scaleX: 0.93,
              scaleY: 0.96,
              opacity: 0.72,
              duration: 0.4,
              ease: "sine.inOut",
            })
            .to(shadow, {
              scaleX: 1.03,
              opacity: 0.95,
              duration: 0.34,
              ease: "sine.inOut",
            })
            .to(shadow, {
              scaleX: 1,
              scaleY: 1,
              opacity: 1,
              duration: 0.34,
              ease: "power2.out",
            });
        }
      };

      const tryLaunchWhenVisible = () => {
        if (cancelled) return;
        const splashState = document.documentElement.dataset.launchSplash;
        const splashGoneOrLeaving =
          !splashState || splashState === "leaving";

        if (!splashGoneOrLeaving) return false;

        observer?.disconnect();
        observer = null;
        if (fallbackTimer !== null) {
          window.clearTimeout(fallbackTimer);
          fallbackTimer = null;
        }

        imgEl = stage.querySelector("img");
        if (!imgEl || (imgEl.complete && imgEl.naturalWidth > 0)) {
          startDropSequence();
        } else {
          onImgLoad = () => startDropSequence();
          imgEl.addEventListener("load", onImgLoad, { once: true });
          fallbackTimer = window.setTimeout(startDropSequence, 350);
        }
        return true;
      };

      if (!tryLaunchWhenVisible()) {
        observer = new MutationObserver(() => {
          tryLaunchWhenVisible();
        });
        observer.observe(document.documentElement, {
          attributes: true,
          attributeFilter: ["data-launch-splash"],
        });
        fallbackTimer = window.setTimeout(() => {
          if (!cancelled) startDropSequence();
        }, 1600);
      }

      return () => {
        cancelled = true;
        delete document.documentElement.dataset.heroIntro;
        observer?.disconnect();
        if (fallbackTimer !== null) window.clearTimeout(fallbackTimer);
        if (imgEl && onImgLoad) imgEl.removeEventListener("load", onImgLoad);
        activeTl?.kill();
        shadowTl?.kill();
        copyTl?.kill();
        titleTl?.kill();
        wordBackTl?.kill();
        promoTl?.kill();
        gsap.set(stage, { clearProps: "clipPath,transform,opacity" });
        if (shadow && window.scrollY < 16) {
          gsap.set(shadow, { clearProps: "transform,opacity" });
        }
        gsap.set(titleLines, { clearProps: "transform,opacity" });
        gsap.set(copyBeats, { clearProps: "transform,opacity" });
        if (promoCard) gsap.set(promoCard, { clearProps: "transform,opacity" });
        if (wordBackRef.current) gsap.set(wordBackRef.current, { clearProps: "transform,opacity" });
      };
    }

    // Relevo suave de prenda al cambiar entre siluetas (Abrigo / Chaqueta / Vestido)
    prevLookIdxRef.current = selectedLookIdx;
    gsap.killTweensOf(stage);
    activeTl = gsap.timeline({
      onComplete: () => {
        if (garmentStageRef.current) {
          gsap.set(garmentStageRef.current, {
            clearProps: "clipPath,transform,opacity",
          });
        }
      },
    });
    activeTl
      .fromTo(
        stage,
        {
          opacity: 0.15,
          y: -90,
          scaleX: 0.9,
          scaleY: 1.07,
          skewX: -1.8,
          rotation: -3.2,
          transformOrigin: "50% 8%",
        },
        {
          opacity: 1,
          y: 8,
          scaleX: 1.03,
          scaleY: 0.96,
          skewX: 1.2,
          rotation: 1.4,
          duration: 0.46,
          ease: "power2.out",
        }
      )
      .to(stage, {
        y: -3,
        scaleX: 0.992,
        scaleY: 1.014,
        skewX: -0.4,
        rotation: -0.5,
        duration: 0.3,
        ease: "sine.inOut",
      })
      .to(stage, {
        y: 0,
        scaleX: 1,
        scaleY: 1,
        skewX: 0,
        rotation: 0,
        duration: 0.32,
        ease: "power2.out",
      });

    for (const wordEl of [wordBackRef.current, wordFrontRef.current]) {
      if (wordEl) {
        gsap.fromTo(
          wordEl,
          { opacity: 0, yPercent: 18 },
          {
            opacity: 1,
            yPercent: 0,
            duration: 0.55,
            ease: "power3.out",
            clearProps: "transform,opacity",
          }
        );
      }
    }

    return () => {
      cancelled = true;
      activeTl?.kill();
    };
  }, [selectedLookIdx]);

  const handleStagePointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    if (!quickRotXRef.current || !sectionRef.current) return;
    const rect = sectionRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    quickRotYRef.current?.(nx * 10);
    quickRotXRef.current?.(-ny * 6.5);
    quickMoveXRef.current?.(nx * 14);
    quickMoveYRef.current?.(ny * 8);
    quickShadowXRef.current?.(-nx * 12);
    quickWordXRef.current?.(-nx * 26);
    quickWordYRef.current?.(-ny * 14);
    quickGlowXRef.current?.(nx * 18);
    quickGlowYRef.current?.(ny * 12);
  };

  const handleStagePointerLeave = () => {
    quickRotYRef.current?.(0);
    quickRotXRef.current?.(0);
    quickMoveXRef.current?.(0);
    quickMoveYRef.current?.(0);
    quickShadowXRef.current?.(0);
    quickWordXRef.current?.(0);
    quickWordYRef.current?.(0);
    quickGlowXRef.current?.(0);
    quickGlowYRef.current?.(0);
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    pointerDownXRef.current = e.clientX;
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (pointerDownXRef.current === null) return;
    const dx = e.clientX - pointerDownXRef.current;
    pointerDownXRef.current = null;
    if (Math.abs(dx) > 48) {
      stepLook(dx < 0 ? 1 : -1);
    }
  };

  return (
    <section
      ref={sectionRef}
      data-showcase-hero=""
      onPointerMove={handleStagePointerMove}
      onPointerLeave={handleStagePointerLeave}
      aria-label="Portada editorial en relieve 3D"
      style={{
        backgroundColor: activeLook.stageBgHex,
        transition: "background-color 0.65s cubic-bezier(0.22, 1, 0.36, 1)",
      }}
      className="relative flex min-h-[calc(100svh-5.75rem)] w-full items-center overflow-hidden text-[#FBF6EE]"
    >
      {/* Plano 0: Luz radial de estudio con paralaje profundo detrás de la prenda */}
      <div
        ref={glowScrollRef}
        data-parallax="hero-glow"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 will-change-transform"
      >
        <div
          ref={glowPointerRef}
          className="h-full w-full will-change-transform"
          style={{
            background: `radial-gradient(circle at 66% 48%, ${activeLook.stageGlowCss} 0%, transparent 56%)`,
            transition: "background 0.65s ease",
          }}
        />
      </div>

      {/* Plano 0.5: Tipografía gigante rellena con contraplaneo detrás de la prenda */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-1/2 z-[1] -translate-y-1/2 overflow-hidden select-none"
      >
        <div ref={wordBackScrollRef} data-parallax="hero-word" className="will-change-transform">
          <div ref={wordBackPointerRef} className="will-change-transform">
            <div
              ref={wordBackRef}
              data-hero-wordmark=""
              className="text-center lg:pr-[4vw] lg:text-right"
            >
              <span
                className="block whitespace-nowrap font-editorial text-[22vw] font-bold italic leading-[0.82] tracking-[-0.04em] uppercase lg:text-[15.5vw]"
                style={{ color: activeLook.wordFillCss }}
              >
                {activeLook.wordmark}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Contenedor principal con márgenes equilibrados */}
      <div className="relative z-10 mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:py-10">
        <div className="grid items-center gap-6 lg:grid-cols-[0.95fr_1.05fr] lg:gap-10">
          {/* Columna izquierda: copy editorial + acciones + swatches */}
          <div ref={copyScrollRef} className="order-2 max-w-xl will-change-transform lg:order-1">
            <div className="hero-copy-beat inline-flex items-center gap-2 rounded-full border border-[#E3D5BF]/25 bg-black/25 px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#E3D5BF] backdrop-blur-md">
              <Sparkles className="h-3.5 w-3.5 text-[#B08968]" />
              ATELIER DE MODA · LA HABANA
            </div>

            <h1 className="mt-4 font-editorial text-4xl font-semibold leading-[1.02] tracking-[-0.025em] text-[#FBF6EE] sm:text-6xl lg:text-[4.55rem]">
              <span className="line-mask">
                <span className="hero-title-line line-inner">
                  Ropa elegante que
                </span>
              </span>
              <span className="line-mask">
                <span className="hero-title-line line-inner italic font-medium text-[#E3D5BF]">
                  destaca en relieve
                </span>
              </span>
            </h1>

            <p className="hero-copy-beat mt-4 max-w-md text-[14.5px] leading-relaxed text-[#E3D5BF]/88 sm:text-base">
              Abrigos, sastrería, calzado y complementos curados en Cuba. Recorre
              cada textura en detalle y confirma tu pedido por WhatsApp.
            </p>

            {/* Controles de variantes 3D */}
            <div className="hero-copy-beat mt-6">
              <div className="flex items-center justify-between gap-2 text-[10.5px] font-medium uppercase tracking-[0.2em] text-[#E3D5BF]/70">
                <span>
                  {activeLook.code} · {activeLook.name}
                </span>
                <span className="hidden sm:inline">{activeLook.fabricLabel}</span>
              </div>

              <div
                role="tablist"
                aria-label="Cambiar prenda destacada"
                className="mt-2.5 flex flex-wrap items-center gap-2"
              >
                {SHOWCASE_LOOKS.map((look, idx) => {
                  const selected = idx === selectedLookIdx;
                  return (
                    <button
                      key={look.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => onSelectLook(idx)}
                      className={cn(
                        "inline-flex h-10 items-center gap-2 rounded-full border px-3.5 text-xs font-medium transition duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-camel",
                        selected
                          ? "border-[#F7F1E8] bg-[#F7F1E8] text-[#221C15] shadow-card"
                          : "border-[#E3D5BF]/25 bg-white/5 text-[#E3D5BF] hover:border-[#B08968] hover:text-white"
                      )}
                    >
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/30"
                        style={{ backgroundColor: look.swatchHex }}
                      />
                      <span>{look.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="hero-copy-beat mt-7 flex flex-wrap items-center gap-3">
              <Button
                asChild
                className="h-12 rounded-full bg-[#F7F1E8] px-7 text-sm font-semibold text-[#221C15] shadow-soft transition hover:scale-[1.02] hover:bg-[#EFE6D6] active:scale-[0.98]"
              >
                <a href={href("/catalogo")}>
                  Explorar catálogo
                  <ArrowRight className="ml-1.5 h-4 w-4" />
                </a>
              </Button>

              <Button
                type="button"
                variant="outline"
                onClick={onExploreDetails}
                className="h-12 rounded-full border-[#E3D5BF]/45 bg-transparent px-6 text-sm font-medium text-[#FBF6EE] transition hover:border-[#F7F1E8] hover:bg-white/10 hover:text-white"
              >
                Ver detalles de corte
              </Button>

              {primaryCategory && (
                <a
                  href={href(`/categoria/${primaryCategory.slug}`)}
                  className="inline-flex h-10 items-center px-2 text-[13px] font-medium text-[#E3D5BF] underline-offset-4 transition hover:text-white hover:underline"
                >
                  Colección {primaryCategory.name}
                </a>
              )}
            </div>

            {/* Tarjeta flotante destacada del catálogo vivo */}
            {promo && (
              <div className="mt-6">
                <button
                  type="button"
                  onClick={() =>
                    navigate(
                      `/producto/${encodeURIComponent(promo.slug || promo.id)}`
                    )
                  }
                  className="hero-promo-card animate-nova-enter group inline-flex max-w-full items-center gap-3 rounded-2xl border border-[#FFFDF9]/25 bg-[#FFFDF9]/94 p-2.5 pr-4 text-left text-[#221C15] shadow-soft backdrop-blur-md transition duration-200 hover:-translate-y-0.5 hover:bg-[#FFFDF9]"
                >
                  <LazyImage
                    src={promo.images[0]}
                    alt={promo.name}
                    sizes="64px"
                    priority
                    fallbackIconSize="sm"
                    wrapperClassName="h-13 w-13 shrink-0 rounded-xl"
                    className="group-hover:scale-105"
                  />
                  <span className="min-w-0">
                    <span className="block text-[9.5px] font-semibold uppercase tracking-[0.18em] text-camel-deep">
                      Destacado ahora
                    </span>
                    <span className="block truncate text-[13px] font-semibold">
                      {promo.name}
                    </span>
                    <span className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5">
                      <span className="text-[13px] font-bold text-camel-deep tabular-nums">
                        {formatPriceLabel(promo.price)}
                      </span>
                      {promo.onSale &&
                        promo.discountPercent &&
                        promo.discountPercent > 0 &&
                        promo.price > 0 &&
                        promo.originalPrice > promo.price && (
                          <>
                            <span className="text-[11px] text-muted-foreground line-through tabular-nums">
                              {formatPrice(promo.originalPrice)}
                            </span>
                            <span className="rounded-full bg-[#B3402E]/12 px-1.5 py-0.5 text-[10px] font-bold text-[#B3402E] tabular-nums">
                              -{promo.discountPercent}%
                            </span>
                          </>
                        )}
                    </span>
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* Plano 1 & 1.5: Prenda recortada en 3D + sombra de contacto + contorno frontal */}
          <div
            onPointerDown={handlePointerDown}
            onPointerUp={handlePointerUp}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight") stepLook(1);
              if (e.key === "ArrowLeft") stepLook(-1);
            }}
            tabIndex={0}
            aria-roledescription="carrusel de prendas destacadas"
            aria-label={`${activeLook.name}. Usa flechas o desliza para cambiar de prenda`}
            className="relative order-1 flex flex-col items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-camel/60 focus-visible:rounded-3xl lg:order-2"
            style={{ perspective: "1200px" }}
          >
            {/* Contorno editorial delante de los bordes (efecto sandwich 3D) */}
            <div
              ref={wordFrontRef}
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-1/2 z-[15] -translate-y-1/2 overflow-hidden select-none text-center lg:hidden"
            >
              <span
                className="block whitespace-nowrap font-editorial text-[20vw] font-bold italic leading-[0.82] tracking-[-0.04em] uppercase"
                style={{
                  color: "transparent",
                  WebkitTextStroke: `1px ${activeLook.wordStrokeCss}`,
                }}
              >
                {activeLook.wordmark}
              </span>
            </div>

            <div
              ref={garmentScrollRef}
              data-parallax="hero-garment"
              className="relative z-10 flex w-full flex-col items-center will-change-transform"
            >
              <div
                ref={heroFlightSlotRef}
                data-flight-source="hero"
                className="relative aspect-[9/11] h-[39svh] max-h-[600px] min-h-[290px] w-auto sm:h-[46svh] lg:h-[68svh]"
              >
                <div
                  ref={tiltLayerRef}
                  className="relative h-full w-full will-change-transform"
                  style={{ transformStyle: "preserve-3d" }}
                >
                  <div
                    ref={garmentStageRef}
                    data-hero-drape=""
                    className="relative h-full w-full will-change-transform"
                  >
                    <Image
                      src={activeLook.cutoutSrc}
                      alt={activeLook.name}
                      fill
                      sizes="(max-width: 640px) 75vw, (max-width: 1024px) 52vw, 490px"
                      preload
                      className="object-contain drop-shadow-[0_28px_40px_rgba(0,0,0,0.48)]"
                    />
                  </div>
                </div>
              </div>

              {/* Sombra elíptica anclada bajo la prenda */}
              <div
                ref={shadowRef}
                data-flight-shadow="hero"
                aria-hidden="true"
                className="-mt-2 h-6 w-48 rounded-full blur-md sm:w-60"
                style={{
                  background:
                    "radial-gradient(ellipse at center, rgba(0, 0, 0, 0.56) 0%, transparent 72%)",
                }}
              />
            </div>

            {/* Controles discretos anterior / siguiente */}
            <div className="mt-3 flex items-center gap-3">
              <button
                type="button"
                onClick={() => stepLook(-1)}
                aria-label="Prenda anterior"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E3D5BF]/25 bg-black/25 text-[#E3D5BF] backdrop-blur-md transition hover:border-white hover:text-white"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="font-mono text-[11px] tracking-[0.2em] text-[#E3D5BF]/80 tabular-nums">
                {activeLook.code} / 0{SHOWCASE_LOOKS.length}
              </span>
              <button
                type="button"
                onClick={() => stepLook(1)}
                aria-label="Siguiente prenda"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E3D5BF]/25 bg-black/25 text-[#E3D5BF] backdrop-blur-md transition hover:border-white hover:text-white"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
