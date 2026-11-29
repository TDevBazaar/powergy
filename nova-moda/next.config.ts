import type { NextConfig } from "next";

const supabaseHosts = new Set<string>(["fqyrdzljxsdhgeysdhoc.supabase.co"]);
try {
  const configuredUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  if (configuredUrl) {
    supabaseHosts.add(new URL(configuredUrl).hostname);
  }
} catch {
  // Ignorar variable de entorno inválida al construir la config de imágenes.
}

const nextConfig: NextConfig = {
  reactStrictMode: false,
  poweredByHeader: false,
  compress: true,
  typescript: {
    ignoreBuildErrors: true,
  },
  experimental: {
    inlineCss: true,
  },
  images: {
    formats: ["image/avif", "image/webp"],
    deviceSizes: [384, 576, 640, 750, 828, 1080, 1280],
    imageSizes: [64, 128, 256, 384],
    minimumCacheTTL: 2678400,
    remotePatterns: Array.from(supabaseHosts).map((hostname) => ({
      protocol: "https",
      hostname,
      pathname: "/storage/v1/object/public/**",
    })),
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
  // Fija la raíz del proyecto: sin esto Next puede tomar la carpeta del
  // usuario (por un package-lock.json suelto) como raíz del espacio de trabajo.
  turbopack: {
    root: __dirname,
  },
  outputFileTracingRoot: __dirname,
};

export default nextConfig;
