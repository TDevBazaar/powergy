"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import Lenis from "lenis";
import {
  ArrowRight,
  Search,
  ShoppingBag,
  Truck,
  Undo2,
} from "lucide-react";
import { GarmentFlightBridge } from "@/components/home/GarmentFlightBridge";
import { HeroShowcaseStage } from "@/components/home/HeroShowcaseStage";
import { LookbookMotionSection } from "@/components/home/LookbookMotionSection";
import { SHOWCASE_LOOKS } from "@/components/home/showcaseLooks";
import { StorytellingChaptersSection } from "@/components/home/StorytellingChaptersSection";
import { CategoryCard } from "@/components/shop/CategoryCard";
import { LazyImage } from "@/components/shop/LazyImage";
import { ProductCard } from "@/components/shop/ProductCard";
import { SectionTitle } from "@/components/shop/Bits";
import {
  CategoryGridSkeleton,
  ProductGridSkeleton,
} from "@/components/shop/Skeletons";
import { toast } from "sonner";
import {
  useCategories,
  useCategoriesStatus,
  useHomeCatalog,
} from "@/lib/catalog";
import { href, navigate } from "@/lib/router";

gsap.registerPlugin(ScrollTrigger, useGSAP);

export function HomeView() {
  const rootRef = useRef<HTMLDivElement>(null);
  const categories = useCategories();
  const categoriesStatus = useCategoriesStatus();
  const { featured, news, promo, status: homeStatus } = useHomeCatalog();
  const [selectedLookIdx, setSelectedLookIdx] = useState(0);

  const scrollToDetails = useCallback(() => {
    const target = document.getElementById("atelier-detalles");
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, []);

  // Desplazamiento suave Lenis sincronizado con ScrollTrigger solo en la portada
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    const lenis = new Lenis({
      duration: 1.05,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      syncTouch: false,
    });

    lenis.on("scroll", ScrollTrigger.update);
    const onTick = (time: number) => {
      lenis.raf(time * 1000);
    };
    gsap.ticker.add(onTick);
    gsap.ticker.lagSmoothing(0);

    if (document.fonts?.ready) {
      void document.fonts.ready.then(() => ScrollTrigger.refresh());
    }

    return () => {
      gsap.ticker.remove(onTick);
      lenis.destroy();
    };
  }, []);

  // Recalcula triggers de scroll cuando hidratan los datos del catálogo
  useEffect(() => {
    const timer = window.setTimeout(() => {
      ScrollTrigger.refresh();
    }, 80);
    return () => window.clearTimeout(timer);
  }, [categories.length, featured.length, news.length, homeStatus]);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.utils.toArray<HTMLElement>(".js-reveal-band").forEach((band) => {
          gsap.from(band, {
            y: 26,
            opacity: 0,
            duration: 0.68,
            ease: "power3.out",
            clearProps: "transform,opacity",
            scrollTrigger: {
              trigger: band,
              start: "top 86%",
              once: true,
            },
          });
        });

        gsap.utils.toArray<HTMLElement>(".js-editorial-parallax").forEach((layer) => {
          const card = layer.parentElement;
          if (!card) return;
          gsap.fromTo(
            layer,
            { yPercent: -9 },
            {
              yPercent: 9,
              ease: "none",
              scrollTrigger: {
                trigger: card,
                start: "top bottom",
                end: "bottom top",
                scrub: true,
              },
            }
          );
        });

        gsap.utils.toArray<HTMLElement>(".js-newsletter-glow").forEach((glow) => {
          const panel = glow.parentElement;
          if (!panel) return;
          gsap.fromTo(
            glow,
            { yPercent: -14 },
            {
              yPercent: 14,
              ease: "none",
              scrollTrigger: {
                trigger: panel,
                start: "top bottom",
                end: "bottom top",
                scrub: true,
              },
            }
          );
        });
      });
    },
    { scope: rootRef }
  );

  const mujerCat = categories.find((c) =>
    c.slug.toLowerCase().includes("mujer")
  );
  const hombreCat = categories.find((c) =>
    c.slug.toLowerCase().includes("hombre")
  );

  return (
    <div ref={rootRef} className="w-full overflow-x-clip pb-16">
      {/* ── 1. Escenario Hero de 3 planos con prenda 3D flotante ── */}
      <HeroShowcaseStage
        selectedLookIdx={selectedLookIdx}
        onSelectLook={setSelectedLookIdx}
        promo={promo}
        primaryCategory={categories[0]}
        onExploreDetails={scrollToDetails}
      />

      {/* ── 2. Capítulos interactivos con hotspots y zoom de corte ── */}
      <StorytellingChaptersSection
        selectedLookIdx={selectedLookIdx}
        onSelectLook={setSelectedLookIdx}
        categories={categories}
      />

      {/* Puente compartido Hero -> Capítulos en escritorio (>= 1024px) */}
      <GarmentFlightBridge
        rootRef={rootRef}
        activeLook={SHOWCASE_LOOKS[selectedLookIdx] ?? SHOWCASE_LOOKS[0]}
      />

      {/* ── 3. Categorías (carga rápida independiente) ────────── */}
      <section className="js-reveal-band mx-auto mt-16 max-w-6xl px-4 sm:px-6">
        <SectionTitle
          title="Categorías"
          action={
            <a
              href={href("/catalogo")}
              className="inline-flex items-center gap-1 text-[13px] font-medium text-camel-deep hover:underline"
            >
              Ver todo <ArrowRight className="h-3.5 w-3.5" />
            </a>
          }
        />
        {(categoriesStatus === "idle" || categoriesStatus === "loading") &&
        categories.length === 0 ? (
          <CategoryGridSkeleton count={3} />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {categories.map((c) => (
              <CategoryCard key={c.id} category={c} />
            ))}
          </div>
        )}
      </section>

      {/* ── 4. Lookbook editorial en desplazamiento horizontal ── */}
      <LookbookMotionSection categories={categories} />

      {/* ── 5. Lo más popular hoy ─────────────────────────────── */}
      <section className="js-reveal-band mx-auto mt-16 max-w-6xl px-4 sm:px-6">
        <SectionTitle title="Lo más popular hoy" />
        <button
          type="button"
          onClick={() => {
            navigate("/catalogo");
            window.setTimeout(() => {
              document.getElementById("catalog-search")?.focus();
            }, 60);
          }}
          className="mb-7 flex h-12 w-full items-center gap-3 rounded-full border border-input bg-card px-5 text-left text-sm text-muted-foreground shadow-card transition hover:border-camel"
          aria-label="Ir al catálogo y buscar productos"
        >
          <Search className="h-4 w-4" />
          Buscar sudadera, gabardina, bolso…
        </button>

        {(homeStatus === "idle" || homeStatus === "loading") &&
        featured.length === 0 ? (
          <ProductGridSkeleton count={8} />
        ) : (
          <div className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 lg:grid-cols-4">
            {featured.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        )}
      </section>

      {/* ── 6. Novedades en scroll horizontal ─────────────────── */}
      <section className="js-reveal-band mx-auto mt-16 max-w-6xl px-4 sm:px-6">
        <SectionTitle
          title="Recién llegados"
          action={
            <a
              href={href("/catalogo")}
              className="inline-flex items-center gap-1 text-[13px] font-medium text-camel-deep hover:underline"
            >
              Ver novedades <ArrowRight className="h-3.5 w-3.5" />
            </a>
          }
        />
        {(homeStatus === "idle" || homeStatus === "loading") &&
        news.length === 0 ? (
          <ProductGridSkeleton count={4} columns="grid-cols-2 sm:grid-cols-4" />
        ) : (
          <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
            {news.map((p) => (
              <div
                key={p.id}
                className="w-[46%] shrink-0 snap-start sm:w-[30%] lg:w-[23%]"
              >
                <ProductCard product={p} />
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ── 7. Beneficios de compra en tienda ─────────────────── */}
      <section className="js-reveal-band mx-auto mt-16 grid max-w-6xl gap-4 px-4 sm:grid-cols-3 sm:px-6">
        {[
          {
            icon: Truck,
            title: "Envío estándar para hoy mismo",
            text: "Te confirmamos el costo exacto y entrega directamente por WhatsApp.",
          },
          {
            icon: Undo2,
            title: "Atención personalizada",
            text: "Escríbenos por WhatsApp y resolvemos todas tus dudas y pedidos.",
          },
          {
            icon: ShoppingBag,
            title: "Cierre por WhatsApp",
            text: "Registramos tu pedido y confirmamos pago y entrega en la conversación.",
          },
        ].map(({ icon: Icon, title, text }) => (
          <div
            key={title}
            className="flex items-start gap-4 rounded-[1.4rem] bg-card p-5 shadow-card transition duration-200 hover:-translate-y-0.5"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-secondary">
              <Icon className="h-5 w-5 text-camel-deep" />
            </span>
            <div>
              <p className="text-sm font-semibold">{title}</p>
              <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
                {text}
              </p>
            </div>
          </div>
        ))}
      </section>

      {/* ── 8. Esenciales Mujer & Hombre ──────────────────────── */}
      <section className="js-reveal-band mx-auto mt-16 grid max-w-6xl gap-4 px-4 md:grid-cols-2 sm:px-6">
        {[
          {
            title: "Esenciales Mujer",
            to: mujerCat ? `/categoria/${mujerCat.slug}` : "/catalogo",
            image: "/images/products/730290d8138f.jpg",
          },
          {
            title: "Esenciales Hombre",
            to: hombreCat ? `/categoria/${hombreCat.slug}` : "/catalogo",
            image: "/images/products/b590d2b4f137.jpg",
          },
        ].map((block) => (
          <a
            key={block.title}
            href={href(block.to)}
            className="group relative flex h-60 items-end overflow-hidden rounded-[1.8rem] shadow-card sm:h-72"
          >
            <div className="js-editorial-parallax pointer-events-none absolute -inset-y-[14%] inset-x-0 will-change-transform">
              <LazyImage
                src={block.image}
                alt={block.title}
                sizes="(max-width: 640px) 94vw, 560px"
                priority
                wrapperClassName="h-full w-full"
                className="transition duration-500 group-hover:scale-105"
              />
            </div>
            <div className="absolute inset-0 bg-gradient-to-t from-black/68 via-black/12 to-transparent" />
            <div className="relative flex w-full items-center justify-between p-6">
              <p className="font-editorial text-2xl font-semibold text-white">
                {block.title}
              </p>
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-background text-foreground transition group-hover:translate-x-1">
                <ArrowRight className="h-4 w-4" />
              </span>
            </div>
          </a>
        ))}
      </section>

      {/* ── 9. Newsletter cierre oscuro ───────────────────────── */}
      <section className="js-reveal-band mx-auto mt-16 max-w-6xl px-4 sm:px-6">
        <div className="relative overflow-hidden rounded-[2rem] bg-foreground px-6 py-12 text-center text-background sm:px-10">
          <div
            aria-hidden="true"
            className="js-newsletter-glow pointer-events-none absolute -inset-x-8 -inset-y-12 will-change-transform"
            style={{
              background:
                "radial-gradient(circle at 50% 28%, rgba(176, 137, 104, 0.24) 0%, transparent 64%)",
            }}
          />
          <div className="relative z-10">
            <h2 className="font-editorial text-3xl font-semibold tracking-tight sm:text-4xl">
              Únete a la lista de NOVA
            </h2>
            <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-background/80">
              Recibe novedades y ofertas de la colección.
            </p>
            <form
              className="mx-auto mt-6 flex max-w-md flex-col gap-3 sm:flex-row"
              onSubmit={(e) => {
                e.preventDefault();
                (e.target as HTMLFormElement).reset();
                toast.success("¡Gracias por suscribirte!", {
                  description: "Te avisaremos cuando lleguen novedades.",
                });
              }}
            >
              <input
                type="email"
                required
                placeholder="tu@correo.com"
                aria-label="Correo electrónico"
                className="h-12 flex-1 rounded-full border border-background/25 bg-background/10 px-5 text-base text-background placeholder:text-background/75 focus:outline-none focus:ring-2 focus:ring-camel sm:text-sm"
              />
              <button
                type="submit"
                className="h-12 rounded-full bg-background px-7 text-sm font-semibold text-foreground transition hover:bg-cream-deep"
              >
                Suscribirme
              </button>
            </form>
          </div>
        </div>
      </section>
    </div>
  );
}
