"use client";

import dynamic from "next/dynamic";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Compass, Loader2 } from "lucide-react";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { HomeView } from "@/components/views/HomeView";
import type { SellerProfileInitialData } from "@/components/views/SellerProfileView";
import { EmptyState } from "@/components/shop/EmptyState";
import { captureReferralFromUrl } from "@/lib/referral";
import { useRoute } from "@/lib/router";
import type { Product } from "@/lib/types";

const MobileMenu = dynamic(
  () => import("@/components/layout/MobileMenu").then((m) => m.MobileMenu),
  { ssr: false }
);

function ViewLoadingFallback() {
  return (
    <div className="mx-auto flex min-h-[45vh] max-w-6xl items-center justify-center px-4 py-16">
      <p className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin text-camel-deep" />
        Cargando…
      </p>
    </div>
  );
}

const CategoryView = dynamic(
  () => import("@/components/views/CategoryView").then((m) => m.CategoryView),
  { loading: ViewLoadingFallback }
);
const ProductDetailView = dynamic(
  () =>
    import("@/components/views/ProductDetailView").then(
      (m) => m.ProductDetailView
    ),
  { loading: ViewLoadingFallback }
);
const SellerProfileView = dynamic(
  () =>
    import("@/components/views/SellerProfileView").then(
      (m) => m.SellerProfileView
    ),
  { loading: ViewLoadingFallback }
);
const SearchView = dynamic(
  () => import("@/components/views/SearchView").then((m) => m.SearchView),
  { loading: ViewLoadingFallback }
);
const FavoritesView = dynamic(
  () => import("@/components/views/FavoritesView").then((m) => m.FavoritesView),
  { loading: ViewLoadingFallback }
);
const CartView = dynamic(
  () => import("@/components/views/CartView").then((m) => m.CartView),
  { loading: ViewLoadingFallback }
);
const CheckoutView = dynamic(
  () => import("@/components/views/CheckoutView").then((m) => m.CheckoutView),
  { loading: ViewLoadingFallback }
);
const ContactView = dynamic(
  () => import("@/components/views/ContactView").then((m) => m.ContactView),
  { loading: ViewLoadingFallback }
);
const AdminView = dynamic(
  () => import("@/components/views/AdminView").then((m) => m.AdminView),
  { loading: ViewLoadingFallback, ssr: false }
);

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
    captureReferralFromUrl();
  }, [route.path, route.query]);

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <Header onOpenMenu={() => setMenuOpen(true)} />
      {menuOpen && (
        <MobileMenu open={menuOpen} onClose={() => setMenuOpen(false)} />
      )}
      <main className="flex-1">
        {mounted || initialProduct || initialSellerBundle ? (
          <CurrentView
            initialProduct={initialProduct}
            initialSellerBundle={initialSellerBundle}
          />
        ) : (
          <HomeView />
        )}
      </main>
      <Footer />
    </div>
  );
}
