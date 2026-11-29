import { novaSiteConfig } from "@/lib/site";

export const revalidate = 3600;

export function GET() {
  const base = novaSiteConfig.siteUrl;
  const hostname = new URL(base).hostname;

  const manifest = {
    specVersion: "1.0",
    host: {
      displayName: `${novaSiteConfig.name} — Tienda de Ropa en La Habana, Cuba`,
      identifier: `did:web:${hostname}`,
      documentationUrl: `${base}/llms.txt`,
      logoUrl: `${base}${novaSiteConfig.logoPng}`,
    },
    entries: [
      {
        identifier: `urn:air:${hostname}:llms-guide:docs`,
        displayName: `Guía de catálogo ${novaSiteConfig.name} (llms.txt)`,
        type: "text/markdown",
        url: `${base}/llms.txt`,
        description:
          "Documentación estructurada del catálogo de ropa, calzado y accesorios de NOVA MODA en La Habana, Cuba, con enlaces a categorías y pedidos por WhatsApp.",
        tags: ["moda", "ropa", "accesorios", "cuba", "la-habana", "catalogo"],
        representativeQueries: [
          "ver catálogo de ropa en NOVA MODA La Habana",
          "comprar ropa y accesorios en Cuba por WhatsApp",
          "explorar categorías de moda disponibles en NOVA MODA",
        ],
      },
      {
        identifier: `urn:air:${hostname}:product-sitemap:xml`,
        displayName: `Mapa de productos y categorías ${novaSiteConfig.name}`,
        type: "application/xml",
        url: `${base}/sitemap.xml`,
        description:
          "Sitemap XML actualizado con todas las categorías activas, tiendas de vendedores y fichas de productos disponibles en NOVA MODA.",
        tags: ["sitemap", "productos", "ecommerce", "cuba"],
        representativeQueries: [
          "listar productos activos de NOVA MODA en Cuba",
          "encontrar fichas de ropa y calzado disponibles",
        ],
      },
    ],
  };

  return new Response(JSON.stringify(manifest, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600",
    },
  });
}
