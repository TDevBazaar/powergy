import type { MetadataRoute } from "next";
import {
  fetchPublicSellersDirectoryServer,
  fetchStoreCategoriesServer,
  fetchStoreProductsServer,
} from "@/lib/powergy-server";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = (
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : "https://novamoda.vercel.app")
  ).replace(/\/+$/, "");

  const now = new Date();
  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${siteUrl}/`, lastModified: now, changeFrequency: "daily", priority: 1.0 },
    { url: `${siteUrl}/catalogo`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${siteUrl}/contacto`, lastModified: now, changeFrequency: "monthly", priority: 0.6 },
  ];

  const [categories, sellers] = await Promise.all([
    fetchStoreCategoriesServer(3600),
    fetchPublicSellersDirectoryServer(3600),
  ]);

  const categoryRoutes: MetadataRoute.Sitemap = categories
    .filter((c) => c.isActive)
    .map((c) => ({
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

  const productsPage = await fetchStoreProductsServer(
    { page: 1, pageSize: 100, sort: "recientes" },
    categories,
    3600
  );

  const productRoutes: MetadataRoute.Sitemap = productsPage.items.map((p) => ({
    url: `${siteUrl}/producto/${encodeURIComponent(p.slug || p.id)}`,
    lastModified: p.bumpedAt ? new Date(p.bumpedAt) : now,
    changeFrequency: "weekly",
    priority: 0.8,
  }));

  return [...staticRoutes, ...categoryRoutes, ...sellerRoutes, ...productRoutes];
}
