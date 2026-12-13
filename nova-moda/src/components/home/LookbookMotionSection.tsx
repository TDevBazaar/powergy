"use client";

import { useMemo, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { ArrowRight } from "lucide-react";
import { LazyImage } from "@/components/shop/LazyImage";
import { href } from "@/lib/router";
import type { Category } from "@/lib/types";

gsap.registerPlugin(ScrollTrigger, useGSAP);

interface LookbookSlide {
  tag: string;
  title: string;
  note: string;
  image: string;
  categoryHint: string;
}

const LOOKBOOK_SLIDES: LookbookSlide[] = [
  {
    tag: "01 / ABRIGOS & CAPAS",
    title: "Trench en camel fluido",
    note: "Cortes amplios con lazada marcando la cintura.",
    image: "/images/products/730290d8138f.jpg",
    categoryHint: "mujer",
  },
  {
    tag: "02 / NOCHE & CONTRASTE",
    title: "Piel obsidiana y satén",
    note: "Superposiciones sobrias en tinta oscura y marfil.",
    image: "/images/products/30cae5992ef4.jpg",
    categoryHint: "mujer",
  },
  {
    tag: "03 / SASTRERÍA LINEN",
    title: "Conjuntos en lino cálido",
    note: "Frescura transpirable con caída elegante para La Habana.",
    image: "/images/products/b590d2b4f137.jpg",
    categoryHint: "hombre",
  },
  {
    tag: "04 / BOLSOS & DETALLES",
    title: "Complementos arquitectónicos",
    note: "Herrajes minimalistas y cuero estructurado del día a la noche.",
    image: "/images/products/de97aed155e6.jpg",
    categoryHint: "accesorio",
  },
];

export function LookbookMotionSection({
  categories,
}: {
  categories: Category[];
}) {
  const sectionRef = useRef<HTMLElement>(null);
  const pinWrapRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);

  const resolvedSlides = useMemo(
    () =>
      LOOKBOOK_SLIDES.map((slide) => {
        const matched = categories.find((c) =>
          c.slug.toLowerCase().includes(slide.categoryHint)
        );
        return {
          ...slide,
          to: matched ? `/categoria/${matched.slug}` : "/catalogo",
        };
      }),
    [categories]
  );

  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add(
        "(min-width: 1024px) and (prefers-reduced-motion: no-preference)",
        () => {
          const pinWrap = pinWrapRef.current;
          const track = trackRef.current;
          if (!pinWrap || !track) return;

          const getDistance = () =>
            Math.max(0, track.scrollWidth - pinWrap.clientWidth);

          const horizontalTween = gsap.to(track, {
            x: () => -getDistance(),
            ease: "none",
            scrollTrigger: {
              trigger: pinWrap,
              start: "top 96px",
              end: () => `+=${Math.max(360, getDistance())}`,
              pin: pinWrap,
              scrub: 0.75,
              invalidateOnRefresh: true,
              anticipatePin: 1,
            },
          });

          gsap.utils.toArray<HTMLElement>(".js-lookbook-parallax").forEach((imgLayer) => {
            const card = imgLayer.closest("a");
            if (!card) return;
            gsap.fromTo(
              imgLayer,
              { xPercent: -7 },
              {
                xPercent: 7,
                ease: "none",
                scrollTrigger: {
                  trigger: card,
                  containerAnimation: horizontalTween,
                  start: "left right",
                  end: "right left",
                  scrub: true,
                },
              }
            );
          });
        }
      );
    },
    { scope: sectionRef }
  );

  return (
    <section
      ref={sectionRef}
      aria-label="Historias de estilo y lookbook editorial"
      className="mx-auto mt-16 max-w-6xl px-4 sm:px-6"
    >
      <div ref={pinWrapRef} className="overflow-hidden">
        <div className="mb-5 flex items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-camel-deep">
              LOOKBOOK EDITORIAL
            </p>
            <h2 className="mt-1 font-editorial text-2xl font-semibold tracking-tight sm:text-3xl">
              Historias de estilo NOVA MODA
            </h2>
          </div>
          <a
            href={href("/catalogo")}
            className="inline-flex items-center gap-1 text-[13px] font-medium text-camel-deep hover:underline"
          >
            Todo el catálogo <ArrowRight className="h-3.5 w-3.5" />
          </a>
        </div>

        <div
          ref={trackRef}
          className="no-scrollbar flex snap-x snap-mandatory gap-4 overflow-x-auto pb-3 lg:w-max lg:overflow-visible lg:pb-0 lg:will-change-transform"
        >
          {resolvedSlides.map((slide) => (
            <a
              key={slide.tag}
              href={href(slide.to)}
              className="group relative flex w-[78vw] shrink-0 snap-center flex-col overflow-hidden rounded-[1.7rem] bg-card shadow-card transition duration-200 hover:-translate-y-0.5 sm:w-[340px] lg:w-[360px]"
            >
              <div className="relative aspect-[4/5] w-full overflow-hidden bg-secondary">
                <div className="js-lookbook-parallax absolute inset-y-0 left-0 right-0 will-change-transform lg:-left-[10%] lg:-right-[10%]">
                  <LazyImage
                    src={slide.image}
                    alt={slide.title}
                    sizes="(max-width: 640px) 78vw, 440px"
                    priority
                    wrapperClassName="h-full w-full"
                    className="transition duration-500 group-hover:scale-105"
                  />
                </div>
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#1A130D]/80 via-[#1A130D]/15 to-transparent"
                />
                <span className="absolute top-3.5 left-3.5 rounded-full bg-[#17120D]/70 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#E3D5BF] backdrop-blur-md">
                  {slide.tag}
                </span>
                <div className="absolute inset-x-0 bottom-0 p-5 text-[#FBF6EE]">
                  <p className="font-editorial text-2xl font-semibold leading-tight">
                    {slide.title}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#E3D5BF]/90">
                    {slide.note}
                  </p>
                </div>
              </div>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}
