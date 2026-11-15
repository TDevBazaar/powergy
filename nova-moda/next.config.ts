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
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    formats: ["image/avif", "image/webp"],
    deviceSizes: [384, 640, 828, 1080, 1280],
    imageSizes: [64, 128, 256, 384],
    minimumCacheTTL: 2678400,
    remotePatterns: Array.from(supabaseHosts).map((hostname) => ({
      protocol: "https",
      hostname,
      pathname: "/storage/v1/object/public/**",
    })),
  },
  // Fija la raíz del proyecto: sin esto Next puede tomar la carpeta del
  // usuario (por un package-lock.json suelto) como raíz del espacio de trabajo.
  turbopack: {
    root: __dirname,
  },
  outputFileTracingRoot: __dirname,
};

export default nextConfig;
