import type { MetadataRoute } from "next";
import { novaSiteConfig } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: [
          "WhatsApp",
          "facebookexternalhit",
          "Facebot",
          "Twitterbot",
          "TelegramBot",
        ],
        allow: "/",
      },
      {
        userAgent: "*",
        allow: ["/", "/api/share-preview", "/api/order-preview/"],
        disallow: [
          "/api/",
          "/admin",
          "/carrito",
          "/pedido",
          "/favoritos",
          "/buscar",
          "/auth/",
        ],
      },
    ],
    sitemap: `${novaSiteConfig.siteUrl}/sitemap.xml`,
  };
}
