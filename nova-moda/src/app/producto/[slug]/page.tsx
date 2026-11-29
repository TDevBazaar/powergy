import { cache } from "react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { StoreApp } from "@/components/StoreApp";
import { formatPriceLabel } from "@/lib/format";
import { getRequestOrigin } from "@/lib/order-preview-server";
import { fetchProductServerSide } from "@/lib/powergy-api";
import { buildBreadcrumbJsonLd, buildProductJsonLd } from "@/lib/seo";
import { buildSharePreviewImagePath } from "@/lib/share";
import { novaSiteConfig } from "@/lib/site";

export const dynamic = "force-dynamic";

const getProduct = cache((slug: string) => fetchProductServerSide(slug));

interface ProductPageProps {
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
}: ProductPageProps): Promise<Metadata> {
  const { slug } = await params;
  const cleanSlug = safeDecode(slug);
  const [product, hdrs] = await Promise.all([
    getProduct(cleanSlug),
    headers(),
  ]);
  const origin = getRequestOrigin(hdrs) || novaSiteConfig.siteUrl;

  if (!product) {
    return {
      title: "Producto no encontrado",
      description: `Descubre ropa y accesorios en ${novaSiteConfig.name}, La Habana, Cuba.`,
      robots: { index: false, follow: true },
    };
  }

  const priceText = formatPriceLabel(product.price);
  const description =
    product.description?.replace(/\s+/g, " ").trim().slice(0, 155) ||
    `${product.name} (${priceText}) disponible en ${novaSiteConfig.name}, tienda de ropa en La Habana, Cuba. Compra online y confirma por WhatsApp.`;
  const canonicalPath = `/producto/${encodeURIComponent(product.slug || product.id)}`;
  const ogImagePath = buildSharePreviewImagePath({
    product: product.slug || product.id,
  });
  const ogImageUrl = `${origin}${ogImagePath}`;
  const fullUrl = `${origin}${canonicalPath}`;

  return {
    title: `${product.name} · ${product.categoryName}`,
    description,
    keywords: [
      product.name,
      `${product.name} Cuba`,
      `${product.name} La Habana`,
      product.categoryName,
      `${product.categoryName} Cuba`,
      ...(product.brand ? [`${product.brand} Cuba`] : []),
      novaSiteConfig.name,
    ],
    alternates: { canonical: canonicalPath },
    openGraph: {
      type: "website",
      locale: novaSiteConfig.locale,
      siteName: novaSiteConfig.name,
      title: `${product.name} · ${priceText}`,
      description,
      url: fullUrl,
      images: [
        {
          url: ogImageUrl,
          width: 800,
          height: 420,
          type: "image/jpeg",
          alt: `${product.name} · ${priceText}`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `${product.name} · ${priceText}`,
      description,
      images: [ogImageUrl],
    },
  };
}

export default async function ProductDetailRoutePage({
  params,
}: ProductPageProps) {
  const { slug } = await params;
  const cleanSlug = safeDecode(slug);
  const initialProduct = await getProduct(cleanSlug);

  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: "Inicio", href: "/" },
    { name: "Catálogo", href: "/catalogo" },
    ...(initialProduct
      ? [
          {
            name: initialProduct.categoryName,
            href: `/categoria/${encodeURIComponent(initialProduct.category)}`,
          },
          {
            name: initialProduct.name,
            href: `/producto/${encodeURIComponent(initialProduct.slug || initialProduct.id)}`,
          },
        ]
      : []),
  ]);

  const productJsonLd = initialProduct
    ? buildProductJsonLd(initialProduct)
    : null;

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      {productJsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(productJsonLd) }}
        />
      )}
      <StoreApp initialProduct={initialProduct} />
    </>
  );
}
