"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import {
  Handshake,
  Heart,
  Share2,
  ShoppingBag,
  ShoppingCart,
  Star,
  Store,
} from "lucide-react";
import { toast } from "sonner";
import { LazyImage } from "@/components/shop/LazyImage";
import { useCatalogStore } from "@/lib/catalog";
import { formatPrice, formatPriceLabel } from "@/lib/format";
import { formatCommissionText } from "@/lib/powergy-api";
import { href, navigate } from "@/lib/router";
import {
  buildProductShareMessage,
  buildProductShareUrl,
  buildSharePreviewImagePath,
} from "@/lib/share";
import { useNova } from "@/lib/store";
import type { Product } from "@/lib/types";
import { cn } from "@/lib/utils";

const ShareModal = dynamic(
  () => import("@/components/shop/ShareModal").then((m) => m.ShareModal),
  { ssr: false }
);

const BADGE_STYLES: Record<string, string> = {
  populares: "bg-camel-deep text-white",
  oferta: "bg-[#B3402E] text-[#FBF6EE]",
};

const BADGE_LABELS: Record<string, string> = {
  populares: "Populares",
  oferta: "Oferta",
};

interface ProductCardProps {
  product: Product;
  className?: string;
  /** Query string opcional para atribución de afiliado (p. ej. "?aff=handle") */
  hrefQuery?: string;
}

export function ProductCard({
  product,
  className,
  hrefQuery,
}: ProductCardProps) {
  const toggleFavorite = useNova((s) => s.toggleFavorite);
  const addToCart = useNova((s) => s.addToCart);
  const isFavorite = useNova((s) => s.favorites.includes(product.id));
  const cartQty = useNova(
    (s) => s.cart.find((item) => item.productId === product.id)?.qty ?? 0
  );
  const [shareOpen, setShareOpen] = useState(false);

  const sinPrecio = !(product.price > 0);
  const hasDiscount =
    product.onSale &&
    Boolean(product.discountPercent && product.discountPercent > 0) &&
    product.price > 0 &&
    product.originalPrice > product.price;

  const commissionShort = product.allowAffiliates
    ? formatCommissionText(
        product.affiliateCommissionType,
        product.affiliateCommissionValue
      )
    : null;

  const baseDetailPath = `/producto/${encodeURIComponent(product.slug || product.id)}`;
  const detailPath = hrefQuery ? `${baseDetailPath}${hrefQuery}` : baseDetailPath;

  const affiliateFromQuery = hrefQuery
    ? new URLSearchParams(hrefQuery.replace(/^\?/, "")).get("aff")
    : null;

  const shareUrl = shareOpen
    ? buildProductShareUrl(product.slug || product.id, {
        affiliateHandle: affiliateFromQuery,
      })
    : "";
  const shareMessage = shareOpen
    ? buildProductShareMessage(
        {
          name: product.name,
          price: product.price,
          originalPrice: product.originalPrice,
          discountPercent: product.discountPercent,
          categoryName: product.categoryName,
        },
        shareUrl
      )
    : "";

  const quickAdd = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    useCatalogStore.getState().registerProducts([product]);
    addToCart({ productId: product.id, qty: 1 });
    toast.success(`Añadido al carrito: ${product.name}`, {
      description: sinPrecio
        ? "El precio se confirma por WhatsApp."
        : `${formatPriceLabel(product.price)} · unidad`,
    });
  };

  const orderNow = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    useCatalogStore.getState().registerProducts([product]);
    if (cartQty === 0) {
      addToCart({ productId: product.id, qty: 1 });
    }
    navigate("/pedido");
  };

  return (
    <div className={cn("group", className)}>
      <div className="relative overflow-hidden rounded-[1.6rem] bg-secondary aspect-[3/4] shadow-card">
        <a
          href={href(detailPath)}
          className="block h-full w-full focus-visible:outline-none"
          aria-label={`Ver ${product.name}`}
        >
          {product.image ? (
            <LazyImage
              src={product.image}
              alt={product.name}
              sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
              showPulseDot
              wrapperClassName="h-full w-full"
              className="group-hover:scale-[1.06]"
            />
          ) : null}
        </a>

        {/* Insignias izquierda */}
        <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap items-center gap-1">
          {product.badge && (
            <span
              className={cn(
                "rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold tracking-wide",
                BADGE_STYLES[product.badge]
              )}
            >
              {hasDiscount
                ? `-${product.discountPercent}%`
                : BADGE_LABELS[product.badge]}
            </span>
          )}
          {commissionShort && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-700/95 px-2 py-0.5 text-[10px] font-bold text-white shadow-card">
              <Handshake className="h-3 w-3" />
              {commissionShort}
            </span>
          )}
        </div>

        {/* Acciones rápidas derecha: compartir + favorito */}
        <div className="absolute right-2.5 top-2.5 flex items-center gap-1.5">
          <button
            type="button"
            aria-label={`Compartir ${product.name}`}
            title="Compartir por WhatsApp o Facebook"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setShareOpen(true);
            }}
            className="flex h-8.5 w-8.5 items-center justify-center rounded-full bg-background/90 text-foreground shadow-card backdrop-blur transition hover:scale-105 hover:text-camel-deep"
          >
            <Share2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label={
              isFavorite ? "Quitar de favoritos" : "Añadir a favoritos"
            }
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              toggleFavorite(product.id);
              toast.success(
                isFavorite ? "Quitado de favoritos" : "Añadido a favoritos",
                { description: product.name }
              );
            }}
            className="flex h-8.5 w-8.5 items-center justify-center rounded-full bg-background/90 text-foreground shadow-card backdrop-blur transition hover:scale-105"
          >
            <Heart
              className={cn(
                "h-4 w-4 transition",
                isFavorite && "fill-[#B3402E] text-[#B3402E]"
              )}
            />
          </button>
        </div>

        {/* Acciones rápidas inferiores: pedir directo o agregar al carrito */}
        <div className="absolute inset-x-3 bottom-3 flex items-center gap-2 opacity-100 transition-all duration-300 md:translate-y-14 md:opacity-0 md:group-hover:translate-y-0 md:group-hover:opacity-100 md:group-focus-within:translate-y-0 md:group-focus-within:opacity-100">
          <button
            type="button"
            onClick={orderNow}
            className="flex h-10 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full bg-primary px-3 text-sm font-medium text-primary-foreground shadow-card transition hover:bg-foreground/90"
          >
            <ShoppingBag className="h-4 w-4 shrink-0" />
            <span className="truncate">Pedir</span>
          </button>
          <button
            type="button"
            onClick={quickAdd}
            aria-label={`Agregar ${product.name} al carrito`}
            title="Agregar al carrito"
            className={cn(
              "relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full shadow-card backdrop-blur transition hover:scale-105",
              cartQty > 0
                ? "bg-camel-deep text-white"
                : "bg-background/95 text-foreground hover:bg-background"
            )}
          >
            <ShoppingCart className="h-4 w-4" />
            {cartQty > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-foreground px-1 text-[10px] font-semibold leading-none text-background shadow-card">
                {cartQty > 9 ? "9+" : cartQty}
              </span>
            )}
          </button>
        </div>
      </div>

      <div className="mt-3 px-1">
        <a href={href(detailPath)} className="block focus-visible:outline-none">
          <p className="truncate text-sm font-medium transition group-hover:text-camel-deep">
            {product.name}
          </p>
        </a>

        {product.owner?.handle && (
          <a
            href={href(`/vendedor/${encodeURIComponent(product.owner.handle)}`)}
            className="mt-0.5 inline-flex max-w-full items-center gap-1.5 text-[11px] font-medium text-muted-foreground transition hover:text-camel-deep"
          >
            {product.owner.avatarUrl ? (
              <img
                src={product.owner.avatarUrl}
                alt={product.owner.displayName}
                className="h-4 w-4 shrink-0 rounded-full border border-border object-cover"
              />
            ) : (
              <Store className="h-3 w-3 shrink-0" />
            )}
            <span className="truncate">Por {product.owner.displayName}</span>
            {product.owner.reputation &&
              product.owner.reputation.reviewCount > 0 && (
                <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-secondary px-1.5 py-0.5 text-[10px] font-bold text-foreground tabular-nums">
                  <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-500" />
                  {product.owner.reputation.averageRating.toFixed(1)}
                </span>
              )}
          </a>
        )}

        <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span
            className={cn(
              "text-sm font-semibold tabular-nums",
              sinPrecio && "text-camel-deep",
              hasDiscount && "text-[#B3402E]"
            )}
          >
            {formatPriceLabel(product.price)}
          </span>
          {hasDiscount && (
            <>
              <span className="text-xs text-muted-foreground line-through tabular-nums">
                {formatPrice(product.originalPrice)}
              </span>
              <span className="rounded-full bg-[#B3402E]/12 px-1.5 py-0.5 text-[10.5px] font-bold leading-none text-[#B3402E] tabular-nums">
                -{product.discountPercent}%
              </span>
            </>
          )}
        </div>
      </div>

      {shareOpen && (
        <ShareModal
          open={shareOpen}
          onClose={() => setShareOpen(false)}
          title={product.name}
          subtitle={`${formatPriceLabel(product.price)} · ${product.categoryName}`}
          url={shareUrl}
          message={shareMessage}
          quote={`${product.name} (${formatPriceLabel(product.price)}) en NOVA MODA`}
          image={product.image}
          previewImagePath={buildSharePreviewImagePath({
            product: product.slug || product.id,
          })}
          isAffiliateLink={Boolean(affiliateFromQuery)}
        />
      )}
    </div>
  );
}
