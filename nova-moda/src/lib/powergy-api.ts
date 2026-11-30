/* ── Cliente del API de POWERGY para NOVA MODA ───────────────────
   NOVA MODA comparte infraestructura con el API de POWERGY usando
   store="nova-moda" (pedidos NM-XXXXXXXX). Soporta marketplace
   multi-vendedor, afiliados por producto, renovación cada 24 horas y
   seguimiento de pagos de comisiones. */

/** Tienda con la que se consulta el API */
export const NOVA_STORE =
  process.env.NEXT_PUBLIC_NOVA_STORE?.trim() || "nova-moda";

/** Base del API. En el navegador siempre se pasa por el proxy /api/powergy. */
export const API_BASE = "/api/powergy";

const DEFAULT_POWERGY_API = "https://powergy.somee.com";

export function getPowergyApiServerBase(): string {
  return (
    process.env.POWERGY_API_URL?.trim() || DEFAULT_POWERGY_API
  ).replace(/\/+$/, "");
}

/* ── Contratos del API (tal como los devuelve) ────────────────── */

export type AffiliateCommissionType = "percent" | "fixed_usd";
export type AffiliateOrderRouting = "owner" | "affiliate";
export type CommissionPayoutStatus = "pending" | "paid" | "confirmed" | "disputed";
export type FidelityLevel =
  | "destacada"
  | "confiable"
  | "nueva"
  | "en_observacion";

export interface ApiSellerReputation {
  averageRating: number;
  reviewCount: number;
  verifiedReviewCount: number;
  completedSalesCount: number;
  cancelledOrdersCount: number;
  completionRate: number | null;
  fidelityScore: number;
  fidelityLevel: FidelityLevel;
  fidelityLabel: string;
  warningCount: number;
}

export interface ApiSellerRatingBreakdown {
  stars5: number;
  stars4: number;
  stars3: number;
  stars2: number;
  stars1: number;
}

export interface ApiSellerReviewItem {
  id: string;
  rating: number;
  comment: string | null;
  isVerifiedPurchase: boolean;
  store: string;
  reviewerId: string;
  reviewerName: string;
  reviewerHandle: string | null;
  reviewerAvatarUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ApiSellerReviewsPage {
  reputation: ApiSellerReputation;
  breakdown: ApiSellerRatingBreakdown;
  items: ApiSellerReviewItem[];
  myReview: ApiSellerReviewItem | null;
  canReview: boolean;
  hasVerifiedPurchase: boolean;
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

export interface ApiUpsertSellerReviewResponse {
  review: ApiSellerReviewItem;
  reputation: ApiSellerReputation;
  breakdown: ApiSellerRatingBreakdown;
}

export interface ApiDeleteSellerReviewResponse {
  deleted: boolean;
  reputation: ApiSellerReputation;
  breakdown: ApiSellerRatingBreakdown;
}

export interface ApiProductOwner {
  id: string;
  handle: string | null;
  displayName: string;
  avatarUrl: string | null;
  whatsAppPhone: string | null;
  affiliateOrderRouting: AffiliateOrderRouting;
  reputation?: ApiSellerReputation | null;
}

export interface ApiProduct {
  id: string;
  slug: string;
  /** Nombre de la categoría */
  category: string;
  categoryId: string;
  subcategory: string;
  brand: string;
  model: string;
  name: string;
  /** Precio actual en USD (con rebaja aplicada si tiene); null o 0 significa "consultar" */
  price_usd: number | null;
  /** Precio original en USD antes de descuento; null o 0 significa "consultar" */
  original_price_usd?: number | null;
  /** Porcentaje de rebaja aplicado (1-99) cuando está en oferta */
  discount_percent?: number | null;
  specifications: string;
  primary_image: string;
  oferta: boolean;
  garantia: boolean;
  transporte: boolean;
  factura: boolean;
  top_ventas: boolean;
  top_rank: number | null;
  isActive: boolean;
  store: string;
  createdAt: string;
  updatedAt: string;
  bumped_at?: string;
  next_renewable_at?: string;
  can_renew?: boolean;
  renew_count?: number;
  allow_affiliates?: boolean;
  affiliate_commission_type?: AffiliateCommissionType | null;
  affiliate_commission_value?: number | null;
  owner_admin_user_id?: string | null;
  owner?: ApiProductOwner | null;
  moderated_at?: string | null;
  moderation_reason?: string | null;
}

export interface ApiCategory {
  id: string;
  name: string;
  slug: string;
  sortOrder: number;
  isActive: boolean;
  store: string;
  createdAt: string;
  updatedAt: string;
}

export interface ApiPublicSellerProfile {
  id: string;
  handle: string;
  displayName: string;
  avatarUrl: string | null;
  bio: string | null;
  whatsAppPhone: string | null;
  affiliateOrderRouting: AffiliateOrderRouting;
  activeProductCount: number;
  affiliateEligibleCount: number;
  affiliatedShowcaseCount: number;
  joinedAt: string;
  reputation?: ApiSellerReputation | null;
}

export interface ApiPublicSellerDirectoryItem {
  handle: string;
  displayName: string;
  avatarUrl: string | null;
  activeProductCount: number;
  lastActivityAt: string | null;
}

export interface ApiPublicAffiliateShowcase {
  affiliate: ApiPublicSellerProfile;
  products: ApiProduct[];
}

export interface ApiPage<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

export interface ApiCursorPage<T> {
  items: T[];
  nextCursor: string | null;
  hasMore: boolean;
  pageSize: number;
  totalItems: number | null;
}

export interface ApiCatalogMeta {
  totalActive: number;
  maxPriceUsd: number | null;
}

export interface ApiOrderLine {
  productId: string;
  productName: string;
  productSlug: string;
  categoryName: string;
  quantity: number;
  originalQuantity: number;
  unitPriceUsd: number | null;
  lineTotalUsd: number | null;
  ownerAdminUserId?: string | null;
  ownerDisplayName?: string | null;
  affiliateUserId?: string | null;
  affiliateHandle?: string | null;
  affiliateCommissionType?: AffiliateCommissionType | null;
  affiliateCommissionValue?: number | null;
  affiliateCommissionUsd?: number | null;
}

export interface ApiOrder {
  id: string;
  reference: string;
  status: "requested" | "closed" | "cancelled";
  store: string;
  estimatedTotalUsd: number | null;
  originalEstimatedTotalUsd: number | null;
  createdAt: string;
  closedAt: string | null;
  closedByAdminUserId: string | null;
  cancellationReason: string | null;
  cancellationNote: string | null;
  hasUnpricedItems: boolean;
  items: ApiOrderLine[];
  removedItems?: ApiOrderLine[];
  referralCode?: string | null;
  referredByAdminName?: string | null;
  ownerAdminUserId?: string | null;
  ownerDisplayName?: string | null;
  affiliateHandle?: string | null;
  whatsAppRouting?: string | null;
  whatsAppRecipientPhone?: string | null;
  whatsAppRecipientName?: string | null;
  totalAffiliateCommissionUsd?: number | null;
  buyerAdminUserId?: string | null;
  buyerDisplayName?: string | null;
  buyerWhatsAppPhone?: string | null;
  commissionStatus?: CommissionPayoutStatus | null;
  commissionPaidAt?: string | null;
  commissionPaymentNote?: string | null;
  commissionConfirmedAt?: string | null;
  commissionDisputeNote?: string | null;
}

/* ── Mapeo al modelo de la tienda ─────────────────────────────── */

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function formatCommissionText(
  type: AffiliateCommissionType | null | undefined,
  value: number | null | undefined,
  effectivePriceUsd?: number,
  options?: { includeCurrencyCode?: boolean }
): string | null {
  if (
    !type ||
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value <= 0
  ) {
    return null;
  }
  const currencySuffix = options?.includeCurrencyCode === false ? "" : " USD";
  if (type === "percent") {
    const cleanPct = Number.isInteger(value) ? `${value}%` : `${value.toFixed(1)}%`;
    if (effectivePriceUsd && effectivePriceUsd > 0) {
      const est = Math.round(effectivePriceUsd * value) / 100;
      return `${cleanPct} (~$${est.toFixed(2)}${currencySuffix})`;
    }
    return cleanPct;
  }
  return `$${value % 1 === 0 ? value.toFixed(0) : value.toFixed(2)}${currencySuffix}`;
}

/** Categoría tal como la consumen las vistas */
export interface CategoryView {
  id: string;
  apiId: string;
  name: string;
  slug: string;
  sortOrder: number;
  isActive: boolean;
}

/** Producto tal como lo consumen las vistas */
export interface ProductView {
  id: string;
  slug: string;
  name: string;
  /** 0 = precio por confirmar ("Consultar"); con rebaja ya aplicada cuando hay descuento */
  price: number;
  /** Precio original antes de aplicar el % de rebaja */
  originalPrice: number;
  /** Porcentaje entero (1-99) si el producto tiene oferta con rebaja */
  discountPercent: number | null;
  /** slug de la categoría */
  category: string;
  categoryName: string;
  categoryId: string;
  brand: string;
  model: string;
  subcategory: string;
  description: string;
  image: string;
  images: string[];
  tags: string[];
  badge?: "oferta" | "populares";
  featured?: boolean;
  onSale: boolean;
  warranty: boolean;
  transport: boolean;
  invoice: boolean;
  topRank: number | null;
  isActive: boolean;
  createdAt: string;
  bumpedAt: string;
  nextRenewableAt: string | null;
  canRenew: boolean;
  renewCount: number;
  allowAffiliates: boolean;
  affiliateCommissionType: AffiliateCommissionType | null;
  affiliateCommissionValue: number | null;
  ownerAdminUserId: string | null;
  owner: ApiProductOwner | null;
  moderatedAt: string | null;
  moderationReason: string | null;
}

export type CategoryMap = Map<string, { slug: string; name: string }>;

/** Convierte una categoría del API en la categoría de la tienda */
export function mapCategory(category: ApiCategory): CategoryView {
  return {
    id: category.slug,
    apiId: category.id,
    name: category.name,
    slug: category.slug,
    sortOrder: category.sortOrder,
    isActive: category.isActive,
  };
}

/** Producto del API con el modelo que usan las vistas */
export function mapProduct(
  product: ApiProduct,
  categoriesById: CategoryMap = new Map()
): ProductView {
  const category = categoriesById.get(product.categoryId);
  const categorySlug = category?.slug ?? slugify(product.category);
  const categoryName = category?.name ?? product.category;
  const image = product.primary_image?.trim() ?? "";
  const effectivePrice = product.price_usd ?? 0;
  const rawOriginal = product.original_price_usd ?? product.price_usd ?? 0;
  const discountPercent =
    product.oferta &&
    effectivePrice > 0 &&
    rawOriginal > effectivePrice &&
    typeof product.discount_percent === "number" &&
    product.discount_percent > 0
      ? Math.round(product.discount_percent)
      : null;
  const originalPrice = discountPercent ? rawOriginal : effectivePrice;
  const isFeatured = Boolean(product.top_ventas || product.top_rank !== null);

  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    price: effectivePrice,
    originalPrice,
    discountPercent,
    category: categorySlug,
    categoryName,
    categoryId: product.categoryId,
    brand: product.brand,
    model: product.model,
    subcategory: product.subcategory,
    description: product.specifications,
    image,
    images: image ? [image] : [],
    tags: [product.brand, product.model, product.subcategory]
      .map((value) => value?.trim())
      .filter((value): value is string => Boolean(value)),
    badge: product.oferta ? "oferta" : isFeatured ? "populares" : undefined,
    featured: isFeatured,
    onSale: Boolean(product.oferta),
    warranty: Boolean(product.garantia),
    transport: Boolean(product.transporte),
    invoice: Boolean(product.factura),
    topRank: product.top_rank,
    isActive: product.isActive,
    createdAt: product.createdAt,
    bumpedAt: product.bumped_at ?? product.createdAt,
    nextRenewableAt: product.next_renewable_at ?? null,
    canRenew: Boolean(product.can_renew),
    renewCount: product.renew_count ?? 0,
    allowAffiliates: Boolean(product.allow_affiliates),
    affiliateCommissionType: product.allow_affiliates
      ? (product.affiliate_commission_type ?? null)
      : null,
    affiliateCommissionValue: product.allow_affiliates
      ? (product.affiliate_commission_value ?? null)
      : null,
    ownerAdminUserId: product.owner_admin_user_id ?? product.owner?.id ?? null,
    owner: product.owner ?? null,
    moderatedAt: product.moderated_at ?? null,
    moderationReason: product.moderation_reason ?? null,
  };
}

/* ── Llamadas al API (siempre por el proxy del propio sitio) ──── */

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function parseError(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as {
      detail?: string;
      title?: string;
      errors?: Record<string, string[]>;
    };
    if (data.detail) return data.detail;
    if (data.errors) {
      const first = Object.values(data.errors)[0];
      if (first?.[0]) return first[0];
    }
    if (data.title) return data.title;
  } catch {
    /* respuesta sin JSON */
  }
  return `Error ${response.status}`;
}

export async function apiGet<T>(
  path: string,
  token?: string | null,
  signal?: AbortSignal
): Promise<T> {
  const response = await fetch(`${API_BASE}/${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    cache: "no-store",
    signal,
  });
  if (!response.ok) {
    throw new ApiError(await parseError(response), response.status);
  }
  return (await response.json()) as T;
}

export async function apiSend<T>(
  path: string,
  options: { method?: string; body?: unknown; token?: string | null } = {}
): Promise<T> {
  const { method = "POST", body, token } = options;
  const response = await fetch(`${API_BASE}/${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    throw new ApiError(await parseError(response), response.status);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export async function fetchStoreCategoriesRaw(
  signal?: AbortSignal
): Promise<ApiCategory[]> {
  return apiGet<ApiCategory[]>(
    `categories?store=${encodeURIComponent(NOVA_STORE)}`,
    undefined,
    signal
  );
}

/** Categorías de la tienda (rápido, solo 1 petición) */
export async function fetchStoreCategories(
  signal?: AbortSignal
): Promise<CategoryView[]> {
  const categories = await fetchStoreCategoriesRaw(signal);
  return categories.map(mapCategory);
}

export interface ProductQueryOptions {
  categories?: string[];
  q?: string;
  maxPrice?: number;
  onSale?: boolean;
  featured?: boolean;
  allowAffiliates?: boolean;
  ownerHandle?: string;
  sort?: "recientes" | "destacados" | "precio-asc" | "precio-desc" | "nuevos";
  page?: number;
  pageSize?: number;
  cursor?: string | null;
  limit?: number;
}

function buildProductSearchParams(opts: ProductQueryOptions): URLSearchParams {
  const params = new URLSearchParams({ store: NOVA_STORE });

  const cats = (opts.categories ?? []).map((c) => c.trim()).filter(Boolean);
  if (cats.length === 1) {
    params.set("category", cats[0]);
  } else if (cats.length > 1) {
    params.set("categories", cats.join(","));
  }

  const q = opts.q?.trim();
  if (q) params.set("q", q);

  if (opts.maxPrice && opts.maxPrice > 0) {
    params.set("maxPrice", String(opts.maxPrice));
  }
  if (opts.onSale) params.set("onSale", "true");
  if (opts.featured !== undefined) params.set("featured", String(opts.featured));
  if (opts.allowAffiliates !== undefined) {
    params.set("allowAffiliates", String(opts.allowAffiliates));
  }
  if (opts.ownerHandle?.trim()) {
    params.set("ownerHandle", opts.ownerHandle.trim());
  }
  if (opts.sort) params.set("sort", opts.sort);

  return params;
}

/** Página tradicional de productos */
export async function fetchProductsPage(
  opts: ProductQueryOptions,
  categoriesById: CategoryMap = new Map(),
  signal?: AbortSignal
): Promise<ApiPage<ProductView>> {
  const params = buildProductSearchParams(opts);
  params.set("page", String(opts.page ?? 1));
  params.set("pageSize", String(opts.pageSize ?? 20));

  const result = await apiGet<ApiPage<ApiProduct>>(
    `products?${params.toString()}`,
    undefined,
    signal
  );

  return {
    ...result,
    items: result.items.map((item) => mapProduct(item, categoriesById)),
  };
}

/** Lote por cursor para scroll infinito */
export async function fetchProductsCursor(
  opts: ProductQueryOptions,
  categoriesById: CategoryMap = new Map(),
  signal?: AbortSignal
): Promise<ApiCursorPage<ProductView>> {
  const params = buildProductSearchParams(opts);
  params.set("limit", String(opts.limit ?? 12));
  if (opts.cursor) params.set("cursor", opts.cursor);

  const result = await apiGet<ApiCursorPage<ApiProduct>>(
    `products/cursor?${params.toString()}`,
    undefined,
    signal
  );

  return {
    ...result,
    items: result.items.map((item) => mapProduct(item, categoriesById)),
  };
}

/** Metadatos del catálogo activo (total y precio máximo) */
export async function fetchCatalogMeta(
  signal?: AbortSignal
): Promise<ApiCatalogMeta> {
  return apiGet<ApiCatalogMeta>(
    `products/meta?store=${encodeURIComponent(NOVA_STORE)}`,
    undefined,
    signal
  );
}

export async function fetchPublicSellerProfile(
  handle: string,
  signal?: AbortSignal
): Promise<ApiPublicSellerProfile | null> {
  try {
    return await apiGet<ApiPublicSellerProfile>(
      `sellers/public/${encodeURIComponent(handle.trim())}?store=${encodeURIComponent(NOVA_STORE)}`,
      undefined,
      signal
    );
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

export async function fetchPublicAffiliateShowcase(
  handle: string,
  categoriesById: CategoryMap = new Map(),
  signal?: AbortSignal
): Promise<{
  affiliate: ApiPublicSellerProfile;
  products: ProductView[];
} | null> {
  try {
    const raw = await apiGet<ApiPublicAffiliateShowcase>(
      `affiliates/public/${encodeURIComponent(handle.trim())}?store=${encodeURIComponent(NOVA_STORE)}`,
      undefined,
      signal
    );
    return {
      affiliate: raw.affiliate,
      products: raw.products.map((item) => mapProduct(item, categoriesById)),
    };
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

/** Producto individual por slug o ID */
export async function fetchProductById(
  idOrSlug: string,
  categoriesById: CategoryMap = new Map(),
  signal?: AbortSignal
): Promise<ProductView | null> {
  const clean = idOrSlug.trim();
  if (!clean) return null;

  try {
    const bySlug = await apiGet<ApiProduct>(
      `products/${encodeURIComponent(clean)}?store=${encodeURIComponent(NOVA_STORE)}`,
      undefined,
      signal
    );
    return mapProduct(bySlug, categoriesById);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      try {
        const byId = await apiGet<ApiProduct>(
          `products/by-id/${encodeURIComponent(clean)}?store=${encodeURIComponent(NOVA_STORE)}`,
          undefined,
          signal
        );
        return mapProduct(byId, categoriesById);
      } catch (idError) {
        if (idError instanceof ApiError && idError.status === 404) {
          return null;
        }
        throw idError;
      }
    }
    throw error;
  }
}

/** Lote puntual de productos por IDs (carrito, favoritos y selecciones) */
export async function fetchProductsByIds(
  ids: string[],
  categoriesById: CategoryMap = new Map(),
  signal?: AbortSignal
): Promise<ProductView[]> {
  const unique = [...new Set(ids.map((id) => id.trim()).filter(Boolean))];
  if (unique.length === 0) return [];

  const byId = new Map<string, ProductView>();
  for (let i = 0; i < unique.length; i += 50) {
    const chunk = unique.slice(i, i + 50);
    const params = new URLSearchParams({
      store: NOVA_STORE,
      ids: chunk.join(","),
    });
    const items = await apiGet<ApiProduct[]>(
      `products/batch?${params.toString()}`,
      undefined,
      signal
    );
    for (const item of items) {
      if (item?.id) {
        byId.set(item.id, mapProduct(item, categoriesById));
      }
    }
  }
  return unique
    .map((id) => byId.get(id))
    .filter((item): item is ProductView => Boolean(item));
}

/** Productos de la tienda (hasta 5 páginas) */
export async function fetchStoreProducts(
  categoriesById: CategoryMap = new Map()
): Promise<ProductView[]> {
  const products: ProductView[] = [];
  for (let page = 1; page <= 5; page += 1) {
    const result = await apiGet<ApiPage<ApiProduct>>(
      `products?store=${encodeURIComponent(NOVA_STORE)}&page=${page}&pageSize=100`
    );
    products.push(
      ...result.items.map((item) => mapProduct(item, categoriesById))
    );
    if (page >= result.totalPages || result.items.length === 0) break;
  }
  return products;
}

/** Catálogo completo */
export async function fetchCatalog(): Promise<{
  products: ProductView[];
  categories: CategoryView[];
}> {
  const categories = await fetchStoreCategories();
  const categoriesById = new Map(
    categories.map((category) => [
      category.apiId,
      { slug: category.slug, name: category.name },
    ])
  );
  const products = await fetchStoreProducts(categoriesById);
  return { products, categories };
}

/** Valoraciones y fidelidad de una cuenta pública por @handle */
export async function fetchSellerReviews(
  handle: string,
  options: {
    token?: string;
    page?: number;
    pageSize?: number;
    signal?: AbortSignal;
  } = {}
): Promise<ApiSellerReviewsPage | null> {
  const clean = handle.trim().replace(/^@+/, "");
  if (!clean) return null;
  const params = new URLSearchParams({
    store: NOVA_STORE,
    page: String(options.page ?? 1),
    pageSize: String(options.pageSize ?? 10),
  });
  try {
    return await apiGet<ApiSellerReviewsPage>(
      `sellers/public/${encodeURIComponent(clean)}/reviews?${params.toString()}`,
      options.token || undefined,
      options.signal
    );
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      return null;
    }
    throw error;
  }
}

export async function upsertSellerReview(
  handle: string,
  token: string,
  payload: { rating: number; comment?: string | null }
): Promise<ApiUpsertSellerReviewResponse> {
  const clean = handle.trim().replace(/^@+/, "");
  return apiSend<ApiUpsertSellerReviewResponse>(
    `sellers/public/${encodeURIComponent(clean)}/reviews`,
    {
      method: "POST",
      token,
      body: {
        rating: payload.rating,
        comment: payload.comment?.trim() || null,
        store: NOVA_STORE,
      },
    }
  );
}

export async function deleteMySellerReview(
  handle: string,
  token: string
): Promise<ApiDeleteSellerReviewResponse> {
  const clean = handle.trim().replace(/^@+/, "");
  return apiSend<ApiDeleteSellerReviewResponse>(
    `sellers/public/${encodeURIComponent(clean)}/reviews/me`,
    {
      method: "DELETE",
      token,
    }
  );
}

export async function deleteSellerReviewAsAdmin(
  reviewId: string,
  token: string
): Promise<ApiDeleteSellerReviewResponse> {
  return apiSend<ApiDeleteSellerReviewResponse>(
    `sellers/reviews/${encodeURIComponent(reviewId)}`,
    {
      method: "DELETE",
      token,
    }
  );
}

/** Lectura server-side para SEO / Open Graph de /producto/[slug] */
export async function fetchProductServerSide(
  slugOrId: string
): Promise<ProductView | null> {
  const clean = slugOrId.trim();
  if (!clean) return null;

  const base = getPowergyApiServerBase();
  const qs = `store=${encodeURIComponent(NOVA_STORE)}`;

  for (const url of [
    `${base}/api/products/${encodeURIComponent(clean)}?${qs}`,
    `${base}/api/products/by-id/${encodeURIComponent(clean)}?${qs}`,
  ]) {
    try {
      const res = await fetch(url, {
        headers: { Accept: "application/json" },
        next: { revalidate: 60 },
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok) {
        const raw = (await res.json()) as ApiProduct;
        return mapProduct(raw);
      }
    } catch {
      /* Respaldo silencioso */
    }
  }
  return null;
}
