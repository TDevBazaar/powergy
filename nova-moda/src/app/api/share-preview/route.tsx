import type { NextRequest } from "next/server";
import { renderSharePreviewImage } from "@/lib/share-preview-image";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  return renderSharePreviewImage({
    product: sp.get("product"),
    handle: sp.get("handle"),
    sel: sp.get("sel"),
    titulo: sp.get("titulo"),
    tab: sp.get("tab"),
  });
}
