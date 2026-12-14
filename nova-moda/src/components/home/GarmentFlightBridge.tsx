"use client";

import Image from "next/image";
import { useEffect, useRef, type RefObject } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SHOWCASE_LOOKS, type ShowcaseLook } from "@/components/home/showcaseLooks";
import { cn } from "@/lib/utils";

gsap.registerPlugin(ScrollTrigger);

interface GarmentFlightBridgeProps {
  rootRef: RefObject<HTMLDivElement | null>;
  activeLook: ShowcaseLook;
}

/**
 * Puente compartido de pantalla completa (solo escritorio >= 1024px):
 * toma la prenda exacta desde HeroShowcaseStage y la hace descender con caída textil
 * suave hasta aterrizar dentro de la vitrina de StorytellingChaptersSection.
 */
export function GarmentFlightBridge({
  rootRef,
  activeLook,
}: GarmentFlightBridgeProps) {
  const bridgeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mm = gsap.matchMedia();

    mm.add(
      "(min-width: 1024px) and (prefers-reduced-motion: no-preference)",
      () => {
        const root = rootRef.current;
        const bridgeEl = bridgeRef.current;
        if (!root || !bridgeEl) return;

        const heroSection = root.querySelector<HTMLElement>("[data-showcase-hero]");
        const storySection = root.querySelector<HTMLElement>("#atelier-detalles");
        const heroSlot = root.querySelector<HTMLElement>('[data-flight-source="hero"]');
        const storySlot = root.querySelector<HTMLElement>('[data-flight-target="story"]');
        const heroShadow = root.querySelector<HTMLElement>('[data-flight-shadow="hero"]');
        const storyShadow = root.querySelector<HTMLElement>('[data-flight-shadow="story"]');
        const hotspotsWrap = root.querySelector<HTMLElement>(
          '[data-flight-hotspots="story"]'
        );

        if (!heroSection || !storySection || !heroSlot || !storySlot) return;

        let wasAirborne = false;

        const resetInlineStates = () => {
          bridgeEl.style.opacity = "0";
          bridgeEl.style.visibility = "hidden";
          bridgeEl.style.transform = "";
          heroSlot.style.opacity = "";
          storySlot.style.opacity = "";
          if (heroShadow) {
            heroShadow.style.opacity = "";
            heroShadow.style.transform = "";
          }
          if (storyShadow) {
            storyShadow.style.opacity = "";
            storyShadow.style.transform = "";
          }
          if (hotspotsWrap) {
            hotspotsWrap.style.opacity = "";
            hotspotsWrap.style.transform = "";
          }
        };

        const applyFlight = (progress: number, direction: number) => {
          const p = Math.min(1, Math.max(0, progress));

          if (p <= 0.004) {
            heroSlot.style.opacity = "1";
            if (heroShadow) {
              heroShadow.style.opacity = "1";
              heroShadow.style.transform = "";
            }
            storySlot.style.opacity = "0";
            if (storyShadow) {
              storyShadow.style.opacity = "0";
              storyShadow.style.transform = "scaleX(0.7)";
            }
            if (hotspotsWrap) {
              hotspotsWrap.style.opacity = "0";
              hotspotsWrap.style.transform = "scale(0.86)";
            }
            bridgeEl.style.opacity = "0";
            bridgeEl.style.visibility = "hidden";

            if (wasAirborne && direction < 0) {
              gsap.fromTo(
                heroSlot,
                { scaleY: 0.974, scaleX: 1.02, y: -4, transformOrigin: "50% 8%" },
                {
                  scaleY: 1,
                  scaleX: 1,
                  y: 0,
                  duration: 0.42,
                  ease: "power2.out",
                  clearProps: "transform",
                }
              );
            }
            wasAirborne = false;
            return;
          }

          if (p >= 0.996) {
            heroSlot.style.opacity = "0";
            if (heroShadow) heroShadow.style.opacity = "0";
            storySlot.style.opacity = "1";
            if (storyShadow) {
              storyShadow.style.opacity = "1";
              storyShadow.style.transform = "";
            }
            if (hotspotsWrap) {
              hotspotsWrap.style.opacity = "1";
              hotspotsWrap.style.transform = "";
            }
            bridgeEl.style.opacity = "0";
            bridgeEl.style.visibility = "hidden";

            // Amortiguación textil suave cuando cae en la vitrina #FAF6EE
            if (wasAirborne && direction >= 0) {
              gsap.fromTo(
                storySlot,
                { scaleY: 0.968, scaleX: 1.024, y: 6, transformOrigin: "50% 8%" },
                {
                  scaleY: 1,
                  scaleX: 1,
                  y: 0,
                  duration: 0.5,
                  ease: "elastic.out(1, 0.72)",
                  clearProps: "transform",
                }
              );
            }
            wasAirborne = false;
            return;
          }

          wasAirborne = true;
          const r0 = heroSlot.getBoundingClientRect();
          const r1 = storySlot.getBoundingClientRect();
          if (r0.width <= 0 || r1.width <= 0) return;

          const e = p * p * (3 - 2 * p);
          const sinPi = Math.sin(p * Math.PI);

          const c0x = r0.left + r0.width / 2;
          const c0y = r0.top + r0.height / 2;
          const c1x = r1.left + r1.width / 2;
          const c1y = r1.top + r1.height / 2;

          const arcX = sinPi * -16;
          const swayDeg = Math.sin(p * Math.PI * 1.15) * -3.4;
          const targetScale = r1.width / r0.width;
          const baseScale = 1 + (targetScale - 1) * e;
          const stretchY = 1 + sinPi * 0.032;
          const squashX = 1 - sinPi * 0.02;

          const cx = c0x + (c1x - c0x) * e + arcX;
          const cy = c0y + (c1y - c0y) * e;
          const tx = cx - r0.width / 2;
          const ty = cy - r0.height / 2;

          bridgeEl.style.width = `${r0.width}px`;
          bridgeEl.style.height = `${r0.height}px`;
          bridgeEl.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale(${(baseScale * squashX).toFixed(4)}, ${(baseScale * stretchY).toFixed(4)}) rotate(${swayDeg.toFixed(2)}deg)`;
          bridgeEl.style.visibility = "visible";
          bridgeEl.style.opacity = "1";

          heroSlot.style.opacity = "0";
          storySlot.style.opacity = "0";

          if (heroShadow) {
            const alpha = Math.max(0, 1 - p / 0.16);
            heroShadow.style.opacity = alpha.toFixed(3);
            heroShadow.style.transform = `scaleX(${(0.65 + alpha * 0.35).toFixed(3)})`;
          }

          if (storyShadow) {
            const landAlpha = Math.max(0, (p - 0.78) / 0.22);
            storyShadow.style.opacity = landAlpha.toFixed(3);
            storyShadow.style.transform = `scaleX(${(0.7 + landAlpha * 0.3).toFixed(3)})`;
          }

          if (hotspotsWrap) {
            const hotspotAlpha = Math.max(0, (p - 0.86) / 0.14);
            hotspotsWrap.style.opacity = hotspotAlpha.toFixed(3);
            hotspotsWrap.style.transform = `scale(${(0.86 + hotspotAlpha * 0.14).toFixed(3)})`;
          }
        };

        const st = ScrollTrigger.create({
          trigger: heroSection,
          start: () => {
            const docHeroTop = Math.round(
              heroSection.getBoundingClientRect().top + window.scrollY
            );
            return `top ${docHeroTop}px`;
          },
          endTrigger: storySection,
          end: "top 90px",
          invalidateOnRefresh: true,
          onUpdate: (self) => applyFlight(self.progress, self.direction),
          onRefresh: (self) => applyFlight(self.progress, 0),
        });

        applyFlight(st.progress, 0);

        return () => {
          st.kill();
          resetInlineStates();
        };
      }
    );

    return () => mm.revert();
  }, [rootRef]);

  return (
    <div
      ref={bridgeRef}
      data-flight-bridge=""
      aria-hidden="true"
      style={{
        transformOrigin: "center center",
        opacity: 0,
        visibility: "hidden",
      }}
      className="pointer-events-none fixed top-0 left-0 z-30 hidden will-change-transform lg:block"
    >
      {SHOWCASE_LOOKS.map((look) => {
        const isCurrent = look.id === activeLook.id;
        return (
          <div
            key={look.id}
            className={cn(
              "absolute inset-0 transition-opacity duration-200",
              isCurrent ? "opacity-100" : "opacity-0"
            )}
          >
            <Image
              src={look.cutoutSrc}
              alt=""
              fill
              sizes="(max-width: 1024px) 52vw, 490px"
              preload
              className="object-contain drop-shadow-[0_34px_46px_rgba(24,18,12,0.42)]"
            />
          </div>
        );
      })}
    </div>
  );
}
