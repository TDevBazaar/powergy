import type { MetadataRoute } from "next";
import { novaSiteConfig } from "@/lib/site";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: `${novaSiteConfig.name} — ${novaSiteConfig.tagline}`,
    short_name: novaSiteConfig.name,
    description: novaSiteConfig.description,
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#F7F1E8",
    theme_color: "#221C15",
    lang: novaSiteConfig.language,
    icons: [
      {
        src: "/brand/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: novaSiteConfig.logoPng,
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/brand/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
