import sharp from "sharp";
import {
  NOVA_STORE,
  type ApiProduct,
} from "@/lib/powergy-api";
import {
  decodeOrderPreviewToken,
  type OrderPreviewData,
  type OrderPreviewItemInput,
  type OrderPreviewLine,
} from "@/lib/order-preview";

const DEFAULT_POWERGY_API = "https://powergy.somee.com";
const MAX_OG_IMAGE_BYTES = 5 * 1024 * 1024;

export function getPowergyApiBase(): string {
  return (
    process.env.POWERGY_API_URL?.trim() || DEFAULT_POWERGY_API
  ).replace(/\/+$/, "");
}

function firstHeaderValue(raw: string | null): string {
  return raw?.split(",")[0]?.trim() ?? "";
}

/** Construye el origen absoluto (https://...) a partir de las cabeceras de la petición */
export function getRequestOrigin(hdrs: Headers): string {
  const host =
    firstHeaderValue(hdrs.get("x-forwarded-host")) ||
    firstHeaderValue(hdrs.get("host")) ||
    process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim() ||
    process.env.VERCEL_URL?.trim() ||
    "";

  if (!host) return "";

  const cleanHost = host.replace(/^https?:\/\//i, "").replace(/\/+$/, "");
  const forwardedProto = firstHeaderValue(hdrs.get("x-forwarded-proto"));
  const isLocal =
    cleanHost.startsWith("localhost") ||
    cleanHost.startsWith("127.0.0.1") ||
    cleanHost.startsWith("[::1]");
  const proto = forwardedProto || (isLocal ? "http" : "https");

  return `${proto}://${cleanHost}`;
}

function entryHasSnapshot(entry: OrderPreviewItemInput): boolean {
  return Boolean(entry.name?.trim());
}

/** Consulta en lote al API de POWERGY y fusiona con el snapshot embebido en el enlace */
export async function fetchPreviewOrderData(
  reference: string,
  rawToken?: string | null,
  options: { preferSnapshot?: boolean } = {}
): Promise<OrderPreviewData> {
  const cleanRef = reference.trim() || "Pedido";
  const entries = decodeOrderPreviewToken(rawToken);
  if (entries.length === 0) {
    return {
      reference: cleanRef,
      lines: [],
      totalQty: 0,
      subtotal: 0,
      hasUnpriced: false,
    };
  }

  const allHaveSnapshot = entries.every(entryHasSnapshot);
  const productMap = new Map<string, ApiProduct>();

  // Cuando el enlace ya trae nombre, precio y foto (token v2) y estamos generando
  // la metadata / imagen Open Graph para WhatsApp, respondemos en 0 ms sin esperar a Somee.
  if (!(options.preferSnapshot && allHaveSnapshot)) {
    const apiBase = getPowergyApiBase();
    const ids = entries.map((e) => e.productId);
    const attemptTimeoutMs = allHaveSnapshot ? 1600 : 4000;
    const maxAttempts = allHaveSnapshot ? 1 : 2;

    try {
      for (let i = 0; i < ids.length; i += 50) {
        const chunk = ids.slice(i, i + 50);
        const params = new URLSearchParams({
          store: NOVA_STORE,
          ids: chunk.join(","),
        });
        const url = `${apiBase}/api/products/batch?${params.toString()}`;
        for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
          try {
            const res = await fetch(url, {
              headers: { Accept: "application/json", Connection: "close" },
              next: { revalidate: 120 },
              signal: AbortSignal.timeout(attemptTimeoutMs),
            });
            if (!res.ok) continue;
            const items = (await res.json()) as ApiProduct[];
            for (const item of items) {
              if (item?.id) productMap.set(item.id, item);
            }
            break;
          } catch {
            /* Respaldo automático con el snapshot embebido en el enlace */
          }
        }
      }
    } catch {
      /* Si falla el API, usamos snapshot embebido o respaldo seguro */
    }
  }

  const lines: OrderPreviewLine[] = entries.map((entry) => {
    const product = productMap.get(entry.productId);
    const hasSnapshot = entryHasSnapshot(entry);

    if (product) {
      const unitPrice =
        typeof product.price_usd === "number" && product.price_usd > 0
          ? product.price_usd
          : 0;
      return {
        productId: product.id,
        slug: product.slug || product.id,
        name: product.name?.trim() || entry.name || `Artículo ${product.id}`,
        categoryName: product.category?.trim() || entry.categoryName || "NOVA MODA",
        brand: product.brand?.trim() || "",
        model: product.model?.trim() || "",
        image: product.primary_image?.trim() || entry.image || "",
        qty: entry.qty,
        unitPrice,
        lineTotal: unitPrice * entry.qty,
        available: true,
        hasSnapshot,
      };
    }

    if (hasSnapshot) {
      const unitPrice =
        typeof entry.price === "number" && entry.price > 0 ? entry.price : 0;
      return {
        productId: entry.productId,
        slug: entry.slug || entry.productId,
        name: entry.name?.trim() || `Artículo ${entry.productId}`,
        categoryName: entry.categoryName?.trim() || "NOVA MODA",
        brand: "",
        model: "",
        image: entry.image?.trim() || "",
        qty: entry.qty,
        unitPrice,
        lineTotal: unitPrice * entry.qty,
        available: true,
        hasSnapshot: true,
      };
    }

    return {
      productId: entry.productId,
      slug: entry.productId,
      name: `Artículo ${entry.productId}`,
      categoryName: "Catálogo",
      brand: "",
      model: "",
      image: "",
      qty: entry.qty,
      unitPrice: 0,
      lineTotal: 0,
      available: false,
      hasSnapshot: false,
    };
  });

  const totalQty = lines.reduce((sum, l) => sum + l.qty, 0);
  const subtotal = lines.reduce((sum, l) => sum + l.lineTotal, 0);
  const hasUnpriced = lines.some((l) => l.unitPrice <= 0);

  return {
    reference: cleanRef,
    lines,
    totalQty,
    subtotal,
    hasUnpriced,
  };
}

function detectSupportedOgImageMime(bytes: Uint8Array): string | null {
  if (bytes.length < 12) return null;

  // PNG: 89 50 4E 47
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return "image/png";
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }

  // GIF: GIF8
  if (
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38
  ) {
    return "image/gif";
  }

  // WEBP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }

  return null;
}

function isPrivateOrLocalHostname(rawHost: string): boolean {
  const host = rawHost.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "::1" ||
    host === "::" ||
    host === "0.0.0.0"
  ) {
    return true;
  }

  // IPv6 ULA (fc00::/7), link-local (fe80::/10) o IPv4 mapeada (::ffff:...)
  if (
    host.startsWith("fc") ||
    host.startsWith("fd") ||
    host.startsWith("fe80:") ||
    host.startsWith("::ffff:")
  ) {
    return true;
  }

  // IPv4 literal: bloquear loopback, RFC1918, link-local y CGNAT
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127)
    ) {
      return true;
    }
  }

  return false;
}

function isAllowedRemoteImageUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return false;
    }
    if (isPrivateOrLocalHostname(parsed.hostname)) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export interface OgImageResizeOptions {
  /** Lado máximo en px antes de pasar la imagen a ImageResponse (por defecto 520px). */
  maxDimension?: number;
  /** Fondo para aplanar imágenes con transparencia al optimizar a JPEG. */
  background?: string;
}

/** Pre-descarga una imagen remota, valida magic bytes y optimiza tamaño/orientación para ImageResponse */
export async function fetchSafeOgDataUri(
  rawUrl?: string | null,
  options: OgImageResizeOptions = {}
): Promise<string | null> {
  const clean = rawUrl?.trim();
  if (!clean || !isAllowedRemoteImageUrl(clean)) return null;

  try {
    const response = await fetch(clean, {
      headers: {
        Accept: "image/jpeg,image/png,image/webp,image/gif,*/*;q=0.5",
      },
      signal: AbortSignal.timeout(3000),
      next: { revalidate: 3600 },
    });
    if (!response.ok) return null;
    if (response.url && !isAllowedRemoteImageUrl(response.url)) return null;

    const declaredLen = Number(response.headers.get("content-length") || "0");
    if (declaredLen > MAX_OG_IMAGE_BYTES) return null;

    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.length === 0 || buffer.length > MAX_OG_IMAGE_BYTES) return null;

    const mime = detectSupportedOgImageMime(buffer);
    if (!mime) return null;

    const maxDim = options.maxDimension ?? 520;
    const flattenBg = options.background ?? "#EFE6D6";

    try {
      const optimized = await sharp(buffer)
        .rotate()
        .resize(maxDim, maxDim, {
          fit: "inside",
          withoutEnlargement: true,
        })
        .flatten({ background: flattenBg })
        .jpeg({ quality: 88, mozjpeg: true })
        .toBuffer();

      return `data:image/jpeg;base64,${optimized.toString("base64")}`;
    } catch {
      return `data:${mime};base64,${buffer.toString("base64")}`;
    }
  } catch {
    return null;
  }
}
