import type { ApiPublicSellerProfile, ProductView } from "@/lib/powergy-api";
import { novaSiteConfig } from "@/lib/site";

const STORE_ID = `${novaSiteConfig.siteUrl}/#store`;
const WEBSITE_ID = `${novaSiteConfig.siteUrl}/#website`;

export function buildClothingStoreJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": ["ClothingStore", "LocalBusiness"],
    "@id": STORE_ID,
    name: novaSiteConfig.name,
    url: novaSiteConfig.siteUrl,
    logo: {
      "@type": "ImageObject",
      url: `${novaSiteConfig.siteUrl}${novaSiteConfig.logoPng}`,
      width: 512,
      height: 512,
    },
    image: `${novaSiteConfig.siteUrl}/opengraph-image`,
    description: novaSiteConfig.description,
    telephone: `+${novaSiteConfig.contact.whatsappNumber}`,
    priceRange: "$$",
    currenciesAccepted: "USD, CUP",
    address: {
      "@type": "PostalAddress",
      addressLocality: novaSiteConfig.contact.addressLocality,
      addressRegion: novaSiteConfig.contact.addressRegion,
      addressCountry: novaSiteConfig.contact.addressCountry,
    },
    areaServed: [
      { "@type": "City", name: "La Habana" },
      { "@type": "Country", name: "Cuba" },
    ],
    knowsAbout: [
      "Tienda de ropa en Cuba",
      "Tienda de ropa en La Habana",
      "Ropa para mujer en Cuba",
      "Ropa para hombre en La Habana",
      "Calzado y accesorios en Cuba",
      "Moda online con pedidos por WhatsApp en La Habana",
    ],
    contactPoint: [
      {
        "@type": "ContactPoint",
        telephone: `+${novaSiteConfig.contact.whatsappNumber}`,
        contactType: "customer service",
        availableLanguage: ["Spanish"],
        areaServed: "CU",
      },
    ],
    openingHoursSpecification: [
      {
        "@type": "OpeningHoursSpecification",
        dayOfWeek: [
          "Monday",
          "Tuesday",
          "Wednesday",
          "Thursday",
          "Friday",
          "Saturday",
        ],
        opens: "09:00",
        closes: "20:00",
      },
    ],
  };
}

export function buildWebSiteJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": WEBSITE_ID,
    name: `${novaSiteConfig.name} — ${novaSiteConfig.tagline}`,
    url: novaSiteConfig.siteUrl,
    inLanguage: novaSiteConfig.language,
    publisher: { "@id": STORE_ID },
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${novaSiteConfig.siteUrl}/catalogo?q={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };
}

export function buildBreadcrumbJsonLd(
  items: { name: string; href: string }[]
) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: item.name,
      item: `${novaSiteConfig.siteUrl}${item.href}`,
    })),
  };
}

export function buildCollectionJsonLd({
  name,
  description,
  path,
  products,
}: {
  name: string;
  description: string;
  path: string;
  products: ProductView[];
}) {
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name,
    description,
    url: `${novaSiteConfig.siteUrl}${path}`,
    inLanguage: novaSiteConfig.language,
    isPartOf: { "@id": WEBSITE_ID },
    ...(products.length > 0
      ? {
          mainEntity: {
            "@type": "ItemList",
            numberOfItems: products.length,
            itemListElement: products.slice(0, 24).map((product, index) => ({
              "@type": "ListItem",
              position: index + 1,
              url: `${novaSiteConfig.siteUrl}/producto/${encodeURIComponent(product.slug || product.id)}`,
              name: product.name,
              ...(product.image ? { image: product.image } : {}),
            })),
          },
        }
      : {}),
  };
}

export function buildProductJsonLd(product: ProductView) {
  const url = `${novaSiteConfig.siteUrl}/producto/${encodeURIComponent(product.slug || product.id)}`;
  const sellerObj = product.owner?.handle
    ? {
        "@type": "Organization",
        name: product.owner.displayName,
        url: `${novaSiteConfig.siteUrl}/vendedor/${encodeURIComponent(product.owner.handle)}`,
      }
    : {
        "@type": "ClothingStore",
        "@id": STORE_ID,
        name: novaSiteConfig.name,
        url: novaSiteConfig.siteUrl,
      };

  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description:
      product.description?.trim() ||
      `${product.name} disponible en ${novaSiteConfig.name}, tienda de ropa y accesorios en La Habana, Cuba.`,
    sku: product.id,
    url,
    category: product.categoryName,
    ...(product.image ? { image: [product.image] } : {}),
    ...(product.brand
      ? { brand: { "@type": "Brand", name: product.brand } }
      : {}),
    ...(product.price > 0
      ? {
          offers: {
            "@type": "Offer",
            priceCurrency: "USD",
            price: product.price.toFixed(2),
            availability: "https://schema.org/InStock",
            itemCondition: "https://schema.org/NewCondition",
            url,
            seller: sellerObj,
            areaServed: [
              { "@type": "City", name: "La Habana" },
              { "@type": "Country", name: "Cuba" },
            ],
          },
        }
      : {}),
  };
}

export function buildSellerJsonLd(
  seller: ApiPublicSellerProfile,
  path: string
) {
  const url = `${novaSiteConfig.siteUrl}${path}`;
  return {
    "@context": "https://schema.org",
    "@type": "Store",
    name: `${seller.displayName} — ${novaSiteConfig.name}`,
    url,
    description:
      seller.bio?.trim() ||
      `Catálogo de ropa y accesorios de ${seller.displayName} en ${novaSiteConfig.name}, La Habana, Cuba.`,
    ...(seller.avatarUrl ? { image: seller.avatarUrl } : {}),
    areaServed: [
      { "@type": "City", name: "La Habana" },
      { "@type": "Country", name: "Cuba" },
    ],
    ...(seller.reputation && seller.reputation.reviewCount > 0
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: seller.reputation.averageRating.toFixed(1),
            reviewCount: seller.reputation.reviewCount,
            bestRating: "5",
            worstRating: "1",
          },
        }
      : {}),
  };
}
