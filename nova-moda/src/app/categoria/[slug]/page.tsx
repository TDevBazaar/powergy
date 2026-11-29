import type { Metadata } from "next";
import { headers } from "next/headers";
import { StoreApp } from "@/components/StoreApp";
import { getRequestOrigin } from "@/lib/order-preview-server";
import {
  fetchStoreCategoriesServer,
  fetchStoreProductsServer,
} from "@/lib/powergy-server";
import { buildBreadcrumbJsonLd, buildCollectionJsonLd } from "@/lib/seo";
import { novaSiteConfig } from "@/lib/site";

export const dynamic = "force-dynamic";

interface CategoryPageProps {
  params: Promise<{ slug: string }>;
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export async function generateMetadata({
  params,
}: CategoryPageProps): Promise<Metadata> {
  const [{ slug }, categories, hdrs] = await Promise.all([
    params,
    fetchStoreCategoriesServer(),
    headers(),
  ]);
  const cleanSlug = safeDecode(slug).trim().toLowerCase();
  const category = categories.find(
    (c) => c.isActive && c.slug.toLowerCase() === cleanSlug
  );
  const origin = getRequestOrigin(hdrs) || novaSiteConfig.siteUrl;

  if (!category) {
    return {
      title: "Categoría no encontrada",
      description: `Explora ropa y accesorios en ${novaSiteConfig.name}, La Habana, Cuba.`,
      robots: { index: false, follow: true },
    };
  }

  const name = category.name;
  const canonicalPath = `/categoria/${encodeURIComponent(category.slug)}`;
  const fullUrl = `${origin}${canonicalPath}`;
  const title = `${name} en La Habana, Cuba`;
  const description = `Compra ${name.toLowerCase()} en La Habana, Cuba con ${novaSiteConfig.name}. Prendas y accesorios actualizados a diario con pedido rápido por WhatsApp.`;

  return {
    title,
    description,
    keywords: [
      `${name} Cuba`,
      `${name} La Habana`,
      `comprar ${name.toLowerCase()} en Cuba`,
      `ropa ${name.toLowerCase()} La Habana`,
      `${novaSiteConfig.name} ${name.toLowerCase()}`,
    ],
    alternates: { canonical: canonicalPath },
    openGraph: {
      type: "website",
      locale: novaSiteConfig.locale,
      siteName: novaSiteConfig.name,
      title: `${title} | ${novaSiteConfig.name}`,
      description,
      url: fullUrl,
      images: [
        {
          url: `${origin}/opengraph-image`,
          width: 1200,
          height: 630,
          type: "image/png",
          alt: `${title} | ${novaSiteConfig.name}`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `${title} | ${novaSiteConfig.name}`,
      description,
      images: [`${origin}/opengraph-image`],
    },
  };
}

export default async function CategoryRoutePage({ params }: CategoryPageProps) {
  const [{ slug }, categories] = await Promise.all([
    params,
    fetchStoreCategoriesServer(),
  ]);
  const cleanSlug = safeDecode(slug).trim().toLowerCase();
  const category = categories.find(
    (c) => c.isActive && c.slug.toLowerCase() === cleanSlug
  );

  if (!category) {
    return <StoreApp />;
  }

  const initialPage = await fetchStoreProductsServer(
    { categories: [category.slug], page: 1, pageSize: 20, sort: "recientes" },
    categories,
    120
  );

  const canonicalPath = `/categoria/${encodeURIComponent(category.slug)}`;
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: "Inicio", href: "/" },
    { name: "Catálogo", href: "/catalogo" },
    { name: category.name, href: canonicalPath },
  ]);
  const collectionJsonLd = buildCollectionJsonLd({
    name: `${category.name} en La Habana, Cuba | ${novaSiteConfig.name}`,
    description: `Catálogo de ${category.name.toLowerCase()} en ${novaSiteConfig.name}, La Habana, Cuba.`,
    path: canonicalPath,
    products: initialPage.items,
  });

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(collectionJsonLd) }}
      />
      <StoreApp />
    </>
  );
}
