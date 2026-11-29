import type { MetadataRoute } from "next";
import type { CategoryView } from "@/lib/powergy-api";
import {
  fetchPublicSellersDirectoryServer,
  fetchStoreCategoriesServer,
  fetchStoreProductsServer,
} from "@/lib/powergy-server";
import { novaSiteConfig } from "@/lib/site";

export const revalidate = 3600;

const MAX_PRODUCT_PAGES = 10;
const STATIC_PAGE_LASTMOD = new Date("2026-11-29T00:00:00.000Z");

function safeDate(raw?: string | null, fallback: Date = STATIC_PAGE_LASTMOD): Date {
  if (!raw) return fallback;
  const parsed = new Date(raw);
  return Number.isFinite(parsed.getTime()) ? parsed : fallback;
}

function dedupeEntries(
  entries: MetadataRoute.Sitemap
): MetadataRoute.Sitemap {
  const seen = new Set<string>();
  const unique: MetadataRoute.Sitemap = [];
  for (const entry of entries) {
    if (!entry.url || seen.has(entry.url)) continue;
    seen.add(entry.url);
    unique.push(entry);
  }
  return unique;
}

async function fetchActiveProductEntries(
  categories: CategoryView[]
): Promise<{ entries: MetadataRoute.Sitemap; latestDate: Date }> {
  const entries: MetadataRoute.Sitemap = [];
  let latestDate = STATIC_PAGE_LASTMOD;

  try {
    for (let page = 1; page <= MAX_PRODUCT_PAGES; page += 1) {
      const res = await fetchStoreProductsServer(
        { page, pageSize: 100, sort: "recientes" },
        categories,
        3600
      );
      for (const p of res.items) {
        const slugOrId = (p.slug || p.id || "").trim();
        if (!slugOrId) continue;
        const lastMod = safeDate(p.bumpedAt, STATIC_PAGE_LASTMOD);
        if (lastMod.getTime() > latestDate.getTime()) {
          latestDate = lastMod;
        }
        entries.push({
          url: `${novaSiteConfig.siteUrl}/producto/${encodeURIComponent(slugOrId)}`,
          lastModified: lastMod,
          changeFrequency: "weekly",
          priority: 0.8,
        });
      }
      if (page >= res.totalPages || res.items.length === 0) break;
    }
  } catch {
    /* Respaldo silencioso: nunca devolver 500 en sitemap.xml si el API no responde */
  }

  return { entries, latestDate };
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = novaSiteConfig.siteUrl;

  const [categories, sellers] = await Promise.all([
    fetchStoreCategoriesServer(3600),
    fetchPublicSellersDirectoryServer(3600),
  ]);

  const activeCategories = categories.filter(
    (c) => c.isActive && Boolean(c.slug?.trim())
  );

  const { entries: productRoutes, latestDate } =
    await fetchActiveProductEntries(activeCategories);

  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: siteUrl,
      lastModified: latestDate,
      changeFrequency: "daily",
      priority: 1.0,
    },
    {
      url: `${siteUrl}/catalogo`,
      lastModified: latestDate,
      changeFrequency: "daily",
      priority: 0.95,
    },
    {
      url: `${siteUrl}/contacto`,
      lastModified: STATIC_PAGE_LASTMOD,
      changeFrequency: "monthly",
      priority: 0.6,
    },
  ];

  const categoryRoutes: MetadataRoute.Sitemap = activeCategories.map((c) => ({
    url: `${siteUrl}/categoria/${encodeURIComponent(c.slug.trim())}`,
    lastModified: latestDate,
    changeFrequency: "daily",
    priority: 0.85,
  }));

  const sellerRoutes: MetadataRoute.Sitemap = sellers
    .filter((s) => Boolean(s.handle?.trim()) && (s.activeProductCount ?? 0) > 0)
    .map((s) => ({
      url: `${siteUrl}/vendedor/${encodeURIComponent(s.handle.trim())}`,
      lastModified: safeDate(s.lastActivityAt, latestDate),
      changeFrequency: "daily",
      priority: 0.8,
    }));

  return dedupeEntries([
    ...staticRoutes,
    ...categoryRoutes,
    ...sellerRoutes,
    ...productRoutes,
  ]);
}
