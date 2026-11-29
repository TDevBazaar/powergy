import type { Metadata } from "next";
import { headers } from "next/headers";
import { StoreApp, type InitialSellerBundle } from "@/components/StoreApp";
import { formatPriceLabel } from "@/lib/format";
import { getRequestOrigin } from "@/lib/order-preview-server";
import {
  fetchProductsByIdsServer,
  fetchPublicAffiliateShowcaseServer,
  fetchPublicSellerProfileServer,
  fetchStoreCategoriesServer,
  fetchStoreProductsServer,
} from "@/lib/powergy-server";
import { normalizeHandle } from "@/lib/referral";
import {
  buildBreadcrumbJsonLd,
  buildCollectionJsonLd,
  buildSellerJsonLd,
} from "@/lib/seo";
import {
  buildSellerPublicationPath,
  buildSharePreviewImagePath,
  cleanPublicationTitle,
  parseSelectedProductIds,
} from "@/lib/share";
import { novaSiteConfig } from "@/lib/site";

export const dynamic = "force-dynamic";

interface SellerPageProps {
  params: Promise<{ handle: string }>;
  searchParams: Promise<{
    sel?: string | string[];
    productos?: string | string[];
    titulo?: string | string[];
    tab?: string | string[];
    aff?: string | string[];
  }>;
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function firstParam(raw?: string | string[]): string {
  if (typeof raw === "string") return raw;
  if (Array.isArray(raw)) return raw[0] ?? "";
  return "";
}

export async function generateMetadata({
  params,
  searchParams,
}: SellerPageProps): Promise<Metadata> {
  const [{ handle }, sp, hdrs] = await Promise.all([
    params,
    searchParams,
    headers(),
  ]);
  const origin = getRequestOrigin(hdrs) || novaSiteConfig.siteUrl;
  const cleanHandle = safeDecode(handle).trim().replace(/^@+/, "");
  const selectedIds = parseSelectedProductIds(sp.sel ?? sp.productos);
  const customTitle = cleanPublicationTitle(sp.titulo);
  const tabParam =
    firstParam(sp.tab) === "afiliados" ? "afiliados" : "publicados";
  const affParam = normalizeHandle(firstParam(sp.aff));

  const isSelection = selectedIds.length > 0;
  const isAffiliateView = !isSelection && tabParam === "afiliados";

  const [seller, selectedProducts] = await Promise.all([
    fetchPublicSellerProfileServer(cleanHandle, 60),
    isSelection
      ? fetchProductsByIdsServer(selectedIds, [], 60)
      : Promise.resolve([]),
  ]);

  if (!seller && !isSelection) {
    return {
      title: `Vendedor @${cleanHandle}`,
      robots: { index: false, follow: true },
    };
  }

  const resolvedHandle = seller?.handle || cleanHandle;
  const sellerDisplayName = seller?.displayName || `@${resolvedHandle}`;

  const sharePath = buildSellerPublicationPath(resolvedHandle, {
    productIds: isSelection ? selectedIds : undefined,
    title: isSelection ? customTitle : undefined,
    tab: isAffiliateView ? "afiliados" : "publicados",
    affiliateHandle: affParam,
  });

  const ogImagePath = buildSharePreviewImagePath({
    handle: resolvedHandle,
    productIds: isSelection ? selectedIds : undefined,
    title: isSelection ? customTitle : undefined,
    tab: isAffiliateView ? "afiliados" : "publicados",
  });
  const ogImageUrl = `${origin}${ogImagePath}`;
  const fullUrl = `${origin}${sharePath}`;

  let title = `${sellerDisplayName} (@${resolvedHandle}) · Ropa en La Habana`;
  let description =
    seller?.bio?.replace(/\s+/g, " ").trim() ||
    `Explora los ${seller?.activeProductCount ?? 0} productos de ropa y accesorios de ${sellerDisplayName} (@${resolvedHandle}) en ${novaSiteConfig.name}, La Habana, Cuba.`;

  if (isSelection) {
    title = customTitle
      ? `${customTitle} · ${sellerDisplayName}`
      : `Selección de ${sellerDisplayName} (${selectedProducts.length || selectedIds.length} productos)`;
    description =
      selectedProducts.length > 0
        ? `${selectedProducts
            .slice(0, 4)
            .map((p) => `${p.name} (${formatPriceLabel(p.price)})`)
            .join(" · ")}${
            selectedProducts.length > 4
              ? ` y ${selectedProducts.length - 4} más`
              : ""
          }`
        : `Publicación seleccionada por ${sellerDisplayName} (@${resolvedHandle}) en ${novaSiteConfig.name}.`;
  } else if (isAffiliateView) {
    title = `Recomendados de ${sellerDisplayName} (@${resolvedHandle})`;
    description = `Prendas y accesorios recomendados por ${sellerDisplayName} (@${resolvedHandle}) en ${novaSiteConfig.name}, La Habana, Cuba.`;
  }

  const basePath = `/vendedor/${encodeURIComponent(resolvedHandle)}`;

  return {
    title,
    description,
    alternates:
      isSelection || isAffiliateView ? undefined : { canonical: basePath },
    robots:
      isSelection || isAffiliateView
        ? { index: false, follow: true }
        : undefined,
    openGraph: {
      type: "website",
      locale: novaSiteConfig.locale,
      siteName: novaSiteConfig.name,
      title,
      description,
      url: fullUrl,
      images: [
        {
          url: ogImageUrl,
          width: 800,
          height: 420,
          type: "image/jpeg",
          alt: title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [ogImageUrl],
    },
  };
}

export default async function SellerRoutePage({
  params,
  searchParams,
}: SellerPageProps) {
  const [{ handle }, sp] = await Promise.all([params, searchParams]);
  const cleanHandle = safeDecode(handle).trim().replace(/^@+/, "");

  const [seller, categories] = await Promise.all([
    fetchPublicSellerProfileServer(cleanHandle, 60),
    fetchStoreCategoriesServer(),
  ]);

  let initialSellerBundle: InitialSellerBundle | null = null;
  if (seller) {
    const selectedIds = parseSelectedProductIds(sp.sel ?? sp.productos);
    const selectionTitle = cleanPublicationTitle(sp.titulo);
    const selectionAffiliateHandle = normalizeHandle(firstParam(sp.aff));

    const [productsPage, affiliateShowcase, selectedProducts] =
      await Promise.all([
        fetchStoreProductsServer(
          {
            ownerHandle: seller.handle,
            sort: "recientes",
            page: 1,
            pageSize: 60,
          },
          categories,
          60
        ),
        fetchPublicAffiliateShowcaseServer(seller.handle, categories, 60),
        selectedIds.length > 0
          ? fetchProductsByIdsServer(selectedIds, categories, 60)
          : Promise.resolve([]),
      ]);

    initialSellerBundle = {
      handle: seller.handle,
      seller,
      products: productsPage.items,
      affiliatedShowcase: affiliateShowcase?.products ?? [],
      selectedIds,
      selectedPublicationProducts:
        selectedIds.length > 0 ? selectedProducts : null,
      selectionTitle,
      selectionAffiliateHandle,
    };
  }

  const canonicalPath = seller
    ? `/vendedor/${encodeURIComponent(seller.handle)}`
    : null;
  const breadcrumbJsonLd =
    seller && canonicalPath
      ? buildBreadcrumbJsonLd([
          { name: "Inicio", href: "/" },
          { name: "Catálogo", href: "/catalogo" },
          { name: seller.displayName, href: canonicalPath },
        ])
      : null;
  const sellerJsonLd =
    seller && canonicalPath ? buildSellerJsonLd(seller, canonicalPath) : null;
  const collectionJsonLd =
    seller && canonicalPath && initialSellerBundle
      ? buildCollectionJsonLd({
          name: `Productos de ${seller.displayName} | ${novaSiteConfig.name}`,
          description:
            seller.bio?.trim() ||
            `Catálogo de ${seller.displayName} en ${novaSiteConfig.name}, La Habana, Cuba.`,
          path: canonicalPath,
          products:
            initialSellerBundle.selectedPublicationProducts ??
            initialSellerBundle.products,
        })
      : null;

  return (
    <>
      {breadcrumbJsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
        />
      )}
      {sellerJsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(sellerJsonLd) }}
        />
      )}
      {collectionJsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(collectionJsonLd) }}
        />
      )}
      <StoreApp initialSellerBundle={initialSellerBundle} />
    </>
  );
}
