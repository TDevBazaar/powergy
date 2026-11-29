import type { MetadataRoute } from "next";
import { novaSiteConfig } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/api/",
          "/admin",
          "/carrito",
          "/pedido",
          "/favoritos",
          "/p/",
          "/auth/",
        ],
      },
    ],
    host: novaSiteConfig.siteUrl,
    sitemap: `${novaSiteConfig.siteUrl}/sitemap.xml`,
  };
}
