import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { StoreApp } from "@/components/StoreApp";
import { novaSiteConfig } from "@/lib/site";

interface CatchAllProps {
  params: Promise<{ slug: string[] }>;
}

const VALID_SPA_ROOTS = new Set([
  "catalogo",
  "contacto",
  "admin",
  "carrito",
  "pedido",
  "favoritos",
  "buscar",
]);

const NOINDEX_SEGMENTS = new Set([
  "admin",
  "carrito",
  "pedido",
  "favoritos",
  "buscar",
]);

function isValidCatchAllSlug(slug?: string[]): boolean {
  if (!slug || slug.length !== 1) return false;
  return VALID_SPA_ROOTS.has(slug[0].toLowerCase());
}

export async function generateMetadata({
  params,
}: CatchAllProps): Promise<Metadata> {
  const { slug } = await params;
  if (!isValidCatchAllSlug(slug)) {
    return {
      title: "Página no encontrada",
      robots: { index: false, follow: false },
    };
  }

  const first = slug[0].toLowerCase();

  if (first === "catalogo") {
    const title = "Catálogo de Ropa y Accesorios en La Habana, Cuba";
    const description =
      "Explora todo el catálogo de NOVA MODA en La Habana, Cuba: ropa de mujer, hombre, calzado y accesorios actualizados a diario con pedidos por WhatsApp.";
    return {
      title,
      description,
      keywords: [
        "catálogo de ropa Cuba",
        "comprar ropa online La Habana",
        "ropa mujer y hombre Cuba",
        "calzado y accesorios La Habana",
        "NOVA MODA catálogo",
      ],
      alternates: { canonical: "/catalogo" },
      openGraph: {
        type: "website",
        locale: novaSiteConfig.locale,
        siteName: novaSiteConfig.name,
        title: `${title} | ${novaSiteConfig.name}`,
        description,
        url: `${novaSiteConfig.siteUrl}/catalogo`,
        images: [
          {
            url: `${novaSiteConfig.siteUrl}/opengraph-image`,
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
        images: [`${novaSiteConfig.siteUrl}/opengraph-image`],
      },
    };
  }

  if (first === "contacto") {
    const title = "Contacto y Pedidos por WhatsApp en La Habana";
    const description =
      "Contacta con NOVA MODA en La Habana, Cuba. Horarios de atención, envíos y pedidos directos por WhatsApp.";
    return {
      title,
      description,
      alternates: { canonical: "/contacto" },
      openGraph: {
        type: "website",
        locale: novaSiteConfig.locale,
        siteName: novaSiteConfig.name,
        title: `${title} | ${novaSiteConfig.name}`,
        description,
        url: `${novaSiteConfig.siteUrl}/contacto`,
        images: [
          {
            url: `${novaSiteConfig.siteUrl}/opengraph-image`,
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
        images: [`${novaSiteConfig.siteUrl}/opengraph-image`],
      },
    };
  }

  if (NOINDEX_SEGMENTS.has(first)) {
    const labelMap: Record<string, string> = {
      admin: "Panel de Administración",
      carrito: "Mi Carrito",
      pedido: "Confirmar Pedido",
      favoritos: "Mis Favoritos",
      buscar: "Buscar Prendas",
    };
    return {
      title: labelMap[first] ?? "NOVA MODA",
      robots: { index: false, follow: false },
    };
  }

  return {};
}

export default async function CatchAllPage({ params }: CatchAllProps) {
  const { slug } = await params;
  if (!isValidCatchAllSlug(slug)) {
    notFound();
  }
  return <StoreApp />;
}
