"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Header } from "@/components/layout/Header";
import { MobileMenu } from "@/components/layout/MobileMenu";
import { Footer } from "@/components/layout/Footer";
import { HomeView } from "@/components/views/HomeView";
import { CategoryView } from "@/components/views/CategoryView";
import { ProductDetailView } from "@/components/views/ProductDetailView";
import {
  SellerProfileView,
  type SellerProfileInitialData,
} from "@/components/views/SellerProfileView";
import { SearchView } from "@/components/views/SearchView";
import { FavoritesView } from "@/components/views/FavoritesView";
import { CartView } from "@/components/views/CartView";
import { CheckoutView } from "@/components/views/CheckoutView";
import { ContactView } from "@/components/views/ContactView";
import { AdminView } from "@/components/views/AdminView";
import { EmptyState } from "@/components/shop/EmptyState";
import { captureReferralFromUrl } from "@/lib/referral";
import { useRoute } from "@/lib/router";
import type { Product } from "@/lib/types";
import { Compass } from "lucide-react";

export type InitialSellerBundle = SellerProfileInitialData;

interface StoreAppProps {
  initialProduct?: Product | null;
  initialSellerBundle?: InitialSellerBundle | null;
}

function NotFoundView() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <EmptyState
        icon={Compass}
        title="Página no encontrada"
        description="La dirección que buscas no existe. Vuelve al inicio para seguir explorando la tienda."
        ctaLabel="Volver al inicio"
        ctaHref="/"
      />
    </div>
  );
}

function CurrentView({
  initialProduct,
  initialSellerBundle,
}: StoreAppProps) {
  const route = useRoute();
  const [root, second] = route.segments;

  switch (root) {
    case undefined:
      return <HomeView />;
    case "catalogo":
    case "buscar":
      return (
        <SearchView
          initialQuery={route.query.get("q") ?? ""}
          initialCat={route.query.get("cat")}
        />
      );
    case "categoria": {
      const id = second;
      return id ? <CategoryView key={id} categoryId={id} /> : <NotFoundView />;
    }
    case "producto":
      return second ? (
        <ProductDetailView
          productId={decodeURIComponent(second)}
          initialProduct={initialProduct ?? null}
        />
      ) : (
        <NotFoundView />
      );
    case "vendedor":
      return second ? (
        <SellerProfileView
          key={decodeURIComponent(second)}
          handle={decodeURIComponent(second)}
          initialData={initialSellerBundle ?? null}
        />
      ) : (
        <NotFoundView />
      );
    case "favoritos":
      return <FavoritesView />;
    case "carrito":
      return <CartView />;
    case "pedido":
      return <CheckoutView />;
    case "contacto":
      return <ContactView />;
    case "admin":
      return <AdminView />;
    default:
      return <NotFoundView />;
  }
}

const emptySubscribe = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

export function StoreApp({
  initialProduct = null,
  initialSellerBundle = null,
}: StoreAppProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const route = useRoute();
  const mounted = useSyncExternalStore(
    emptySubscribe,
    getClientSnapshot,
    getServerSnapshot
  );

  // Recuerda el enlace de afiliado (?aff=handle) o legacy (?v=codigo) durante 7 días
  useEffect(() => {
    if (!mounted) return;
    captureReferralFromUrl();
  }, [mounted, route.raw]);

  if (!mounted) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <span className="flex h-12 w-12 animate-pulse items-center justify-center rounded-full bg-foreground text-lg font-bold text-background">
            N
          </span>
          <span className="text-[11px] font-medium tracking-[0.35em] text-muted-foreground">
            NOVA MODA
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Header onOpenMenu={() => setMenuOpen(true)} />
      <MobileMenu open={menuOpen} onClose={() => setMenuOpen(false)} />
      <main className="flex-1">
        <CurrentView
          initialProduct={initialProduct}
          initialSellerBundle={initialSellerBundle}
        />
      </main>
      <Footer />
    </div>
  );
}
