import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, Poppins } from "next/font/google";
import "./globals.css";
import { AppLaunchSplash } from "@/components/layout/AppLaunchSplash";
import { Toaster } from "@/components/ui/sonner";
import { buildClothingStoreJsonLd, buildWebSiteJsonLd } from "@/lib/seo";
import { novaSiteConfig } from "@/lib/site";

const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const cormorant = Cormorant_Garamond({
  variable: "--font-editorial",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  style: ["normal", "italic"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(novaSiteConfig.siteUrl),
  applicationName: novaSiteConfig.name,
  appleWebApp: {
    capable: true,
    title: novaSiteConfig.name,
    statusBarStyle: "default",
  },
  category: "fashion",
  title: {
    default: `${novaSiteConfig.name} | ${novaSiteConfig.tagline}`,
    template: `%s | ${novaSiteConfig.name} Cuba`,
  },
  description: novaSiteConfig.description,
  keywords: [
    "NOVA MODA",
    "NOVA MODA Cuba",
    "tienda de ropa en Cuba",
    "tienda de ropa La Habana",
    "tienda de ropa online Cuba",
    "comprar ropa en La Habana",
    "ropa online Cuba WhatsApp",
    "ropa de mujer Cuba",
    "ropa de hombre La Habana",
    "calzado y accesorios Cuba",
    "bolsos y accesorios La Habana",
    "moda en Cuba",
    "moda urbana La Habana",
    "boutique online La Habana",
    "envíos de ropa en La Habana",
  ],
  authors: [
    { name: novaSiteConfig.name, url: novaSiteConfig.siteUrl },
    { name: novaSiteConfig.creatorName, url: novaSiteConfig.creatorUrl },
  ],
  creator: novaSiteConfig.creatorName,
  publisher: novaSiteConfig.name,
  formatDetection: {
    telephone: true,
    address: true,
    email: false,
  },
  alternates: {
    canonical: "/",
    languages: {
      "es-CU": "/",
      es: "/",
    },
  },
  openGraph: {
    type: "website",
    locale: novaSiteConfig.locale,
    url: novaSiteConfig.siteUrl,
    siteName: `${novaSiteConfig.name} — Tienda de Ropa en La Habana, Cuba`,
    title: `${novaSiteConfig.name} | ${novaSiteConfig.tagline}`,
    description: novaSiteConfig.description,
  },
  twitter: {
    card: "summary_large_image",
    title: `${novaSiteConfig.name} | ${novaSiteConfig.tagline}`,
    description: novaSiteConfig.description,
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  ...(novaSiteConfig.googleSiteVerification
    ? { verification: { google: novaSiteConfig.googleSiteVerification } }
    : {}),
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#F7F1E8",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const storeJsonLd = buildClothingStoreJsonLd();
  const webSiteJsonLd = buildWebSiteJsonLd();

  const splashBootstrapScript =
    "(function(){try{if(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;if(/bot|crawler|spider|lighthouse|pagespeed|whatsapp|facebookexternalhit|twitterbot|telegrambot/i.test(navigator.userAgent||''))return;var isHome=/^\\/?$/.test(location.pathname||'/');if(isHome&&(!location.hash||location.hash==='#top')){document.documentElement.dataset.heroIntro='armed';window.setTimeout(function(){if(document.documentElement.dataset.heroIntro==='armed'){delete document.documentElement.dataset.heroIntro;}},2200);}var k='nova_launch_splash_seen';var isPwa=Boolean((window.matchMedia&&(window.matchMedia('(display-mode: standalone)').matches||window.matchMedia('(display-mode: fullscreen)').matches))||navigator.standalone);if(isPwa||!sessionStorage.getItem(k)){try{sessionStorage.setItem(k,'1');}catch(e){}document.documentElement.dataset.launchSplash=isPwa?'pwa':'web';window.setTimeout(function(){if(document.documentElement.dataset.launchSplash){delete document.documentElement.dataset.launchSplash;}},2600);}}catch(e){}})();";

  return (
    <html lang={novaSiteConfig.language} suppressHydrationWarning>
      <body
        className={`${poppins.variable} ${cormorant.variable} antialiased bg-background text-foreground font-sans`}
      >
        <script dangerouslySetInnerHTML={{ __html: splashBootstrapScript }} />
        <AppLaunchSplash />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(storeJsonLd) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(webSiteJsonLd) }}
        />
        {children}
        <Toaster position="top-center" richColors closeButton />
      </body>
    </html>
  );
}
