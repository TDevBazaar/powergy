import { formatPrice, formatPriceLabel } from "./format";
import {
  AFFILIATE_QUERY_PARAM,
  REFERRAL_QUERY_PARAM,
  normalizeHandle,
  normalizeReferralCode,
  sanitizeHandleInput,
} from "./referral";

/* ── Utilidades para compartir productos y publicaciones en NOVA MODA ── */

export const MAX_SELECTED_SHARE_PRODUCTS = 24;
export const SELECTION_QUERY_PARAM = "sel";
export const TITLE_QUERY_PARAM = "titulo";

function resolveOrigin(originOverride?: string): string {
  return (
    originOverride?.trim().replace(/\/+$/, "") ||
    (typeof window !== "undefined" ? window.location.origin : "")
  );
}

export function parseSelectedProductIds(
  raw?: string | string[] | null
): string[] {
  const joined = Array.isArray(raw) ? raw.join(",") : (raw ?? "");
  if (!joined.trim()) return [];

  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of joined.split(",")) {
    const clean = part.trim();
    if (!clean || clean.length > 80 || seen.has(clean)) continue;
    seen.add(clean);
    result.push(clean);
    if (result.length >= MAX_SELECTED_SHARE_PRODUCTS) break;
  }
  return result;
}

export function cleanPublicationTitle(raw?: string | string[] | null): string {
  const value = Array.isArray(raw) ? (raw[0] ?? "") : (raw ?? "");
  return value.replace(/\s+/g, " ").trim().slice(0, 80);
}

export function buildProductShareUrl(
  slugOrId: string,
  options: { affiliateHandle?: string | null; origin?: string } = {}
): string {
  const cleanSlug = slugOrId.trim();
  const origin = resolveOrigin(options.origin);
  const base = `${origin}/producto/${encodeURIComponent(cleanSlug)}`;
  const aff = normalizeHandle(options.affiliateHandle);
  return aff
    ? `${base}?${AFFILIATE_QUERY_PARAM}=${encodeURIComponent(aff)}`
    : base;
}

export function buildProductQuickOrderUrl(
  slugOrId: string,
  options: {
    qty?: number;
    affiliateHandle?: string | null;
    referralCode?: string | null;
    origin?: string;
  } = {}
): string {
  const cleanSlug = slugOrId.trim();
  const origin = resolveOrigin(options.origin);
  const base = `${origin}/producto/${encodeURIComponent(cleanSlug)}`;
  const params = new URLSearchParams();
  params.set("pedir", "1");

  if (options.qty && Number.isFinite(options.qty) && options.qty > 1) {
    params.set("qty", String(Math.min(99, Math.round(options.qty))));
  }

  const aff = normalizeHandle(options.affiliateHandle);
  if (aff) {
    params.set(AFFILIATE_QUERY_PARAM, aff);
  } else {
    const refCode = normalizeReferralCode(options.referralCode);
    if (refCode) {
      params.set(REFERRAL_QUERY_PARAM, refCode);
    }
  }

  return `${base}?${params.toString()}`;
}

export function buildProductInquiryMessage(
  product: { name: string; price: number },
  quickOrderUrl: string,
  options: { sellerName?: string | null; qty?: number; storeName?: string } = {}
): string {
  const greetingName =
    options.sellerName?.trim() || options.storeName || "NOVA MODA";
  const qtySuffix =
    options.qty && Number.isFinite(options.qty) && options.qty > 1
      ? ` (×${Math.min(99, Math.round(options.qty))})`
      : "";

  return [
    `Hola ${greetingName}, tengo una consulta sobre este producto:`,
    `✨ ${product.name} — ${formatPriceLabel(product.price)}${qtySuffix}`,
    "",
    "👉 Ficha para hacer el pedido oficial:",
    quickOrderUrl,
  ].join("\n");
}

export interface SellerPublicationUrlOptions {
  productIds?: string[];
  title?: string | null;
  tab?: "publicados" | "afiliados";
  affiliateHandle?: string | null;
  origin?: string;
}

export function buildSellerPublicationPath(
  handle: string,
  options: Omit<SellerPublicationUrlOptions, "origin"> = {}
): string {
  const cleanHandle = normalizeHandle(handle) ?? sanitizeHandleInput(handle);
  const base = `/vendedor/${encodeURIComponent(cleanHandle)}`;
  const params = new URLSearchParams();

  const ids = parseSelectedProductIds(options.productIds ?? []);
  if (ids.length > 0) {
    params.set(SELECTION_QUERY_PARAM, ids.join(","));
  } else if (options.tab === "afiliados") {
    params.set("tab", "afiliados");
  }

  const title = cleanPublicationTitle(options.title);
  if (title && ids.length > 0) {
    params.set(TITLE_QUERY_PARAM, title);
  }

  const aff = normalizeHandle(options.affiliateHandle);
  if (aff) {
    params.set(AFFILIATE_QUERY_PARAM, aff);
  }

  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

export function buildSellerPublicationUrl(
  handle: string,
  options: SellerPublicationUrlOptions = {}
): string {
  const origin = resolveOrigin(options.origin);
  const path = buildSellerPublicationPath(handle, options);
  return `${origin}${path}`;
}

export function buildSharePreviewImagePath(params: {
  product?: string;
  handle?: string;
  productIds?: string[];
  title?: string | null;
  tab?: "publicados" | "afiliados";
}): string {
  const qs = new URLSearchParams();
  if (params.product?.trim()) {
    qs.set("product", params.product.trim());
  } else if (params.handle?.trim()) {
    qs.set("handle", params.handle.trim().replace(/^@+/, ""));
    const ids = parseSelectedProductIds(params.productIds ?? []);
    if (ids.length > 0) {
      qs.set(SELECTION_QUERY_PARAM, ids.join(","));
    } else if (params.tab === "afiliados") {
      qs.set("tab", "afiliados");
    }
    const title = cleanPublicationTitle(params.title);
    if (title && ids.length > 0) {
      qs.set(TITLE_QUERY_PARAM, title);
    }
  }
  qs.set("v", "3");
  const query = qs.toString();
  return query ? `/api/share-preview?${query}` : "/api/share-preview?v=3";
}

export function buildWhatsAppShareUrl(text: string): string {
  return `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
}

export function buildFacebookShareUrl(url: string, quote?: string): string {
  const params = new URLSearchParams({ u: url });
  if (quote?.trim()) {
    params.set("quote", quote.trim());
  }
  return `https://www.facebook.com/sharer/sharer.php?${params.toString()}`;
}

export interface ShareableProductSummary {
  name: string;
  price: number;
  originalPrice?: number;
  discountPercent?: number | null;
  categoryName?: string;
}

export function buildProductShareMessage(
  product: ShareableProductSummary,
  url: string,
  storeName = "NOVA MODA"
): string {
  const hasDiscount =
    typeof product.discountPercent === "number" &&
    product.discountPercent > 0 &&
    product.price > 0 &&
    typeof product.originalPrice === "number" &&
    product.originalPrice > product.price;

  const priceLine = hasDiscount
    ? `💰 ${formatPrice(product.price)} (antes ${formatPrice(product.originalPrice!)}, -${product.discountPercent}% OFF)`
    : `💰 ${formatPriceLabel(product.price)}`;

  return [
    `✨ ${product.name}`,
    priceLine,
    product.categoryName
      ? `🏷️ ${product.categoryName} · ${storeName}`
      : `🏷️ ${storeName}`,
    "",
    "👉 Ver fotos y pedir aquí:",
    url,
    "",
    `✨ ${storeName} · Toca el enlace para ver el catálogo`,
  ].join("\n");
}

export function buildPublicationShareMessage(
  opts: {
    sellerName: string;
    title?: string | null;
    products?: Array<{ name: string; price: number }>;
    totalCount?: number;
    isSelection: boolean;
    isAffiliateShowcase?: boolean;
  },
  url: string,
  storeName = "NOVA MODA"
): string {
  const cleanTitle = cleanPublicationTitle(opts.title);
  const items = opts.products ?? [];
  const total = opts.totalCount ?? items.length;

  const headline = cleanTitle
    ? `🛍️ ${cleanTitle} — ${opts.sellerName}`
    : opts.isSelection
      ? `🛍️ Selección de productos de ${opts.sellerName} (${total})`
      : opts.isAffiliateShowcase
        ? `🤝 Productos recomendados por ${opts.sellerName} en ${storeName}`
        : `🛍️ Catálogo de ${opts.sellerName} en ${storeName}`;

  const lines: string[] = [headline];

  if (items.length > 0) {
    lines.push("");
    const preview = items.slice(0, 6);
    for (const item of preview) {
      const priceText =
        item.price > 0 ? ` — ${formatPrice(item.price)}` : " — Consultar";
      lines.push(`• ${item.name}${priceText}`);
    }
    if (total > preview.length) {
      lines.push(
        `… y ${total - preview.length} producto${total - preview.length === 1 ? "" : "s"} más`
      );
    }
  }

  lines.push("");
  lines.push("👉 Ver catálogo completo con fotos y pedir:");
  lines.push(url);
  lines.push("");
  lines.push(`✨ ${storeName} · Toca el enlace para ver todas las fotos`);

  return lines.join("\n");
}
