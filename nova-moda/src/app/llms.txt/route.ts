import { fetchStoreCategoriesServer } from "@/lib/powergy-server";
import { novaSiteConfig } from "@/lib/site";

export const revalidate = 3600;

export async function GET() {
  const base = novaSiteConfig.siteUrl;
  const categories = await fetchStoreCategoriesServer(3600);
  const activeCategories = categories.filter(
    (c) => c.isActive && Boolean(c.slug?.trim())
  );

  const categoryLines =
    activeCategories.length > 0
      ? activeCategories.map(
          (c) =>
            `- [${c.name}](${base}/categoria/${encodeURIComponent(c.slug.trim())}): Prendas y accesorios de ${c.name} disponibles en La Habana, Cuba.`
        )
      : [
          `- [Catálogo completo](${base}/catalogo): Explora todas las prendas y accesorios disponibles.`,
        ];

  const markdown = [
    `# ${novaSiteConfig.name}`,
    "",
    `> ${novaSiteConfig.description}`,
    "",
    `${novaSiteConfig.name} es una tienda online de ropa, calzado y accesorios en La Habana, Cuba. Los clientes pueden explorar prendas por categoría, buscar por nombre o marca, consultar precios en USD y confirmar su pedido directamente por WhatsApp.`,
    "",
    "## Páginas principales",
    "",
    `- [Inicio](${base}): Portada con novedades, prendas destacadas y categorías de ${novaSiteConfig.name}.`,
    `- [Catálogo completo](${base}/catalogo): Listado filtrable por categoría, precio, ofertas y búsqueda.`,
    `- [Contacto](${base}/contacto): Horarios de atención y pedido directo por WhatsApp (+${novaSiteConfig.contact.whatsappNumber}).`,
    "",
    "## Categorías",
    "",
    ...categoryLines,
    "",
    "## Descubrimiento y recursos técnicos",
    "",
    `- [Sitemap XML](${base}/sitemap.xml): Mapa actualizado de categorías, vendedores y fichas de productos.`,
    `- [Robots](${base}/robots.txt): Reglas de rastreo del sitio.`,
    `- [AI Catalog](${base}/.well-known/ai-catalog.json): Manifiesto estructurado para descubrimiento de recursos agénticos (ARD 1.0).`,
    `- [Desarrollado por ${novaSiteConfig.creatorName}](${novaSiteConfig.creatorUrl}): Desarrollo de software y tiendas online en Cuba.`,
    "",
  ].join("\n");

  return new Response(markdown, {
    status: 200,
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600",
    },
  });
}
