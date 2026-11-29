import type { Metadata } from "next";
import { headers } from "next/headers";
import { StoreApp } from "@/components/StoreApp";
import { formatPriceLabel } from "@/lib/format";
import { getRequestOrigin } from "@/lib/order-preview-server";
import { fetchProductServerSide } from "@/lib/powergy-api";
import { buildSharePreviewImagePath } from "@/lib/share";

export const dynamic = "force-dynamic";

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
    fetchProductServerSide(cleanSlug),
    headers(),
  ]);
  const origin = getRequestOrigin(hdrs);

  if (!product) {
    return {
      title: "Producto | NOVA MODA",
      description: "Descubre ropa y accesorios en NOVA MODA.",
    };
  }

  const priceText = formatPriceLabel(product.price);
  const description =
    product.description?.trim().slice(0, 155) ||
    `${product.name} (${priceText}) disponible en NOVA MODA. Compra online y confirma por WhatsApp.`;
  const canonicalPath = `/producto/${encodeURIComponent(product.slug || product.id)}`;
  const ogImagePath = buildSharePreviewImagePath({
    product: product.slug || product.id,
  });
  const ogImageUrl = origin ? `${origin}${ogImagePath}` : ogImagePath;
  const fullUrl = origin ? `${origin}${canonicalPath}` : canonicalPath;

  return {
    title: `${product.name} · ${product.categoryName} | NOVA MODA`,
    description,
    alternates: { canonical: canonicalPath },
    openGraph: {
      type: "website",
      siteName: "NOVA MODA",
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
  const initialProduct = await fetchProductServerSide(cleanSlug);

  const productJsonLd = initialProduct
    ? {
        "@context": "https://schema.org",
        "@type": "Product",
        name: initialProduct.name,
        description: initialProduct.description || initialProduct.name,
        image: initialProduct.image ? [initialProduct.image] : undefined,
        sku: initialProduct.id,
        category: initialProduct.categoryName,
        ...(initialProduct.brand
          ? { brand: { "@type": "Brand", name: initialProduct.brand } }
          : {}),
        ...(initialProduct.price > 0
          ? {
              offers: {
                "@type": "Offer",
                priceCurrency: "USD",
                price: initialProduct.price.toFixed(2),
                availability: "https://schema.org/InStock",
              },
            }
          : {}),
      }
    : null;

  return (
    <>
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
