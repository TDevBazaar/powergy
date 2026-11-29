import type { Metadata } from "next";
import { headers } from "next/headers";
import { StoreApp } from "@/components/StoreApp";
import { getRequestOrigin } from "@/lib/order-preview-server";
import { fetchStoreCategoriesServer } from "@/lib/powergy-server";

export const dynamic = "force-dynamic";

interface CategoryPageProps {
  params: Promise<{ slug: string }>;
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export async function generateMetadata({
  params,
}: CategoryPageProps): Promise<Metadata> {
  const [{ slug }, categories, hdrs] = await Promise.all([
    params,
    fetchStoreCategoriesServer(),
    headers(),
  ]);
  const cleanSlug = safeDecode(slug).trim().toLowerCase();
  const category = categories.find((c) => c.slug.toLowerCase() === cleanSlug);
  const origin = getRequestOrigin(hdrs);

  const name = category?.name ?? cleanSlug;
  const canonicalPath = `/categoria/${encodeURIComponent(category?.slug ?? cleanSlug)}`;
  const fullUrl = origin ? `${origin}${canonicalPath}` : canonicalPath;
  const description = `Explora la categoría ${name} en NOVA MODA. Compra online y confirma tu pedido por WhatsApp.`;

  return {
    title: `${name} | NOVA MODA`,
    description,
    alternates: { canonical: canonicalPath },
    openGraph: {
      type: "website",
      siteName: "NOVA MODA",
      title: `${name} | NOVA MODA`,
      description,
      url: fullUrl,
    },
  };
}

export default function CategoryRoutePage() {
  return <StoreApp />;
}
