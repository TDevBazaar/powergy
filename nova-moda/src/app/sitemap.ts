import type { MetadataRoute } from "next";
import {
  fetchPublicSellersDirectoryServer,
  fetchStoreCategoriesServer,
  fetchStoreProductsServer,
} from "@/lib/powergy-server";
import type { CategoryView } from "@/lib/powergy-api";
import { novaSiteConfig } from "@/lib/site";

export const revalidate = 3600;

async function fetchActiveProductEntries(
  categories: CategoryView[]
): Promise<MetadataRoute.Sitemap> {
  const entries: MetadataRoute.Sitemap = [];
  const now = new Date();

  try {
    for (let page = 1; page <= 3; page += 1) {
      const res = await fetchStoreProductsServer(
        { page, pageSize: 100, sort: "recientes" },
        categories,
        3600
      );
      for (const p of res.items) {
        const slugOrId = p.slug || p.id;
        if (!slugOrId) continue;
        entries.push({
          url: `${novaSiteConfig.siteUrl}/producto/${encodeURIComponent(slugOrId)}`,
          lastModified: p.bumpedAt ? new Date(p.bumpedAt) : now,
          changeFrequency: "weekly",
          priority: 0.8,
        });
      }
      if (page >= res.totalPages || res.items.length === 0) break;
    }
  } catch {
    /* Respaldo silencioso: nunca romper sitemap.xml si el API no responde */
  }

  return entries;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = novaSiteConfig.siteUrl;
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: `${siteUrl}/`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 1.0,
    },
    {
      url: `${siteUrl}/catalogo`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.95,
    },
    {
      url: `${siteUrl}/contacto`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.6,
    },
  ];

  const [categories, sellers] = await Promise.all([
    fetchStoreCategoriesServer(3600),
    fetchPublicSellersDirectoryServer(3600),
  ]);

  const activeCategories = categories.filter((c) => c.isActive);
  const categoryRoutes: MetadataRoute.Sitemap = activeCategories.map((c) => ({
    url: `${siteUrl}/categoria/${encodeURIComponent(c.slug)}`,
    lastModified: now,
    changeFrequency: "daily",
    priority: 0.85,
  }));

  const sellerRoutes: MetadataRoute.Sitemap = sellers.map((s) => ({
    url: `${siteUrl}/vendedor/${encodeURIComponent(s.handle)}`,
    lastModified: s.lastActivityAt ? new Date(s.lastActivityAt) : now,
    changeFrequency: "daily",
    priority: 0.8,
  }));

  const productRoutes = await fetchActiveProductEntries(activeCategories);

  return [
    ...staticRoutes,
    ...categoryRoutes,
    ...sellerRoutes,
    ...productRoutes,
  ];
}
