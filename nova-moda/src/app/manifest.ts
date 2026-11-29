import type { MetadataRoute } from "next";
import { novaSiteConfig } from "@/lib/site";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${novaSiteConfig.name} — ${novaSiteConfig.tagline}`,
    short_name: novaSiteConfig.name,
    description: novaSiteConfig.description,
    start_url: "/",
    display: "standalone",
    background_color: "#F7F1E8",
    theme_color: "#221C15",
    lang: novaSiteConfig.language,
    icons: [
      {
        src: novaSiteConfig.logoPng,
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
