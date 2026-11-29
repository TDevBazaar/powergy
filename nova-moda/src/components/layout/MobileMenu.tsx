"use client";

import { useEffect, useMemo } from "react";
import {
  ClipboardList,
  Heart,
  Home,
  Mail,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Shirt,
  User,
  Watch,
  X,
} from "lucide-react";
import { NovaModaMark } from "@/components/layout/NovaModaLogo";
import { href } from "@/lib/router";
import { cartCount, useCategories } from "@/lib/catalog";
import { useNova } from "@/lib/store";
import { cn } from "@/lib/utils";

/** Icono del menú para cada categoría; el resto usa uno genérico. */
const CATEGORY_ICONS: Record<string, typeof Sparkles> = {
  mujer: User,
  hombre: Shirt,
  accesorios: Watch,
};

interface MobileMenuProps {
  open: boolean;
  onClose: () => void;
}

export function MobileMenu({ open, onClose }: MobileMenuProps) {
  const cart = useNova((s) => s.cart);
  const favs = useNova((s) => s.favorites);
  const categories = useCategories();
  const countFor = (to: string) =>
    to === "/carrito" ? cartCount(cart) : to === "/favoritos" ? favs.length : 0;

  const links = useMemo(
    () => [
      { label: "Inicio", to: "/", icon: Home },
      { label: "Catálogo", to: "/catalogo", icon: Sparkles },
      ...categories.map((c) => ({
        label: c.name,
        to: `/categoria/${c.slug}`,
        icon: CATEGORY_ICONS[c.slug] ?? Sparkles,
      })),
      { label: "Favoritos", to: "/favoritos", icon: Heart },
      { label: "Carrito", to: "/carrito", icon: ShoppingBag },
      { label: "Mi pedido", to: "/pedido", icon: ClipboardList },
      { label: "Contacto", to: "/contacto", icon: Mail },
    ],
    [categories]
  );

  useEffect(() => {
    if (!open) return;
    const onHashChange = () => onClose();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("hashchange", onHashChange);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("hashchange", onHashChange);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 lg:hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Menú de navegación"
    >
      <button
        type="button"
        aria-label="Cerrar menú"
        className="absolute inset-0 bg-ink/45 backdrop-blur-sm animate-in fade-in duration-200"
        onClick={onClose}
      />
      <aside className="absolute inset-y-0 left-0 flex w-[85%] max-w-sm flex-col bg-background shadow-soft animate-in slide-in-from-left duration-200">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div className="flex flex-col leading-none">
            <span className="flex items-center gap-2">
              <NovaModaMark className="h-8 w-8 shadow-card" />
              <span className="text-sm font-bold tracking-[0.18em]">
                NOVA MODA
              </span>
            </span>
            <span className="mt-1 text-[8px] font-medium tracking-[0.4em] text-muted-foreground">
              ROPA Y ACCESORIOS
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="flex h-10 w-10 items-center justify-center rounded-full transition hover:bg-secondary"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav
          aria-label="Menú móvil"
          className="flex-1 overflow-y-auto px-3 py-4"
        >
          <ul className="space-y-1">
            {links.map(({ label, to, icon: Icon }) => {
              const count = countFor(to);
              return (
                <li key={to}>
                  <a
                    href={href(to)}
                    onClick={onClose}
                    className={cn(
                      "flex items-center justify-between rounded-2xl px-3.5 py-3 text-sm font-medium transition hover:bg-secondary"
                    )}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="h-4 w-4 text-camel-deep" />
                      {label}
                    </span>
                    {count > 0 && (
                      <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-camel-deep px-1.5 text-[11px] font-semibold text-white">
                        {count}
                      </span>
                    )}
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="space-y-2.5 border-t border-border px-5 py-4">
          <a
            href={href("/admin")}
            onClick={onClose}
            className="flex items-center justify-center gap-2 rounded-full border border-input bg-card px-4 py-2.5 text-xs font-semibold text-foreground transition hover:border-camel hover:bg-secondary"
          >
            <ShieldCheck className="h-4 w-4 text-camel-deep" />
            Mi cuenta / Publicar productos
          </a>
          <p className="text-center text-xs text-muted-foreground">
            Pedidos confirmados directamente por WhatsApp.
          </p>
        </div>
      </aside>
    </div>
  );
}
