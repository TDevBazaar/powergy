"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Check,
  CheckSquare,
  ChevronRight,
  Copy,
  Handshake,
  ListChecks,
  Loader2,
  MessageCircle,
  PackageOpen,
  Share2,
  Sparkles,
  Square,
  Star,
  Store,
} from "lucide-react";
import { toast } from "sonner";
import { CompleteProfileModal } from "@/components/shop/CompleteProfileModal";
import { ProductCard } from "@/components/shop/ProductCard";
import {
  ReputationBadge,
  SellerReviewsSection,
} from "@/components/shop/ReputationBadge";
import { ShareModal } from "@/components/shop/ShareModal";
import {
  SharePublicationModal,
  type ShareableCatalogItem,
} from "@/components/shop/SharePublicationModal";
import {
  fetchMyAffiliatedProductIds,
  isProfileComplete,
  registerCurrentSeller,
  subscribeAffiliates,
  type AdminSellerProfile,
} from "@/lib/admin-api";
import { useCategoryMap } from "@/lib/catalog";
import {
  fetchProductsByIds,
  fetchProductsPage,
  fetchPublicAffiliateShowcase,
  fetchPublicSellerProfile,
  formatCommissionText,
  type ApiPublicSellerProfile,
  type ApiSellerReputation,
  type ProductView,
} from "@/lib/powergy-api";
import { buildAffiliateProductUrl, normalizeHandle } from "@/lib/referral";
import { href, useRoute } from "@/lib/router";
import {
  buildPublicationShareMessage,
  buildSellerPublicationUrl,
  buildSharePreviewImagePath,
  cleanPublicationTitle,
  parseSelectedProductIds,
} from "@/lib/share";
import { getSupabaseClient } from "@/lib/supabase";
import { whatsappUrl } from "@/lib/whatsapp";

export interface SellerProfileInitialData {
  handle: string;
  seller: ApiPublicSellerProfile;
  products: ProductView[];
  affiliatedShowcase: ProductView[];
  selectedIds: string[];
  selectedPublicationProducts: ProductView[] | null;
  selectionTitle: string;
  selectionAffiliateHandle: string | null;
}

interface SellerProfileViewProps {
  handle: string;
  initialData?: SellerProfileInitialData | null;
}

export function SellerProfileView({
  handle,
  initialData = null,
}: SellerProfileViewProps) {
  const route = useRoute();
  const categoryMap = useCategoryMap();
  const cleanHandle = handle.trim().replace(/^@+/, "");

  const selectedIdsParam = useMemo(
    () =>
      parseSelectedProductIds(
        route.query.get("sel") ?? route.query.get("productos")
      ),
    [route.query]
  );
  const selectionTitle = useMemo(
    () => cleanPublicationTitle(route.query.get("titulo")),
    [route.query]
  );
  const selectionAffiliateHandle = useMemo(
    () => normalizeHandle(route.query.get("aff")),
    [route.query]
  );

  const initialMatches =
    Boolean(initialData) &&
    initialData!.handle.toLowerCase() === cleanHandle.toLowerCase() &&
    initialData!.selectedIds.join(",") === selectedIdsParam.join(",");

  const [fetched, setFetched] = useState<{
    key: string;
    seller: ApiPublicSellerProfile | null;
    products: ProductView[];
    affiliatedShowcase: ProductView[];
    selectedProducts: ProductView[] | null;
  } | null>(null);

  const fetchKey = `${cleanHandle}|${selectedIdsParam.join(",")}`;
  const needsFetch = !initialMatches;
  const loadingData = needsFetch && fetched?.key !== fetchKey;

  useEffect(() => {
    if (!needsFetch) return;
    let active = true;
    const controller = new AbortController();
    const key = fetchKey;

    fetchPublicSellerProfile(cleanHandle, controller.signal)
      .then(async (sellerProfile) => {
        if (!active) return;
        if (!sellerProfile) {
          setFetched({
            key,
            seller: null,
            products: [],
            affiliatedShowcase: [],
            selectedProducts: null,
          });
          return;
        }
        const [productsPage, affiliateRes, selProducts] = await Promise.all([
          fetchProductsPage(
            {
              ownerHandle: sellerProfile.handle,
              sort: "recientes",
              page: 1,
              pageSize: 60,
            },
            categoryMap,
            controller.signal
          ),
          fetchPublicAffiliateShowcase(
            sellerProfile.handle,
            categoryMap,
            controller.signal
          ),
          selectedIdsParam.length > 0
            ? fetchProductsByIds(selectedIdsParam, categoryMap, controller.signal)
            : Promise.resolve([]),
        ]);
        if (!active) return;
        setFetched({
          key,
          seller: sellerProfile,
          products: productsPage.items,
          affiliatedShowcase: affiliateRes?.products ?? [],
          selectedProducts: selectedIdsParam.length > 0 ? selProducts : null,
        });
      })
      .catch(() => {
        if (active) {
          setFetched({
            key,
            seller: null,
            products: [],
            affiliatedShowcase: [],
            selectedProducts: null,
          });
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [needsFetch, fetchKey, cleanHandle, selectedIdsParam, categoryMap]);

  const seller = initialMatches ? initialData!.seller : (fetched?.seller ?? null);
  const products = useMemo(
    () => (initialMatches ? initialData!.products : (fetched?.products ?? [])),
    [initialMatches, initialData, fetched]
  );
  const affiliatedShowcase = useMemo(
    () =>
      initialMatches
        ? initialData!.affiliatedShowcase
        : (fetched?.affiliatedShowcase ?? []),
    [initialMatches, initialData, fetched]
  );
  const selectedPublicationProducts = initialMatches
    ? initialData!.selectedPublicationProducts
    : (fetched?.selectedProducts ?? null);

  const isSelectionView = selectedIdsParam.length > 0;

  const [activeTabOverride, setActiveTabOverride] = useState<
    "publicados" | "afiliados" | "valoraciones" | null
  >(null);
  const [liveReputation, setLiveReputation] =
    useState<ApiSellerReputation | null>(null);
  const defaultTab: "publicados" | "afiliados" | "valoraciones" =
    route.query.get("tab") === "valoraciones"
      ? "valoraciones"
      : route.query.get("tab") === "afiliados" && affiliatedShowcase.length > 0
        ? "afiliados"
        : "publicados";
  const activeTab = activeTabOverride ?? defaultTab;

  const [authToken, setAuthToken] = useState("");
  const [viewerProfile, setViewerProfile] = useState<AdminSellerProfile | null>(
    null
  );
  const [myAffiliatedIds, setMyAffiliatedIds] = useState<string[]>([]);
  const [selectedAffIds, setSelectedAffIds] = useState<string[]>([]);
  const [subscribingMode, setSubscribingMode] = useState<string | null>(null);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [sharePubOpen, setSharePubOpen] = useState(false);
  const [sharePubInitialMode, setSharePubInitialMode] = useState<
    "all" | "selected"
  >("all");

  useEffect(() => {
    let active = true;
    let client;
    try {
      client = getSupabaseClient();
    } catch {
      return;
    }

    client.auth
      .getSession()
      .then(({ data }) => {
        if (!active || !data.session?.access_token) return;
        const tok = data.session.access_token;
        setAuthToken(tok);
        const meta = data.session.user.user_metadata ?? {};
        const displayName =
          (typeof meta.full_name === "string" && meta.full_name) ||
          (typeof meta.name === "string" && meta.name) ||
          null;
        const avatarUrl =
          (typeof meta.avatar_url === "string" && meta.avatar_url) ||
          (typeof meta.picture === "string" && meta.picture) ||
          null;

        Promise.all([
          registerCurrentSeller(tok, { displayName, avatarUrl }),
          fetchMyAffiliatedProductIds(tok),
        ])
          .then(([profile, ids]) => {
            if (!active) return;
            setViewerProfile(profile);
            setMyAffiliatedIds(ids);
          })
          .catch(() => {});
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  const prefetchedOwnForShare = useMemo<ShareableCatalogItem[]>(
    () =>
      products.map((p) => ({
        id: p.id,
        slug: p.slug,
        name: p.name,
        price: p.price,
        image: p.image,
        categoryName: p.categoryName,
        source: "own",
      })),
    [products]
  );

  const prefetchedAffForShare = useMemo<ShareableCatalogItem[]>(
    () =>
      affiliatedShowcase.map((p) => ({
        id: p.id,
        slug: p.slug,
        name: p.name,
        price: p.price,
        image: p.image,
        categoryName: p.categoryName,
        source: "affiliate",
      })),
    [affiliatedShowcase]
  );

  const eligibleProducts = useMemo(
    () => products.filter((p) => p.allowAffiliates),
    [products]
  );

  const unaffiliatedEligible = useMemo(
    () => eligibleProducts.filter((p) => !myAffiliatedIds.includes(p.id)),
    [eligibleProducts, myAffiliatedIds]
  );

  if (loadingData) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 animate-pulse">
        <div className="h-44 rounded-[2rem] bg-secondary shadow-card" />
        <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="aspect-[3/4] rounded-[1.6rem] bg-secondary" />
          ))}
        </div>
      </div>
    );
  }

  if (!seller) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="rounded-[2rem] border border-border bg-card p-10 shadow-card">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-secondary text-camel-deep">
            <Store className="h-7 w-7" />
          </span>
          <h1 className="mt-4 text-2xl font-bold text-foreground">
            Vendedor no encontrado
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            No encontramos ninguna tienda activa bajo{" "}
            <span className="font-mono font-semibold">@{cleanHandle}</span>.
          </p>
          <a
            href={href("/catalogo")}
            className="mt-6 inline-flex items-center gap-2 rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-foreground/90"
          >
            Explorar el catálogo
          </a>
        </div>
      </div>
    );
  }

  const isOwnProfile = Boolean(viewerProfile && viewerProfile.id === seller.id);
  const effectiveReputation = liveReputation ?? seller.reputation ?? null;

  const toggleSelectAff = (productId: string) => {
    setSelectedAffIds((prev) =>
      prev.includes(productId)
        ? prev.filter((id) => id !== productId)
        : [...prev, productId]
    );
  };

  const toggleSelectAllUnaffiliated = () => {
    const ids = unaffiliatedEligible.map((p) => p.id);
    if (ids.length === 0) return;
    const allSelected = ids.every((id) => selectedAffIds.includes(id));
    setSelectedAffIds(allSelected ? [] : ids);
  };

  const triggerGoogleLogin = async () => {
    try {
      const client = getSupabaseClient();
      const origin = window.location.origin;
      const nextPath = `/vendedor/${encodeURIComponent(seller.handle)}`;
      const { error } = await client.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(nextPath)}`,
        },
      });
      if (error) toast.error(error.message);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "No pudimos iniciar sesión con Google."
      );
    }
  };

  const handleAffiliateAll = async () => {
    if (subscribingMode) return;
    if (!authToken) {
      await triggerGoogleLogin();
      return;
    }
    if (!isProfileComplete(viewerProfile)) {
      setProfileModalOpen(true);
      return;
    }
    setSubscribingMode("all");
    try {
      const res = await subscribeAffiliates(authToken, {
        sellerHandle: seller.handle,
      });
      setMyAffiliatedIds((prev) => [
        ...new Set([...prev, ...res.subscribedProductIds]),
      ]);
      setSelectedAffIds([]);
      if (res.subscribedCount > 0) {
        toast.success(
          `¡Te afiliaste a ${res.subscribedCount} ${res.subscribedCount === 1 ? "producto" : "productos"} de ${seller.displayName}!`
        );
      } else {
        toast.info("Ya estabas afiliado a todos los productos disponibles.");
      }
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "No se pudo completar la afiliación."
      );
    } finally {
      setSubscribingMode(null);
    }
  };

  const handleAffiliateSelected = async (ids: string[]) => {
    if (subscribingMode) return;
    if (!authToken) {
      await triggerGoogleLogin();
      return;
    }
    if (!isProfileComplete(viewerProfile)) {
      setProfileModalOpen(true);
      return;
    }
    if (ids.length === 0) {
      toast.info("Selecciona al menos un producto elegible.");
      return;
    }
    const modeKey = ids.length === 1 ? ids[0] : "selected";
    setSubscribingMode(modeKey);
    try {
      const res = await subscribeAffiliates(authToken, { productIds: ids });
      setMyAffiliatedIds((prev) => [
        ...new Set([...prev, ...res.subscribedProductIds]),
      ]);
      setSelectedAffIds((prev) => prev.filter((id) => !ids.includes(id)));
      if (res.subscribedCount > 0) {
        toast.success(
          `¡Te afiliaste a ${res.subscribedCount} ${res.subscribedCount === 1 ? "producto" : "productos"}!`
        );
      } else {
        toast.info("Ya estabas afiliado a los productos seleccionados.");
      }
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "No se pudo completar la afiliación."
      );
    } finally {
      setSubscribingMode(null);
    }
  };

  const copyAffiliateLink = async (product: ProductView) => {
    if (!viewerProfile?.handle) {
      toast.info("Configura tu @usuario en tu cuenta para copiar enlaces.");
      return;
    }
    const url = buildAffiliateProductUrl(
      viewerProfile.handle,
      product.slug || product.id
    );
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Enlace de afiliado copiado", { description: url });
    } catch {
      toast.info("Tu enlace de afiliado:", { description: url });
    }
  };

  const currentShareProducts = isSelectionView
    ? (selectedPublicationProducts ?? [])
    : activeTab === "afiliados"
      ? affiliatedShowcase
      : products;

  const currentShareUrl = buildSellerPublicationUrl(seller.handle, {
    productIds: isSelectionView ? selectedIdsParam : undefined,
    title: isSelectionView ? selectionTitle : undefined,
    tab:
      !isSelectionView && activeTab === "afiliados"
        ? "afiliados"
        : "publicados",
    affiliateHandle: isSelectionView
      ? selectionAffiliateHandle
      : activeTab === "afiliados"
        ? seller.handle
        : null,
  });

  const currentShareMessage = buildPublicationShareMessage(
    {
      sellerName: seller.displayName,
      title: isSelectionView ? selectionTitle : null,
      products: currentShareProducts.map((p) => ({
        name: p.name,
        price: p.price,
      })),
      totalCount: currentShareProducts.length,
      isSelection: isSelectionView,
      isAffiliateShowcase: !isSelectionView && activeTab === "afiliados",
    },
    currentShareUrl
  );

  const currentSharePreviewPath = buildSharePreviewImagePath({
    handle: seller.handle,
    productIds: isSelectionView ? selectedIdsParam : undefined,
    title: isSelectionView ? selectionTitle : undefined,
    tab:
      !isSelectionView && activeTab === "afiliados"
        ? "afiliados"
        : "publicados",
  });

  return (
    <div className="mx-auto max-w-6xl px-4 pb-20 pt-6 sm:px-6">
      <nav
        aria-label="Ruta de navegación"
        className="mb-5 flex flex-wrap items-center gap-1.5 text-xs font-medium text-muted-foreground"
      >
        <a href={href("/catalogo")} className="hover:text-foreground">
          Catálogo
        </a>
        <ChevronRight className="h-3.5 w-3.5" />
        <span className="font-semibold text-foreground">
          {seller.displayName} (@{seller.handle})
        </span>
      </nav>

      {/* Cabecera del vendedor */}
      <section className="rounded-[2rem] border border-border bg-card p-6 shadow-card sm:p-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            {seller.avatarUrl ? (
              <img
                src={seller.avatarUrl}
                alt={seller.displayName}
                className="h-16 w-16 shrink-0 rounded-2xl object-cover ring-2 ring-secondary sm:h-20 sm:w-20"
              />
            ) : (
              <span className="inline-flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-secondary text-camel-deep sm:h-20 sm:w-20">
                <Store className="h-8 w-8" />
              </span>
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                  {seller.displayName}
                </h1>
                <span className="rounded-full bg-secondary px-2.5 py-0.5 font-mono text-xs font-semibold text-camel-deep">
                  @{seller.handle}
                </span>
              </div>
              {seller.bio && (
                <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-muted-foreground">
                  {seller.bio}
                </p>
              )}
              <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs font-semibold text-muted-foreground">
                {effectiveReputation && (
                  <button
                    type="button"
                    onClick={() => setActiveTabOverride("valoraciones")}
                    className="transition hover:opacity-85"
                    title="Ver valoraciones y fidelidad de esta cuenta"
                  >
                    <ReputationBadge
                      reputation={effectiveReputation}
                      showScore
                    />
                  </button>
                )}
                <span className="rounded-full border border-border bg-background px-3 py-1 tabular-nums">
                  {seller.activeProductCount}{" "}
                  {seller.activeProductCount === 1
                    ? "producto publicado"
                    : "productos publicados"}
                </span>
                {effectiveReputation &&
                  effectiveReputation.completedSalesCount > 0 && (
                    <span className="rounded-full border border-border bg-background px-3 py-1 tabular-nums">
                      {effectiveReputation.completedSalesCount}{" "}
                      {effectiveReputation.completedSalesCount === 1
                        ? "venta cerrada"
                        : "ventas cerradas"}
                    </span>
                  )}
                {seller.affiliateEligibleCount > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-emerald-800 tabular-nums">
                    <Handshake className="h-3.5 w-3.5" />
                    {seller.affiliateEligibleCount} con comisión para afiliados
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {seller.whatsAppPhone && (
              <a
                href={whatsappUrl(
                  `Hola ${seller.displayName}, vi tus productos en NOVA MODA.`,
                  seller.whatsAppPhone
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-10 items-center gap-1.5 rounded-full bg-emerald-700 px-4 text-xs font-semibold text-white shadow-card transition hover:bg-emerald-800"
              >
                <MessageCircle className="h-4 w-4" />
                Contactar por WhatsApp
              </a>
            )}
            {isOwnProfile && (
              <button
                type="button"
                onClick={() => {
                  setSharePubInitialMode("selected");
                  setSharePubOpen(true);
                }}
                className="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground shadow-card transition hover:bg-foreground/90"
              >
                <ListChecks className="h-3.5 w-3.5" />
                Elegir para publicación
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (isOwnProfile && !isSelectionView) {
                  setSharePubInitialMode("all");
                  setSharePubOpen(true);
                } else {
                  setShareModalOpen(true);
                }
              }}
              className="inline-flex h-10 items-center gap-1.5 rounded-full border border-input bg-background px-4 text-xs font-semibold text-foreground transition hover:border-camel hover:bg-secondary"
            >
              <Share2 className="h-3.5 w-3.5" />
              Compartir
            </button>
          </div>
        </div>

        {/* Banner cuando se visualiza una selección (?sel=...) */}
        {isSelectionView && (
          <div className="mt-6 flex flex-col gap-3 rounded-2xl border border-camel/40 bg-secondary/60 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-bold text-foreground">
                <Sparkles className="h-4 w-4 text-camel-deep" />
                {selectionTitle || `Selección destacada de ${seller.displayName}`}
              </p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
                Mostrando {selectedPublicationProducts?.length ?? 0}{" "}
                {(selectedPublicationProducts?.length ?? 0) === 1
                  ? "producto seleccionado"
                  : "productos seleccionados"}{" "}
                para esta publicación.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShareModalOpen(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-input bg-card px-3.5 text-xs font-semibold text-foreground hover:border-camel"
              >
                <Share2 className="h-3.5 w-3.5" />
                Compartir selección
              </button>
              <a
                href={href(`/vendedor/${encodeURIComponent(seller.handle)}`)}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground transition hover:bg-foreground/90"
              >
                <Store className="h-3.5 w-3.5" />
                Ver todos los productos ({products.length})
              </a>
            </div>
          </div>
        )}

        {/* Barra de afiliación masiva / selectiva */}
        {!isSelectionView &&
          !isOwnProfile &&
          eligibleProducts.length > 0 &&
          activeTab === "publicados" && (
            <div className="mt-6 flex flex-col gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-950">
                  <Handshake className="h-4 w-4 text-emerald-700" />
                  Afíliate a los productos de {seller.displayName} y gana
                  comisión
                </p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-emerald-900/80">
                  Puedes afiliarte de una sola vez a todos los disponibles o
                  marcar únicamente los productos que quieras promocionar.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {unaffiliatedEligible.length > 0 && (
                  <button
                    type="button"
                    onClick={toggleSelectAllUnaffiliated}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full border border-input bg-card px-3.5 text-xs font-semibold text-foreground hover:bg-secondary"
                  >
                    {unaffiliatedEligible.every((p) =>
                      selectedAffIds.includes(p.id)
                    ) ? (
                      <>
                        <CheckSquare className="h-3.5 w-3.5 text-camel-deep" />
                        Quitar selección
                      </>
                    ) : (
                      <>
                        <Square className="h-3.5 w-3.5" />
                        Seleccionar todos ({unaffiliatedEligible.length})
                      </>
                    )}
                  </button>
                )}

                {selectedAffIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleAffiliateSelected(selectedAffIds)}
                    disabled={Boolean(subscribingMode)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-bold text-primary-foreground transition hover:bg-foreground/90 disabled:opacity-50"
                  >
                    {subscribingMode === "selected" ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Handshake className="h-3.5 w-3.5" />
                    )}
                    Afiliarme a seleccionados ({selectedAffIds.length})
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void handleAffiliateAll()}
                  disabled={
                    Boolean(subscribingMode) ||
                    (Boolean(authToken) && unaffiliatedEligible.length === 0)
                  }
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-emerald-700 px-4 text-xs font-bold text-white shadow-card transition hover:bg-emerald-800 disabled:opacity-50"
                >
                  {subscribingMode === "all" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : unaffiliatedEligible.length === 0 && authToken ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Handshake className="h-3.5 w-3.5" />
                  )}
                  {unaffiliatedEligible.length === 0 && authToken
                    ? "Afiliado a todos ✓"
                    : authToken
                      ? `Afiliarme a todos (${unaffiliatedEligible.length})`
                      : `Afiliarme a todos (${eligibleProducts.length})`}
                </button>
              </div>
            </div>
          )}

        {/* Pestañas del perfil */}
        {!isSelectionView && (
          <div className="mt-6 flex flex-wrap gap-2 border-t border-border/70 pt-4">
            <button
              type="button"
              onClick={() => setActiveTabOverride("publicados")}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                activeTab === "publicados"
                  ? "bg-primary text-primary-foreground"
                  : "border border-input bg-background text-foreground hover:bg-secondary"
              }`}
            >
              <Store className="h-3.5 w-3.5" />
              Publicados ({products.length})
            </button>
            {affiliatedShowcase.length > 0 && (
              <button
                type="button"
                onClick={() => setActiveTabOverride("afiliados")}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                  activeTab === "afiliados"
                    ? "bg-emerald-700 text-white"
                    : "border border-input bg-background text-foreground hover:bg-emerald-50"
                }`}
              >
                <Handshake className="h-3.5 w-3.5" />
                Recomendados / Afiliados ({affiliatedShowcase.length})
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveTabOverride("valoraciones")}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                activeTab === "valoraciones"
                  ? "bg-camel-deep text-white"
                  : "border border-input bg-background text-foreground hover:bg-secondary"
              }`}
            >
              <Star className="h-3.5 w-3.5 fill-current" />
              Valoraciones y fidelidad
              {effectiveReputation && effectiveReputation.reviewCount > 0
                ? ` (${effectiveReputation.averageRating.toFixed(1)} · ${effectiveReputation.reviewCount})`
                : ""}
            </button>
          </div>
        )}
      </section>

      {/* Grid de productos */}
      {isSelectionView ? (
        selectedPublicationProducts &&
        selectedPublicationProducts.length > 0 ? (
          <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 lg:grid-cols-4">
            {selectedPublicationProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                hrefQuery={
                  selectionAffiliateHandle
                    ? `?aff=${encodeURIComponent(selectionAffiliateHandle)}`
                    : undefined
                }
              />
            ))}
          </div>
        ) : (
          <div className="mt-8 rounded-[2rem] border border-border bg-card px-6 py-14 text-center shadow-card">
            <PackageOpen className="mx-auto h-10 w-10 text-muted-foreground" />
            <p className="mt-3 text-lg font-bold text-foreground">
              Los productos de esta publicación ya no están disponibles
            </p>
            <a
              href={href(`/vendedor/${encodeURIComponent(seller.handle)}`)}
              className="mt-5 inline-flex items-center rounded-full bg-primary px-5 py-2 text-xs font-semibold text-primary-foreground hover:bg-foreground/90"
            >
              Ver todos los productos de {seller.displayName}
            </a>
          </div>
        )
      ) : activeTab === "publicados" ? (
        products.length === 0 ? (
          <div className="mt-8 rounded-[2rem] border border-border bg-card px-6 py-14 text-center shadow-card">
            <PackageOpen className="mx-auto h-10 w-10 text-muted-foreground" />
            <p className="mt-3 text-lg font-bold text-foreground">
              Este vendedor aún no tiene productos activos
            </p>
            <a
              href={href("/catalogo")}
              className="mt-5 inline-flex items-center rounded-full bg-primary px-5 py-2 text-xs font-semibold text-primary-foreground hover:bg-foreground/90"
            >
              Volver al catálogo general
            </a>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 lg:grid-cols-4">
            {products.map((product) => {
              const isAffiliated = myAffiliatedIds.includes(product.id);
              const isSelected = selectedAffIds.includes(product.id);
              const commText = product.allowAffiliates
                ? formatCommissionText(
                    product.affiliateCommissionType,
                    product.affiliateCommissionValue,
                    product.price > 0 ? product.price : undefined
                  )
                : null;

              return (
                <div key={product.id} className="flex min-w-0 flex-col gap-2">
                  <ProductCard product={product} />

                  {!isOwnProfile && product.allowAffiliates && commText && (
                    <div
                      className={`flex flex-col items-stretch gap-1.5 rounded-2xl border px-2.5 py-2 text-xs sm:flex-row sm:items-center sm:justify-between sm:gap-2 sm:px-3 ${
                        isAffiliated
                          ? "border-emerald-200 bg-emerald-50/70"
                          : isSelected
                            ? "border-camel bg-secondary/70"
                            : "border-border bg-card"
                      }`}
                    >
                      {!isAffiliated ? (
                        <label
                          title={`Comisión: ${commText}`}
                          className="flex min-w-0 cursor-pointer items-center gap-1.5 font-semibold text-foreground sm:gap-2"
                        >
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelectAff(product.id)}
                            className="h-4 w-4 shrink-0 accent-[#8F6A4B]"
                          />
                          <span className="truncate text-[11px] text-emerald-800">
                            Comisión: {commText}
                          </span>
                        </label>
                      ) : (
                        <span
                          title={`Afiliado (${commText})`}
                          className="truncate text-[11px] font-bold text-emerald-800"
                        >
                          ✓ Afiliado ({commText})
                        </span>
                      )}

                      {isAffiliated ? (
                        <button
                          type="button"
                          onClick={() => void copyAffiliateLink(product)}
                          className="inline-flex w-full shrink-0 items-center justify-center gap-1 rounded-full bg-emerald-700 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-800 sm:w-auto sm:py-1"
                        >
                          <Copy className="h-3 w-3" />
                          Enlace
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            void handleAffiliateSelected([product.id])
                          }
                          disabled={Boolean(subscribingMode)}
                          className="inline-flex w-full shrink-0 items-center justify-center gap-1 rounded-full bg-primary px-2.5 py-1.5 text-[11px] font-bold text-primary-foreground hover:bg-foreground/90 disabled:opacity-50 sm:w-auto sm:py-1"
                        >
                          {subscribingMode === product.id ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            "Afiliarme"
                          )}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )
      ) : activeTab === "valoraciones" ? (
        <SellerReviewsSection
          sellerHandle={seller.handle}
          sellerName={seller.displayName}
          initialReputation={effectiveReputation}
          authToken={authToken}
          isOwnProfile={isOwnProfile}
          isSuperAdminViewer={viewerProfile?.role === "admin"}
          onRequireLogin={triggerGoogleLogin}
          onReputationUpdated={setLiveReputation}
        />
      ) : (
        <div className="mt-6">
          <div className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs text-emerald-950">
            Vitrina de productos recomendados por{" "}
            <strong>{seller.displayName}</strong> (@{seller.handle}). Las
            compras realizadas desde aquí acreditan automáticamente su
            referencia de afiliado.
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 lg:grid-cols-4">
            {affiliatedShowcase.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                hrefQuery={`?aff=${encodeURIComponent(seller.handle)}`}
              />
            ))}
          </div>
        </div>
      )}

      <CompleteProfileModal
        key={viewerProfile?.id ?? "nova-seller-aff-onboarding"}
        open={
          profileModalOpen &&
          Boolean(authToken && viewerProfile && !isProfileComplete(viewerProfile))
        }
        token={authToken}
        profile={viewerProfile}
        contextLabel="afiliarte a productos en NOVA MODA"
        onCompleted={(updated) => {
          setViewerProfile(updated);
          setProfileModalOpen(false);
        }}
      />

      <ShareModal
        open={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
        title={
          isSelectionView
            ? selectionTitle || `Selección de ${seller.displayName}`
            : activeTab === "afiliados"
              ? `Recomendados de ${seller.displayName}`
              : `${seller.displayName} (@${seller.handle})`
        }
        subtitle={`${currentShareProducts.length} ${currentShareProducts.length === 1 ? "producto" : "productos"} en NOVA MODA`}
        url={currentShareUrl}
        message={currentShareMessage}
        quote={
          isSelectionView
            ? selectionTitle || `Selección de ${seller.displayName} en NOVA MODA`
            : `Productos de ${seller.displayName} en NOVA MODA`
        }
        image={currentShareProducts[0]?.image || seller.avatarUrl}
        previewImagePath={currentSharePreviewPath}
        isAffiliateLink={Boolean(
          selectionAffiliateHandle ||
            (!isSelectionView && activeTab === "afiliados")
        )}
      />

      {isOwnProfile && (
        <SharePublicationModal
          open={sharePubOpen}
          onClose={() => setSharePubOpen(false)}
          sellerHandle={seller.handle}
          sellerName={seller.displayName}
          prefetchedOwnProducts={prefetchedOwnForShare}
          prefetchedAffiliateProducts={prefetchedAffForShare}
          initialMode={sharePubInitialMode}
          initialSource={activeTab === "afiliados" ? "affiliate" : "own"}
        />
      )}
    </div>
  );
}
