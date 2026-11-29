import {
  NOVA_STORE,
  getPowergyApiServerBase,
  mapCategory,
  mapProduct,
  type ApiCatalogMeta,
  type ApiCategory,
  type ApiPage,
  type ApiProduct,
  type ApiPublicAffiliateShowcase,
  type ApiPublicSellerDirectoryItem,
  type ApiPublicSellerProfile,
  type CategoryView,
  type ProductQueryOptions,
  type ProductView,
} from "@/lib/powergy-api";

const SERVER_TIMEOUT_MS = 5000;
const DEFAULT_REVALIDATE = 120;

export async function fetchStoreCategoriesServer(
  revalidate = DEFAULT_REVALIDATE
): Promise<CategoryView[]> {
  const base = getPowergyApiServerBase();
  try {
    const res = await fetch(
      `${base}/api/categories?store=${encodeURIComponent(NOVA_STORE)}`,
      {
        headers: { Accept: "application/json" },
        next: { revalidate },
        signal: AbortSignal.timeout(SERVER_TIMEOUT_MS),
      }
    );
    if (!res.ok) return [];
    const raw = (await res.json()) as ApiCategory[];
    return raw.map(mapCategory);
  } catch {
    return [];
  }
}

export async function fetchCatalogMetaServer(
  revalidate = DEFAULT_REVALIDATE
): Promise<ApiCatalogMeta | null> {
  const base = getPowergyApiServerBase();
  try {
    const res = await fetch(
      `${base}/api/products/meta?store=${encodeURIComponent(NOVA_STORE)}`,
      {
        headers: { Accept: "application/json" },
        next: { revalidate },
        signal: AbortSignal.timeout(SERVER_TIMEOUT_MS),
      }
    );
    if (!res.ok) return null;
    return (await res.json()) as ApiCatalogMeta;
  } catch {
    return null;
  }
}

export async function fetchStoreProductsServer(
  opts: ProductQueryOptions = {},
  categories: CategoryView[] = [],
  revalidate = DEFAULT_REVALIDATE
): Promise<ApiPage<ProductView>> {
  const base = getPowergyApiServerBase();
  const params = new URLSearchParams({
    store: NOVA_STORE,
    page: String(opts.page ?? 1),
    pageSize: String(opts.pageSize ?? 12),
  });

  const cats = (opts.categories ?? []).map((c) => c.trim()).filter(Boolean);
  if (cats.length === 1) {
    params.set("category", cats[0]);
  } else if (cats.length > 1) {
    params.set("categories", cats.join(","));
  }
  if (opts.q?.trim()) params.set("q", opts.q.trim());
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

  const catMap = new Map(
    categories.map((c) => [c.apiId, { slug: c.slug, name: c.name }])
  );

  try {
    const res = await fetch(`${base}/api/products?${params.toString()}`, {
      headers: { Accept: "application/json" },
      next: { revalidate },
      signal: AbortSignal.timeout(SERVER_TIMEOUT_MS),
    });
    if (!res.ok) {
      return {
        items: [],
        page: opts.page ?? 1,
        pageSize: opts.pageSize ?? 12,
        totalItems: 0,
        totalPages: 0,
      };
    }
    const raw = (await res.json()) as ApiPage<ApiProduct>;
    return {
      ...raw,
      items: raw.items.map((item) => mapProduct(item, catMap)),
    };
  } catch {
    return {
      items: [],
      page: opts.page ?? 1,
      pageSize: opts.pageSize ?? 12,
      totalItems: 0,
      totalPages: 0,
    };
  }
}

export async function fetchPublicSellerProfileServer(
  handle: string,
  revalidate = 60
): Promise<ApiPublicSellerProfile | null> {
  const base = getPowergyApiServerBase();
  try {
    const res = await fetch(
      `${base}/api/sellers/public/${encodeURIComponent(handle.trim())}?store=${encodeURIComponent(NOVA_STORE)}`,
      {
        headers: { Accept: "application/json" },
        next: { revalidate },
        signal: AbortSignal.timeout(SERVER_TIMEOUT_MS),
      }
    );
    if (!res.ok) return null;
    return (await res.json()) as ApiPublicSellerProfile;
  } catch {
    return null;
  }
}

export async function fetchPublicAffiliateShowcaseServer(
  handle: string,
  categories: CategoryView[] = [],
  revalidate = 60
): Promise<{
  affiliate: ApiPublicSellerProfile;
  products: ProductView[];
} | null> {
  const base = getPowergyApiServerBase();
  const catMap = new Map(
    categories.map((c) => [c.apiId, { slug: c.slug, name: c.name }])
  );
  try {
    const res = await fetch(
      `${base}/api/affiliates/public/${encodeURIComponent(handle.trim())}?store=${encodeURIComponent(NOVA_STORE)}`,
      {
        headers: { Accept: "application/json" },
        next: { revalidate },
        signal: AbortSignal.timeout(SERVER_TIMEOUT_MS),
      }
    );
    if (!res.ok) return null;
    const raw = (await res.json()) as ApiPublicAffiliateShowcase;
    return {
      affiliate: raw.affiliate,
      products: raw.products.map((item) => mapProduct(item, catMap)),
    };
  } catch {
    return null;
  }
}

export async function fetchPublicSellersDirectoryServer(
  revalidate = 3600
): Promise<ApiPublicSellerDirectoryItem[]> {
  const base = getPowergyApiServerBase();
  try {
    const res = await fetch(
      `${base}/api/sellers/public?store=${encodeURIComponent(NOVA_STORE)}`,
      {
        headers: { Accept: "application/json" },
        next: { revalidate },
        signal: AbortSignal.timeout(SERVER_TIMEOUT_MS),
      }
    );
    if (!res.ok) return [];
    return (await res.json()) as ApiPublicSellerDirectoryItem[];
  } catch {
    return [];
  }
}

export async function fetchProductsByIdsServer(
  ids: string[],
  categories: CategoryView[] = [],
  revalidate = 60
): Promise<ProductView[]> {
  const unique = [...new Set(ids.map((id) => id.trim()).filter(Boolean))];
  if (unique.length === 0) return [];

  const base = getPowergyApiServerBase();
  const catMap = new Map(
    categories.map((c) => [c.apiId, { slug: c.slug, name: c.name }])
  );
  const byId = new Map<string, ProductView>();

  for (let i = 0; i < unique.length; i += 50) {
    const chunk = unique.slice(i, i + 50);
    const params = new URLSearchParams({
      store: NOVA_STORE,
      ids: chunk.join(","),
    });
    try {
      const res = await fetch(
        `${base}/api/products/batch?${params.toString()}`,
        {
          headers: { Accept: "application/json" },
          next: { revalidate },
          signal: AbortSignal.timeout(SERVER_TIMEOUT_MS),
        }
      );
      if (!res.ok) continue;
      const raw = (await res.json()) as ApiProduct[];
      for (const item of raw) {
        if (item?.id) {
          byId.set(item.id, mapProduct(item, catMap));
        }
      }
    } catch {
      /* Respaldo silencioso */
    }
  }

  return unique
    .map((id) => byId.get(id))
    .filter((item): item is ProductView => Boolean(item));
}
