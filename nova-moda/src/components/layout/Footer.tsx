"use client";

import {
  Clock,
  MessageCircle,
  ShieldCheck,
} from "lucide-react";
import { useMemo } from "react";
import { NovaModaMark } from "@/components/layout/NovaModaLogo";
import { href } from "@/lib/router";
import { useCategories } from "@/lib/catalog";
import { WHATSAPP_PHONE, whatsappUrl } from "@/lib/whatsapp";

const HELP_LINKS = [
  { label: "Favoritos", to: "/favoritos" },
  { label: "Carrito", to: "/carrito" },
  { label: "Finalizar pedido", to: "/pedido" },
  { label: "Contacto", to: "/contacto" },
  { label: "Panel de administración", to: "/admin" },
];

export function Footer() {
  const categories = useCategories();

  const shopLinks = useMemo(
    () => [
      { label: "Catálogo completo", to: "/catalogo" },
      ...categories.map((c) => ({ label: c.name, to: `/categoria/${c.slug}` })),
    ],
    [categories]
  );

  return (
    <footer className="mt-auto border-t border-border bg-cream-deep/70">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
        {/* Marca */}
        <div>
          <div className="flex items-center gap-2.5">
            <NovaModaMark className="h-9 w-9 shadow-card" />
            <div className="flex flex-col leading-none">
              <span className="text-sm font-bold tracking-[0.18em]">
                NOVA MODA
              </span>
              <span className="mt-1 text-[8px] font-medium tracking-[0.4em] text-muted-foreground">
                ROPA Y ACCESORIOS
              </span>
            </div>
          </div>
          <p className="mt-4 max-w-xs text-[13px] leading-relaxed text-muted-foreground">
            Tienda online de ropa, calzado y accesorios en La Habana, Cuba.
            Explora el catálogo y confirma tu pedido directo por WhatsApp.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <a
              href={whatsappUrl(
                "Hola NOVA MODA, quiero consultar sobre las prendas disponibles."
              )}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Escribir a NOVA MODA por WhatsApp"
              className="inline-flex h-9 items-center gap-2 rounded-full bg-card px-3.5 text-xs font-semibold text-foreground shadow-card transition hover:text-camel-deep"
            >
              <MessageCircle className="h-4 w-4 text-camel-deep" />
              WhatsApp directo
            </a>
          </div>
        </div>

        {/* Tienda */}
        <nav aria-label="Tienda">
          <p className="mb-4 text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            Tienda
          </p>
          <ul className="space-y-2.5">
            {shopLinks.map((l) => (
              <li key={l.to}>
                <a
                  href={href(l.to)}
                  className="text-[13px] transition hover:text-camel-deep"
                >
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        {/* Ayuda */}
        <nav aria-label="Ayuda">
          <p className="mb-4 text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            Ayuda
          </p>
          <ul className="space-y-2.5">
            {HELP_LINKS.map((l) => (
              <li key={l.to}>
                <a
                  href={href(l.to)}
                  className="text-[13px] transition hover:text-camel-deep"
                >
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        {/* Contacto */}
        <div>
          <p className="mb-4 text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            Contacto
          </p>
          <ul className="space-y-3 text-[13px] text-muted-foreground">
            <li className="flex items-start gap-2.5">
              <MessageCircle className="mt-0.5 h-4 w-4 shrink-0 text-camel-deep" />
              WhatsApp: +{WHATSAPP_PHONE}
            </li>
            <li className="flex items-start gap-2.5">
              <Clock className="mt-0.5 h-4 w-4 shrink-0 text-camel-deep" />
              Atención de lunes a sábado
            </li>
            <li className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-camel-deep" />
              Compra online · pedidos confirmados por WhatsApp
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-border/70">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 py-5 text-[11.5px] text-muted-foreground sm:flex-row sm:px-6">
          <p>© 2026 NOVA MODA · Todos los derechos reservados</p>
          <p>
            Web creada por{" "}
            <a
              href="https://deve-blush.vercel.app"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-foreground underline-offset-4 transition hover:text-camel-deep hover:underline"
            >
              Deve
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}
