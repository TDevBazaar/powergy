"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  ArrowLeft,
  ChevronRight,
  Copy,
  Handshake,
  Heart,
  Loader2,
  MessageCircle,
  PackageOpen,
  Share2,
  ShieldCheck,
  ShoppingCart,
  Store,
  Truck,
} from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { CompleteProfileModal } from "@/components/shop/CompleteProfileModal";
import { ProductCard } from "@/components/shop/ProductCard";
import { LazyImage } from "@/components/shop/LazyImage";
import { QuantityStepper } from "@/components/shop/QuantityStepper";
import { SectionTitle } from "@/components/shop/Bits";
import { EmptyState } from "@/components/shop/EmptyState";
import { ReputationBadge } from "@/components/shop/ReputationBadge";
import {
  FacebookIcon,
  ShareModal,
  WhatsAppIcon,
} from "@/components/shop/ShareModal";
import {
  fetchMyAffiliatedProductIds,
  isProfileComplete,
  registerCurrentSeller,
  subscribeAffiliates,
  type AdminSellerProfile,
} from "@/lib/admin-api";
import {
  useCatalogStore,
  useCategoryMap,
  useProductById,
} from "@/lib/catalog";
import {
  fetchProductsPage,
  formatCommissionText,
} from "@/lib/powergy-api";
import { categoryMedia } from "@/lib/category-media";
import { formatPrice, formatPriceLabel } from "@/lib/format";
import {
  AFFILIATE_QUERY_PARAM,
  REFERRAL_QUERY_PARAM,
  buildAffiliateProductUrl,
  captureReferralFromUrl,
  normalizeHandle,
  normalizeReferralCode,
  readStoredReferral,
} from "@/lib/referral";
import { href, navigate } from "@/lib/router";
import {
  buildFacebookShareUrl,
  buildProductInquiryMessage,
  buildProductQuickOrderUrl,
  buildProductShareMessage,
  buildProductShareUrl,
  buildSharePreviewImagePath,
  buildWhatsAppShareUrl,
} from "@/lib/share";
import { novaSiteConfig } from "@/lib/site";
import { useNova } from "@/lib/store";
import { getSupabaseClient } from "@/lib/supabase";
import type { Product } from "@/lib/types";
import { cn } from "@/lib/utils";
import { whatsappUrl } from "@/lib/whatsapp";
import { toast } from "sonner";

const emptySubscribe = () => () => {};

export function ProductDetailView({
  productId,
  initialProduct = null,
}: {
  productId: string;
  initialProduct?: Product | null;
}) {
  const { product: storeProduct, loading: productLoading } =
    useProductById(productId);
  const product =
    storeProduct ??
    (initialProduct &&
    (initialProduct.id === productId || initialProduct.slug === productId)
      ? initialProduct
      : undefined);

  const categoryMap = useCategoryMap();
  const categoryMapRef = useRef(categoryMap);

  useEffect(() => {
    categoryMapRef.current = categoryMap;
  }, [categoryMap]);

  useEffect(() => {
    if (initialProduct) {
      useCatalogStore.getState().registerProducts([initialProduct]);
    }
  }, [initialProduct]);

  const [qtyState, setQtyState] = useState({ forId: productId, value: 1 });
  const [imgState, setImgState] = useState({ forId: productId, index: 0 });
  const qty = qtyState.forId === productId ? qtyState.value : 1;
  const imgIndex = imgState.forId === productId ? imgState.index : 0;

  const setQty = (value: number) => setQtyState({ forId: productId, value });
  const setImgIndex = (index: number) =>
    setImgState({ forId: productId, index });

  const toggleFavorite = useNova((s) => s.toggleFavorite);
  const addToCart = useNova((s) => s.addToCart);
  const setCartQty = useNova((s) => s.setQty);
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const handledQuickOrderRef = useRef<string | null>(null);
  const isFavorite = useNova((s) =>
    s.favorites.includes(product?.id ?? productId)
  );

  // Sesión opcional para afiliarse desde la ficha del producto
  const [authToken, setAuthToken] = useState("");
  const [viewerProfile, setViewerProfile] = useState<AdminSellerProfile | null>(
    null
  );
  const [affiliatedIds, setAffiliatedIds] = useState<string[]>([]);
  const [affiliating, setAffiliating] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);

  const [relatedState, setRelatedState] = useState<{
    forId: string;
    items: Product[];
  }>({ forId: "", items: [] });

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
            setAffiliatedIds(ids);
          })
          .catch(() => {});
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!product || typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("pedir") !== "1") return;
    if (handledQuickOrderRef.current === product.id) return;
    handledQuickOrderRef.current = product.id;

    captureReferralFromUrl();

    const rawQty = Number.parseInt(params.get("qty") ?? "1", 10);
    const requestedQty = Number.isFinite(rawQty)
      ? Math.min(99, Math.max(1, rawQty))
      : 1;

    useCatalogStore.getState().registerProducts([product]);
    const existingQty =
      useNova.getState().cart.find((item) => item.productId === product.id)
        ?.qty ?? 0;
    if (existingQty === 0) {
      addToCart({ productId: product.id, qty: requestedQty });
    } else if (requestedQty > existingQty) {
      setCartQty(product.id, requestedQty);
    }

    params.delete("pedir");
    params.delete("qty");
    const cleanSearch = params.toString();
    const cleanUrl = `${window.location.pathname}${cleanSearch ? `?${cleanSearch}` : ""}`;
    window.history.replaceState(null, "", cleanUrl);

    navigate("/pedido");
  }, [product, addToCart, setCartQty]);

  useEffect(() => {
    if (!product) return;
    const controller = new AbortController();
    const previewPath = buildSharePreviewImagePath({
      product: product.slug || product.id,
    });
    void fetch(previewPath, { signal: controller.signal }).catch(() => {});
    return () => controller.abort();
  }, [product]);

  useEffect(() => {
    if (!product) return;
    const controller = new AbortController();

    fetchProductsPage(
      {
        categories: [product.category],
        page: 1,
        pageSize: 5,
        sort: "recientes",
      },
      categoryMapRef.current,
      controller.signal
    )
      .then((res) => {
        if (controller.signal.aborted) return;
        useCatalogStore.getState().registerProducts(res.items);
        setRelatedState({
          forId: product.id,
          items: res.items.filter((p) => p.id !== product.id).slice(0, 4),
        });
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setRelatedState({ forId: product.id, items: [] });
        }
      });

    return () => controller.abort();
  }, [product]);

  const related =
    product && relatedState.forId === product.id ? relatedState.items : [];

  if (productLoading && !product) {
    return (
      <div className="mx-auto max-w-6xl px-4 pb-16 pt-6 sm:px-6 animate-pulse">
        <div className="mb-6 h-10 w-24 rounded-full bg-secondary" />
        <div className="grid gap-10 lg:grid-cols-2">
          <div className="aspect-[4/5] w-full rounded-[2rem] bg-secondary shadow-card" />
          <div className="space-y-4 pt-2">
            <div className="h-4 w-28 rounded-md bg-secondary" />
            <div className="h-8 w-3/4 rounded-md bg-secondary" />
            <div className="h-6 w-32 rounded-md bg-secondary/80" />
            <div className="h-20 w-full rounded-2xl bg-secondary/50 pt-4" />
            <div className="h-12 w-full rounded-full bg-secondary" />
          </div>
        </div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <EmptyState
          icon={PackageOpen}
          title="Producto no encontrado"
          description="Este artículo ya no está disponible. Explora el catálogo para descubrir más piezas."
          ctaLabel="Ir al catálogo"
          ctaHref="/catalogo"
        />
      </div>
    );
  }

  const sinPrecio = !(product.price > 0);
  const hasDiscount =
    product.onSale &&
    Boolean(product.discountPercent && product.discountPercent > 0) &&
    product.price > 0 &&
    product.originalPrice > product.price;
  const media = categoryMedia(product.category);

  const isOwner = Boolean(
    viewerProfile &&
      product.ownerAdminUserId &&
      viewerProfile.id === product.ownerAdminUserId
  );
  const isAffiliated = affiliatedIds.includes(product.id);
  const commissionLabel = product.allowAffiliates
    ? formatCommissionText(
        product.affiliateCommissionType,
        product.affiliateCommissionValue,
        product.price > 0 ? product.price : undefined
      )
    : null;

  const shareAffiliateHandle =
    isAffiliated && viewerProfile?.handle ? viewerProfile.handle : null;
  const productShareUrl = buildProductShareUrl(product.slug || product.id, {
    affiliateHandle: shareAffiliateHandle,
  });
  const productShareMessage = buildProductShareMessage(
    {
      name: product.name,
      price: product.price,
      originalPrice: product.originalPrice,
      discountPercent: product.discountPercent,
      categoryName: product.categoryName,
    },
    productShareUrl
  );
  const productShareQuote = `${product.name} (${formatPriceLabel(product.price)}) en NOVA MODA`;

  const activeReferral = isClient
    ? (() => {
        const params = new URLSearchParams(window.location.search);
        const fromAff = normalizeHandle(params.get(AFFILIATE_QUERY_PARAM));
        if (fromAff) return { kind: "affiliate" as const, code: fromAff };
        const fromLegacy = normalizeReferralCode(
          params.get(REFERRAL_QUERY_PARAM)
        );
        if (fromLegacy) return { kind: "legacy" as const, code: fromLegacy };
        return readStoredReferral();
      })()
    : null;

  const siteOrigin = isClient ? window.location.origin : novaSiteConfig.siteUrl;
  const quickOrderInquiryUrl = buildProductQuickOrderUrl(
    product.slug || product.id,
    {
      qty,
      affiliateHandle:
        activeReferral?.kind === "affiliate" ? activeReferral.code : null,
      referralCode:
        activeReferral?.kind === "legacy" ? activeReferral.code : null,
      origin: siteOrigin,
    }
  );
  const directWhatsAppUrl = whatsappUrl(
    buildProductInquiryMessage(
      { name: product.name, price: product.price },
      quickOrderInquiryUrl,
      {
        sellerName: product.owner?.displayName,
        qty,
        storeName: "NOVA MODA",
      }
    ),
    product.owner?.whatsAppPhone ?? null
  );

  const handleAdd = () => {
    useCatalogStore.getState().registerProducts([product]);
    addToCart({ productId: product.id, qty });
    toast.success("Añadido al carrito", {
      description: sinPrecio
        ? `${product.name} · el precio se confirma por WhatsApp`
        : `${product.name} · ${formatPriceLabel(product.price)}`,
      action: {
        label: "Ver carrito",
        onClick: () => navigate("/carrito"),
      },
    });
  };

  const handleOrderNow = () => {
    useCatalogStore.getState().registerProducts([product]);
    const existingQty =
      useNova.getState().cart.find((item) => item.productId === product.id)
        ?.qty ?? 0;
    if (existingQty === 0) {
      addToCart({ productId: product.id, qty });
    } else if (qty > existingQty) {
      setCartQty(product.id, qty);
    }
    navigate("/pedido");
  };

  const handleAffiliateAction = async () => {
    if (affiliating) return;
    if (!authToken) {
      try {
        const client = getSupabaseClient();
        const origin = window.location.origin;
        const nextPath = `/producto/${encodeURIComponent(product.slug || product.id)}`;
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
            : "Inicia sesión en tu cuenta para afiliarte."
        );
      }
      return;
    }

    if (!isAffiliated && !isProfileComplete(viewerProfile)) {
      setProfileModalOpen(true);
      return;
    }

    if (isAffiliated && viewerProfile?.handle) {
      const shareUrl = buildAffiliateProductUrl(
        viewerProfile.handle,
        product.slug || product.id
      );
      try {
        await navigator.clipboard.writeText(shareUrl);
        toast.success("Enlace de afiliado copiado", { description: shareUrl });
      } catch {
        toast.info("Tu enlace de afiliado:", { description: shareUrl });
      }
      return;
    }

    setAffiliating(true);
    try {
      const res = await subscribeAffiliates(authToken, {
        productIds: [product.id],
      });
      if (res.subscribedCount > 0 || res.alreadySubscribedCount > 0) {
        setAffiliatedIds((prev) =>
          prev.includes(product.id) ? prev : [...prev, product.id]
        );
        if (viewerProfile?.handle) {
          const shareUrl = buildAffiliateProductUrl(
            viewerProfile.handle,
            product.slug || product.id
          );
          try {
            await navigator.clipboard.writeText(shareUrl);
            toast.success("¡Te afiliaste! Enlace copiado al portapapeles", {
              description: shareUrl,
            });
          } catch {
            toast.success("¡Te afiliaste a este producto!");
          }
        } else {
          toast.success("¡Te afiliaste a este producto!");
        }
      } else {
        toast.info("Este producto no está disponible para afiliación.");
      }
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "No pudimos completar tu afiliación."
      );
    } finally {
      setAffiliating(false);
    }
  };

  const copyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(productShareUrl);
      toast.success(
        shareAffiliateHandle
          ? "Enlace de afiliado copiado"
          : "Enlace del producto copiado",
        { description: productShareUrl }
      );
    } catch {
      toast.info("Enlace del producto:", { description: productShareUrl });
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 pt-6 sm:px-6">
      {/* Volver + ruta */}
      <div className="mb-6 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => window.history.back()}
          className="inline-flex items-center gap-2 rounded-full border border-input bg-card px-4 py-2 text-[13px] font-medium shadow-card transition hover:border-camel"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver
        </button>
        <nav
          aria-label="Ruta"
          className="hidden text-xs text-muted-foreground sm:block"
        >
          <a href={href("/")} className="hover:text-foreground">
            Inicio
          </a>
          <span className="mx-1.5">/</span>
          <a
            href={href(`/categoria/${product.category}`)}
            className="hover:text-foreground"
          >
            {product.categoryName}
          </a>
          <span className="mx-1.5">/</span>
          <span className="text-foreground">{product.name}</span>
        </nav>
      </div>

      <div className="grid gap-10 lg:grid-cols-2">
        {/* ── Galería ───────────────────────────────────────── */}
        <div className="min-w-0">
          <div className="relative aspect-[4/5] overflow-hidden rounded-[2rem] bg-secondary shadow-card">
            {product.images.length > 0 ? (
              <LazyImage
                key={imgIndex}
                src={product.images[imgIndex]}
                alt={`${product.name} — imagen ${imgIndex + 1}`}
                sizes="(max-width: 1024px) 100vw, 50vw"
                priority
                showPulseDot
                wrapperClassName="h-full w-full"
              />
            ) : null}
          </div>
          {product.images.length > 1 && (
            <div className="mt-4 flex gap-3">
              {product.images.map((src, i) => (
                <button
                  key={src}
                  type="button"
                  onClick={() => setImgIndex(i)}
                  aria-label={`Ver imagen ${i + 1}`}
                  className={cn(
                    "h-20 w-16 overflow-hidden rounded-2xl border-2 transition sm:h-24 sm:w-20",
                    i === imgIndex
                      ? "border-camel-deep"
                      : "border-transparent opacity-70 hover:opacity-100"
                  )}
                >
                  <LazyImage
                    src={src}
                    alt=""
                    sizes="96px"
                    fallbackIconSize="sm"
                    wrapperClassName="h-full w-full"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* ── Información ───────────────────────────────────── */}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-secondary px-3 py-1 text-[11px] font-semibold tracking-wide">
              {product.categoryName}
              {media.tagline && ` · ${media.tagline}`}
            </span>
            {product.badge && (
              <span
                className={cn(
                  "rounded-full px-3 py-1 text-[11px] font-semibold",
                  product.badge === "oferta"
                    ? "bg-[#B3402E] text-[#FBF6EE]"
                    : "bg-foreground text-background"
                )}
              >
                {product.badge === "populares" ? "Populares" : "Oferta"}
              </span>
            )}
          </div>

          <h1 className="mt-4 break-words text-3xl font-bold tracking-tight sm:text-4xl">
            {product.name}
          </h1>

          <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
            {product.brand && <span>{product.brand}</span>}
            {product.brand && product.model && <span>·</span>}
            {product.model && <span>{product.model}</span>}
            {product.subcategory && (
              <>
                <span>·</span>
                <span className="capitalize">{product.subcategory}</span>
              </>
            )}
          </div>

          {/* Tarjeta del vendedor */}
          {product.owner?.handle && (
            <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-border bg-card p-3 shadow-card sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                {product.owner.avatarUrl ? (
                  <img
                    src={product.owner.avatarUrl}
                    alt={product.owner.displayName}
                    className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-border"
                  />
                ) : (
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-secondary text-camel-deep">
                    <Store className="h-4 w-4" />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold text-foreground">
                    {product.owner.displayName}
                  </p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-1">
                    <p className="truncate font-mono text-[11px] text-muted-foreground">
                      @{product.owner.handle}
                    </p>
                    {product.owner.reputation && (
                      <ReputationBadge
                        reputation={product.owner.reputation}
                        size="xs"
                      />
                    )}
                  </div>
                </div>
              </div>
              <a
                href={href(
                  `/vendedor/${encodeURIComponent(product.owner.handle)}`
                )}
                className="inline-flex w-full shrink-0 items-center justify-center gap-1 rounded-full border border-input bg-background px-3 py-1.5 text-xs font-semibold text-foreground transition hover:border-camel hover:bg-secondary sm:w-auto"
              >
                Ver sus productos
                <ChevronRight className="h-3.5 w-3.5" />
              </a>
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1.5">
            <span
              className={cn(
                "text-3xl font-bold tracking-tight tabular-nums",
                sinPrecio && "text-camel-deep",
                hasDiscount && "text-[#B3402E]"
              )}
            >
              {formatPriceLabel(product.price)}
            </span>
            {hasDiscount && (
              <>
                <span className="text-lg text-muted-foreground line-through tabular-nums">
                  {formatPrice(product.originalPrice)}
                </span>
                <span className="rounded-full bg-[#B3402E]/12 px-2.5 py-1 text-xs font-bold text-[#B3402E] tabular-nums">
                  -{product.discountPercent}%
                </span>
              </>
            )}
          </div>
          {sinPrecio && (
            <p className="mt-2 text-[12.5px] leading-relaxed text-muted-foreground">
              Te confirmamos el precio por WhatsApp antes de cerrar la compra.
            </p>
          )}

          {/* Bloque de afiliación por producto */}
          {product.allowAffiliates && commissionLabel && !isOwner && (
            <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-950">
                  <Handshake className="h-4 w-4 text-emerald-700" />
                  Gana {commissionLabel} promocionando este producto
                </p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-emerald-900/80">
                  Afíliate gratis y comparte tu enlace personal para recibir
                  comisión por cada venta confirmada.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleAffiliateAction()}
                disabled={affiliating}
                className={`inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-full px-4 text-xs font-bold transition disabled:opacity-50 ${
                  isAffiliated
                    ? "bg-emerald-700 text-white hover:bg-emerald-800"
                    : "bg-primary text-primary-foreground hover:bg-foreground/90"
                }`}
              >
                {affiliating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : isAffiliated ? (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Ya afiliado · Copiar enlace
                  </>
                ) : authToken ? (
                  <>
                    <Handshake className="h-3.5 w-3.5" />
                    Afiliarme
                  </>
                ) : (
                  <>
                    <Handshake className="h-3.5 w-3.5" />
                    Afiliarme con Google
                  </>
                )}
              </button>
            </div>
          )}

          <p className="mt-5 whitespace-pre-line break-words text-[14.5px] leading-relaxed text-foreground/80">
            {product.description}
          </p>

          {/* Cantidad + acciones */}
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <QuantityStepper value={qty} onChange={setQty} max={99} />
            <button
              type="button"
              onClick={handleAdd}
              className="flex h-12 min-w-52 flex-1 items-center justify-center gap-2 rounded-full bg-primary text-sm font-semibold text-primary-foreground shadow-card transition hover:bg-foreground/90"
            >
              <ShoppingCart className="h-4.5 w-4.5" />
              Añadir al carrito
            </button>
            <button
              type="button"
              onClick={() => {
                toggleFavorite(product.id);
                toast.success(
                  isFavorite ? "Quitado de favoritos" : "Añadido a favoritos"
                );
              }}
              aria-label="Alternar favorito"
              className="flex h-12 w-12 items-center justify-center rounded-full border border-input bg-card shadow-card transition hover:border-camel"
            >
              <Heart
                className={cn(
                  "h-5 w-5",
                  isFavorite && "fill-[#B3402E] text-[#B3402E]"
                )}
              />
            </button>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <a
              href={href("/carrito")}
              className="inline-flex h-10 items-center justify-center rounded-full border border-input bg-card px-4 text-xs font-semibold text-foreground transition hover:border-camel hover:bg-secondary"
            >
              Ver carrito y finalizar pedido
            </a>
            <button
              type="button"
              onClick={handleOrderNow}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-emerald-700 px-4 text-xs font-semibold text-white shadow-card transition hover:bg-emerald-800"
            >
              <WhatsAppIcon className="h-4 w-4" />
              Pedir ahora
            </button>
          </div>

          <p className="mt-2.5 flex flex-wrap items-center justify-center gap-1.5 text-xs text-muted-foreground sm:justify-start">
            <span>¿Tienes alguna duda antes de pedir?</span>
            <a
              href={directWhatsAppUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-emerald-800 underline decoration-emerald-800/40 underline-offset-2 transition hover:text-emerald-950"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              Escribir al vendedor
            </a>
          </p>

          {/* Compartir producto por WhatsApp, Facebook o enlace */}
          <div className="mt-4 rounded-2xl border border-border bg-card p-3.5 shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="inline-flex items-center gap-1.5 text-xs font-bold text-foreground">
                <Share2 className="h-3.5 w-3.5 text-camel-deep" />
                Compartir este producto
              </p>
              {shareAffiliateHandle && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10.5px] font-bold text-emerald-800">
                  <Handshake className="h-3 w-3" />
                  Con tu enlace de afiliado
                </span>
              )}
            </div>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <a
                href={buildWhatsAppShareUrl(productShareMessage)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#25D366] px-3.5 text-xs font-bold text-white shadow-card transition hover:bg-[#1FB858]"
              >
                <WhatsAppIcon className="h-3.5 w-3.5" />
                WhatsApp
              </a>
              <a
                href={buildFacebookShareUrl(productShareUrl, productShareQuote)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#1877F2] px-3.5 text-xs font-bold text-white shadow-card transition hover:bg-[#1465CE]"
              >
                <FacebookIcon className="h-3.5 w-3.5" />
                Facebook
              </a>
              <button
                type="button"
                onClick={() => void copyShareLink()}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-input bg-background px-3.5 text-xs font-semibold text-foreground transition hover:border-camel hover:bg-secondary"
              >
                <Copy className="h-3.5 w-3.5" />
                Copiar enlace
              </button>
              <button
                type="button"
                onClick={() => setShareOpen(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-3.5 text-xs font-semibold text-primary-foreground shadow-card transition hover:bg-foreground/90"
              >
                <Share2 className="h-3.5 w-3.5" />
                Enviar con imagen
              </button>
            </div>
          </div>

          {/* Información adicional */}
          <Accordion
            type="single"
            collapsible
            className="mt-7 min-w-0 overflow-hidden rounded-[1.4rem] bg-card px-4 shadow-card sm:px-5"
          >
            <AccordionItem value="detalles" className="border-border/70">
              <AccordionTrigger className="text-sm font-semibold">
                <span className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-camel-deep" /> Detalles
                  del producto
                </span>
              </AccordionTrigger>
              <AccordionContent className="text-[13px] leading-relaxed text-muted-foreground">
                <dl className="space-y-2">
                  <div className="flex items-baseline gap-2.5">
                    <dt className="w-24 shrink-0 text-foreground/70 sm:w-28">
                      Categoría
                    </dt>
                    <dd className="min-w-0 flex-1 break-words">
                      {product.categoryName}
                    </dd>
                  </div>
                  {product.subcategory && (
                    <div className="flex items-baseline gap-2.5">
                      <dt className="w-24 shrink-0 text-foreground/70 sm:w-28">
                        Subcategoría
                      </dt>
                      <dd className="min-w-0 flex-1 break-words capitalize">
                        {product.subcategory}
                      </dd>
                    </div>
                  )}
                  {product.brand && (
                    <div className="flex items-baseline gap-2.5">
                      <dt className="w-24 shrink-0 text-foreground/70 sm:w-28">
                        Marca
                      </dt>
                      <dd className="min-w-0 flex-1 break-words">
                        {product.brand}
                      </dd>
                    </div>
                  )}
                  {product.model && (
                    <div className="flex items-baseline gap-2.5">
                      <dt className="w-24 shrink-0 text-foreground/70 sm:w-28">
                        Modelo
                      </dt>
                      <dd className="min-w-0 flex-1 break-words">
                        {product.model}
                      </dd>
                    </div>
                  )}
                  <div className="flex items-baseline gap-2.5">
                    <dt className="w-24 shrink-0 text-foreground/70 sm:w-28">
                      Referencia
                    </dt>
                    <dd className="min-w-0 flex-1 break-all font-mono text-[12px]">
                      {product.id}
                    </dd>
                  </div>
                </dl>
              </AccordionContent>
            </AccordionItem>
            <AccordionItem value="envio" className="border-border/70">
              <AccordionTrigger className="text-sm font-semibold">
                <span className="flex items-center gap-2">
                  <Truck className="h-4 w-4 text-camel-deep" /> Envíos y
                  devoluciones
                </span>
              </AccordionTrigger>
              <AccordionContent className="text-[13px] leading-relaxed text-muted-foreground">
                Coordinamos la entrega por WhatsApp al confirmar tu pedido.
                Consulta disponibilidad, tiempos y forma de pago en la misma
                conversación.
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </div>
      </div>

      {/* ── Relacionados ──────────────────────────────────────── */}
      {related.length > 0 && (
        <section className="mt-16">
          <SectionTitle title="También te puede gustar" />
          <div className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 lg:grid-cols-4">
            {related.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}

      <CompleteProfileModal
        key={viewerProfile?.id ?? "nova-product-aff-onboarding"}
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
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        title={product.name}
        subtitle={`${formatPriceLabel(product.price)} · ${product.categoryName}`}
        url={productShareUrl}
        message={productShareMessage}
        quote={productShareQuote}
        image={product.image}
        previewImagePath={buildSharePreviewImagePath({
          product: product.slug || product.id,
        })}
        isAffiliateLink={Boolean(shareAffiliateHandle)}
      />
    </div>
  );
}
