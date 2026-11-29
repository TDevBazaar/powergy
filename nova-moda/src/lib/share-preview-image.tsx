import type { ReactElement } from "react";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import { formatPrice, formatPriceLabel } from "@/lib/format";
import { fetchSafeOgDataUri } from "@/lib/order-preview-server";
import { fetchProductServerSide, type ProductView } from "@/lib/powergy-api";
import {
  fetchProductsByIdsServer,
  fetchPublicAffiliateShowcaseServer,
  fetchPublicSellerProfileServer,
  fetchStoreProductsServer,
} from "@/lib/powergy-server";
import { cleanPublicationTitle, parseSelectedProductIds } from "@/lib/share";

const WIDTH = 800;
const HEIGHT = 420;
const WHATSAPP_SAFE_MAX_BYTES = 240 * 1024;
const OG_CACHE_CONTROL =
  "public, max-age=600, s-maxage=3600, stale-while-revalidate=86400";
const OG_EMPTY_CACHE_CONTROL =
  "public, max-age=30, s-maxage=30, stale-while-revalidate=60";

async function encodeOgPreviewResponse(
  primaryElement: ReactElement,
  fallbackElement?: ReactElement,
  cacheControl = OG_CACHE_CONTROL
): Promise<Response> {
  let pngBuffer: Buffer;
  try {
    const imgRes = new ImageResponse(primaryElement, {
      width: WIDTH,
      height: HEIGHT,
    });
    pngBuffer = Buffer.from(await imgRes.arrayBuffer());
  } catch {
    const safeRes = new ImageResponse(fallbackElement ?? primaryElement, {
      width: WIDTH,
      height: HEIGHT,
    });
    pngBuffer = Buffer.from(await safeRes.arrayBuffer());
  }

  try {
    let jpegBuffer = await sharp(pngBuffer)
      .jpeg({ quality: 82, mozjpeg: true, progressive: false })
      .toBuffer();

    if (jpegBuffer.byteLength > WHATSAPP_SAFE_MAX_BYTES) {
      jpegBuffer = await sharp(pngBuffer)
        .jpeg({ quality: 68, mozjpeg: true, progressive: false })
        .toBuffer();
    }

    return new Response(new Uint8Array(jpegBuffer), {
      status: 200,
      headers: {
        "Content-Type": "image/jpeg",
        "Content-Length": String(jpegBuffer.byteLength),
        "Cache-Control": cacheControl,
      },
    });
  } catch {
    return new Response(new Uint8Array(pngBuffer), {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        "Content-Length": String(pngBuffer.byteLength),
        "Cache-Control": cacheControl,
      },
    });
  }
}

interface CollageTile {
  product: ProductView;
  dataUri: string | null;
}

function truncate(text: string, maxLen: number): string {
  const clean = text.trim().replace(/\s+/g, " ");
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, Math.max(1, maxLen - 1)).trimEnd()}…`;
}

function initialFor(name: string): string {
  const first = name.trim().charAt(0).toUpperCase();
  return /[A-Z0-9ÁÉÍÓÚÑ]/i.test(first) ? first : "N";
}

function ProductTile({
  tile,
  width,
  height,
  borderRadius = 16,
  showPrice = true,
  extraOverlay,
}: {
  tile: CollageTile;
  width: number;
  height: number;
  borderRadius?: number;
  showPrice?: boolean;
  extraOverlay?: string;
}) {
  const priceLabel = formatPriceLabel(tile.product.price);
  return (
    <div
      style={{
        display: "flex",
        position: "relative",
        width,
        height,
        borderRadius,
        overflow: "hidden",
        backgroundColor: "#EFE6D6",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
      }}
    >
      {tile.dataUri ? (
        <img
          src={tile.dataUri}
          alt={tile.product.name}
          width={width}
          height={height}
          style={{ width, height, objectFit: "cover" }}
        />
      ) : (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            width: "100%",
            height: "100%",
            backgroundColor: "#E9DCC6",
            color: "#8F6A4B",
          }}
        >
          <span
            style={{
              fontSize: Math.max(24, Math.round(width * 0.24)),
              fontWeight: 800,
              color: "#5C4633",
            }}
          >
            {initialFor(tile.product.name)}
          </span>
        </div>
      )}

      {showPrice && !extraOverlay && (
        <div
          style={{
            display: "flex",
            position: "absolute",
            bottom: 8,
            left: 8,
            backgroundColor: "rgba(34, 28, 21, 0.86)",
            color: "#FBF6EE",
            borderRadius: 999,
            padding: "4px 10px",
            fontSize: 13,
            fontWeight: 700,
          }}
        >
          {priceLabel}
        </div>
      )}

      {tile.product.discountPercent &&
        tile.product.discountPercent > 0 &&
        !extraOverlay && (
          <div
            style={{
              display: "flex",
              position: "absolute",
              top: 8,
              right: 8,
              backgroundColor: "#B3402E",
              color: "#FBF6EE",
              borderRadius: 999,
              padding: "3px 9px",
              fontSize: 12,
              fontWeight: 800,
            }}
          >
            -{tile.product.discountPercent}%
          </div>
        )}

      {extraOverlay && (
        <div
          style={{
            display: "flex",
            position: "absolute",
            top: 0,
            right: 0,
            bottom: 0,
            left: 0,
            backgroundColor: "rgba(34, 28, 21, 0.64)",
            color: "#FBF6EE",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 28,
            fontWeight: 800,
          }}
        >
          {extraOverlay}
        </div>
      )}
    </div>
  );
}

function buildSingleProductCardJsx(
  product: ProductView,
  dataUri: string | null
): ReactElement {
  const hasDiscount =
    product.onSale &&
    product.discountPercent !== null &&
    product.discountPercent > 0 &&
    product.price > 0 &&
    product.originalPrice > product.price;

  return (
      <div
        style={{
          display: "flex",
          width: WIDTH,
          height: HEIGHT,
          backgroundColor: "#F7F1E8",
          padding: 24,
          gap: 24,
          fontFamily: "sans-serif",
        }}
      >
        <div
          style={{
            display: "flex",
            position: "relative",
            width: 340,
            height: 372,
            borderRadius: 24,
            overflow: "hidden",
            backgroundColor: "#EFE6D6",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          {dataUri ? (
            <img
              src={dataUri}
              alt={product.name}
              width={340}
              height={372}
              style={{ width: 340, height: 372, objectFit: "cover" }}
            />
          ) : (
            <div
              style={{
                display: "flex",
                width: "100%",
                height: "100%",
                backgroundColor: "#E9DCC6",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 72,
                fontWeight: 800,
                color: "#5C4633",
              }}
            >
              {initialFor(product.name)}
            </div>
          )}

          {hasDiscount && (
            <div
              style={{
                display: "flex",
                position: "absolute",
                top: 14,
                left: 14,
                backgroundColor: "#B3402E",
                color: "#FBF6EE",
                borderRadius: 999,
                padding: "6px 14px",
                fontSize: 15,
                fontWeight: 800,
              }}
            >
              -{product.discountPercent}% OFF
            </div>
          )}
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            flex: 1,
            paddingTop: 6,
            paddingBottom: 6,
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span
                style={{
                  backgroundColor: "#221C15",
                  color: "#FBF6EE",
                  borderRadius: 999,
                  padding: "5px 12px",
                  fontSize: 12,
                  fontWeight: 800,
                  letterSpacing: 1.5,
                }}
              >
                NOVA MODA
              </span>
              <span
                style={{
                  backgroundColor: "#EFE6D6",
                  color: "#8F6A4B",
                  borderRadius: 999,
                  padding: "5px 12px",
                  fontSize: 12,
                  fontWeight: 700,
                }}
              >
                {truncate(product.categoryName || "Colección", 22)}
              </span>
            </div>

            <div
              style={{
                fontSize: 30,
                fontWeight: 800,
                lineHeight: 1.16,
                color: "#221C15",
              }}
            >
              {truncate(product.name, 62)}
            </div>

            {product.description && (
              <div
                style={{
                  fontSize: 15,
                  lineHeight: 1.4,
                  color: "#6B5E4E",
                }}
              >
                {truncate(product.description, 105)}
              </div>
            )}
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 12 }}>
              <span
                style={{
                  fontSize: 38,
                  fontWeight: 800,
                  color: hasDiscount ? "#B3402E" : "#221C15",
                }}
              >
                {formatPriceLabel(product.price)}
              </span>
              {hasDiscount && (
                <span
                  style={{
                    fontSize: 20,
                    fontWeight: 600,
                    color: "#9E907D",
                    textDecoration: "line-through",
                  }}
                >
                  {formatPrice(product.originalPrice)}
                </span>
              )}
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                borderTop: "1px solid #E3D5BF",
                paddingTop: 12,
              }}
            >
              <span style={{ fontSize: 13, fontWeight: 700, color: "#6B5E4E" }}>
                {product.owner?.displayName
                  ? `Por ${truncate(product.owner.displayName, 24)}`
                  : "Ropa y Accesorios · WhatsApp"}
              </span>
              <span
                style={{
                  backgroundColor: "#B08968",
                  color: "#FFFFFF",
                  borderRadius: 999,
                  padding: "6px 14px",
                  fontSize: 13,
                  fontWeight: 700,
                }}
              >
                Ver prenda →
              </span>
            </div>
          </div>
        </div>
      </div>
  );
}

function buildCollageCardJsx({
  heading,
  subheading,
  badgeText,
  tiles,
  totalCount,
}: {
  heading: string;
  subheading: string;
  badgeText: string;
  tiles: CollageTile[];
  totalCount: number;
}): ReactElement {
  const shown = tiles.slice(0, 4);
  const extra = Math.max(0, totalCount - shown.length);

  return (
      <div
        style={{
          display: "flex",
          width: WIDTH,
          height: HEIGHT,
          backgroundColor: "#F7F1E8",
          padding: 22,
          gap: 22,
          fontFamily: "sans-serif",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            width: 318,
            paddingTop: 6,
            paddingBottom: 6,
            flexShrink: 0,
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span
                style={{
                  backgroundColor: "#221C15",
                  color: "#FBF6EE",
                  borderRadius: 999,
                  padding: "5px 12px",
                  fontSize: 12,
                  fontWeight: 800,
                  letterSpacing: 1.5,
                }}
              >
                NOVA MODA
              </span>
              <span
                style={{
                  backgroundColor: "#E9DCC6",
                  color: "#5C4633",
                  borderRadius: 999,
                  padding: "5px 10px",
                  fontSize: 11,
                  fontWeight: 700,
                }}
              >
                {badgeText}
              </span>
            </div>

            <div
              style={{
                fontSize: 30,
                fontWeight: 800,
                lineHeight: 1.15,
                color: "#221C15",
              }}
            >
              {truncate(heading, 52)}
            </div>

            <div
              style={{
                fontSize: 15,
                lineHeight: 1.4,
                color: "#6B5E4E",
              }}
            >
              {truncate(subheading, 95)}
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {shown.slice(0, 3).map((t) => (
              <div
                key={t.product.id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                  fontSize: 13,
                  color: "#221C15",
                  backgroundColor: "#FFFDF9",
                  border: "1px solid #E6DCC9",
                  borderRadius: 12,
                  padding: "6px 10px",
                }}
              >
                <span style={{ fontWeight: 600 }}>
                  {truncate(t.product.name, 26)}
                </span>
                <span style={{ fontWeight: 800, color: "#8F6A4B" }}>
                  {formatPriceLabel(t.product.price)}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            flex: 1,
            gap: 10,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {shown.length === 0 ? (
            <div
              style={{
                display: "flex",
                width: "100%",
                height: "100%",
                borderRadius: 22,
                backgroundColor: "#EFE6D6",
                alignItems: "center",
                justifyContent: "center",
                color: "#5C4633",
                fontSize: 22,
                fontWeight: 800,
              }}
            >
              Ver catálogo en NOVA MODA
            </div>
          ) : shown.length === 1 ? (
            <ProductTile
              tile={shown[0]}
              width={416}
              height={376}
              borderRadius={20}
            />
          ) : shown.length === 2 ? (
            <div
              style={{
                display: "flex",
                gap: 10,
                width: "100%",
                height: "100%",
              }}
            >
              <ProductTile
                tile={shown[0]}
                width={203}
                height={376}
                borderRadius={18}
              />
              <ProductTile
                tile={shown[1]}
                width={203}
                height={376}
                borderRadius={18}
              />
            </div>
          ) : shown.length === 3 ? (
            <div
              style={{
                display: "flex",
                gap: 10,
                width: "100%",
                height: "100%",
              }}
            >
              <ProductTile
                tile={shown[0]}
                width={226}
                height={376}
                borderRadius={18}
              />
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <ProductTile
                  tile={shown[1]}
                  width={180}
                  height={183}
                  borderRadius={16}
                />
                <ProductTile
                  tile={shown[2]}
                  width={180}
                  height={183}
                  borderRadius={16}
                />
              </div>
            </div>
          ) : (
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: 10,
                width: 416,
                height: 376,
              }}
            >
              <ProductTile
                tile={shown[0]}
                width={203}
                height={183}
                borderRadius={16}
              />
              <ProductTile
                tile={shown[1]}
                width={203}
                height={183}
                borderRadius={16}
              />
              <ProductTile
                tile={shown[2]}
                width={203}
                height={183}
                borderRadius={16}
              />
              <ProductTile
                tile={shown[3]}
                width={203}
                height={183}
                borderRadius={16}
                extraOverlay={extra > 0 ? `+${extra}` : undefined}
              />
            </div>
          )}
        </div>
      </div>
  );
}

export async function renderSharePreviewImage(params: {
  product?: string | null;
  handle?: string | null;
  sel?: string | null;
  titulo?: string | null;
  tab?: string | null;
}): Promise<Response> {
  const productSlug = params.product?.trim();
  if (productSlug) {
    const product = await fetchProductServerSide(productSlug);
    if (product) {
      const dataUri = await fetchSafeOgDataUri(product.image, {
        maxDimension: 560,
        background: "#EFE6D6",
      });
      return encodeOgPreviewResponse(
        buildSingleProductCardJsx(product, dataUri),
        buildSingleProductCardJsx(product, null)
      );
    }
  }

  const cleanHandle = params.handle?.trim().replace(/^@+/, "") || "";
  const selectedIds = parseSelectedProductIds(params.sel);
  const customTitle = cleanPublicationTitle(params.titulo);
  const isAffiliateTab = params.tab === "afiliados" && selectedIds.length === 0;

  if (cleanHandle || selectedIds.length > 0) {
    const previewSelectionIds = selectedIds.slice(0, 4);

    const [seller, sourceResult] = await Promise.all([
      cleanHandle
        ? fetchPublicSellerProfileServer(cleanHandle, 60)
        : Promise.resolve(null),
      selectedIds.length > 0
        ? fetchProductsByIdsServer(previewSelectionIds, [], 60).then((items) => {
            const missingInSample = previewSelectionIds.length - items.length;
            const totalCount =
              items.length === 0
                ? 0
                : Math.max(items.length, selectedIds.length - missingInSample);
            return { products: items, totalCount };
          })
        : isAffiliateTab && cleanHandle
          ? fetchPublicAffiliateShowcaseServer(cleanHandle, [], 60).then(
              (showcase) => {
                const items = showcase?.products ?? [];
                return { products: items, totalCount: items.length };
              }
            )
          : cleanHandle
            ? fetchStoreProductsServer(
                {
                  ownerHandle: cleanHandle,
                  sort: "recientes",
                  page: 1,
                  pageSize: 4,
                },
                [],
                60
              ).then((page) => ({
                products: page.items,
                totalCount: Math.max(page.totalItems, page.items.length),
              }))
            : Promise.resolve({ products: [] as ProductView[], totalCount: 0 }),
    ]);

    const { products, totalCount } = sourceResult;
    const previewSlice = products.slice(0, 4);
    const tileMaxDim = previewSlice.length <= 1 ? 520 : 440;
    const dataUris = await Promise.all(
      previewSlice.map((p) =>
        fetchSafeOgDataUri(p.image, {
          maxDimension: tileMaxDim,
          background: "#EFE6D6",
        })
      )
    );
    const tiles: CollageTile[] = previewSlice.map((product, index) => ({
      product,
      dataUri: dataUris[index] ?? null,
    }));
    const fallbackTiles: CollageTile[] = previewSlice.map((product) => ({
      product,
      dataUri: null,
    }));

    const sellerName =
      seller?.displayName || (cleanHandle ? `@${cleanHandle}` : "NOVA MODA");
    const heading =
      customTitle ||
      (selectedIds.length > 0
        ? `Selección de ${sellerName}`
        : isAffiliateTab
          ? `Recomendados por ${sellerName}`
          : sellerName);
    const subheading =
      selectedIds.length > 0
        ? `${totalCount} ${totalCount === 1 ? "producto elegido" : "productos elegidos"}${cleanHandle ? ` por @${cleanHandle}` : ""} para esta publicación.`
        : isAffiliateTab
          ? `Vitrina con ${totalCount} ${totalCount === 1 ? "producto recomendado" : "productos recomendados"} por @${cleanHandle}.`
          : seller?.bio?.trim() ||
            `Explora ${totalCount} ${totalCount === 1 ? "producto disponible" : "productos disponibles"} de @${cleanHandle}.`;
    const badgeText =
      selectedIds.length > 0
        ? `${totalCount} SELECCIONADOS`
        : isAffiliateTab
          ? "VITRINA AFILIADO"
          : `${totalCount} PRODUCTOS`;

    const cacheHeader =
      tiles.length > 0 ? OG_CACHE_CONTROL : OG_EMPTY_CACHE_CONTROL;

    return encodeOgPreviewResponse(
      buildCollageCardJsx({
        heading,
        subheading,
        badgeText,
        tiles,
        totalCount,
      }),
      buildCollageCardJsx({
        heading,
        subheading,
        badgeText,
        tiles: fallbackTiles,
        totalCount,
      }),
      cacheHeader
    );
  }

  return encodeOgPreviewResponse(
    buildCollageCardJsx({
      heading: "NOVA MODA",
      subheading:
        "Ropa y accesorios en una paleta cálida. Explora el catálogo y confirma tu pedido por WhatsApp.",
      badgeText: "CATÁLOGO",
      tiles: [],
      totalCount: 0,
    }),
    undefined,
    OG_EMPTY_CACHE_CONTROL
  );
}
