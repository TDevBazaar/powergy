import { WHATSAPP_PHONE } from "@/lib/whatsapp";

const rawSiteUrl =
  process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL.trim()}`
    : "https://novamoda.vercel.app");

export const novaSiteConfig = {
  name: "NOVA MODA",
  tagline: "Tienda de Ropa y Accesorios en La Habana, Cuba",
  description:
    "NOVA MODA: tienda online de ropa, calzado y accesorios en La Habana, Cuba. Descubre moda para mujer y hombre, compra online con entrega rápida y confirma tu pedido por WhatsApp.",
  siteUrl: rawSiteUrl.replace(/\/+$/, ""),
  locale: "es_CU",
  language: "es-CU",
  logoPng: "/brand/logo.png",
  logoWebp: "/brand/logo.webp",
  creatorName: "Deve",
  creatorUrl: "https://deve-blush.vercel.app",
  googleSiteVerification:
    process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION?.trim() ||
    "ZJBgs5uRRdwMXnTWziBzkoM8xVjRimTIMcBDCL9FToc",
  contact: {
    whatsappNumber: WHATSAPP_PHONE.replace(/[^\d]/g, ""),
    addressLocality: "La Habana",
    addressRegion: "La Habana",
    addressCountry: "CU",
  },
} as const;
