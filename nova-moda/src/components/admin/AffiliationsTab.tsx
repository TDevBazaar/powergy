"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Copy,
  ExternalLink,
  Handshake,
  Loader2,
  MessageCircle,
  Share2,
  Store,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { type PreviewImageData } from "@/components/admin/ImagePreviewModal";
import { LazyImage } from "@/components/shop/LazyImage";
import { ShareModal } from "@/components/shop/ShareModal";
import {
  fetchMyAffiliations,
  unsubscribeAffiliate,
  type AdminSellerProfile,
  type MyAffiliationItem,
} from "@/lib/admin-api";
import { formatPriceLabel } from "@/lib/format";
import { formatCommissionText } from "@/lib/powergy-api";
import { buildAffiliateProductUrl } from "@/lib/referral";
import {
  buildProductShareMessage,
  buildSharePreviewImagePath,
} from "@/lib/share";

interface AffiliationsTabProps {
  token: string;
  sellerProfile: AdminSellerProfile | null;
  refreshTick: number;
  onPreviewImage: (image: PreviewImageData) => void;
  onSharePublication?: (selectedIds?: string[]) => void;
  onMutated: () => void;
}

export function AffiliationsTab({
  token,
  sellerProfile,
  refreshTick,
  onPreviewImage,
  onSharePublication,
  onMutated,
}: AffiliationsTabProps) {
  const [items, setItems] = useState<MyAffiliationItem[]>([]);
  const [loadedKey, setLoadedKey] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [sharingItem, setSharingItem] = useState<MyAffiliationItem | null>(null);

  const requestKey = `${token}:${refreshTick}`;
  const loading = Boolean(token) && loadedKey !== requestKey;

  useEffect(() => {
    if (!token) return;
    let active = true;
    const controller = new AbortController();
    const key = requestKey;

    fetchMyAffiliations(token, controller.signal)
      .then((res) => {
        if (!active) return;
        setItems(res);
        setSelectedProductIds((prev) =>
          prev.filter((id) =>
            res.some(
              (item) =>
                item.productId === id &&
                item.productIsActive &&
                item.allowAffiliates
            )
          )
        );
        setErrorMsg("");
      })
      .catch((err) => {
        if (
          !active ||
          (err instanceof DOMException && err.name === "AbortError")
        ) {
          return;
        }
        setErrorMsg(
          err instanceof Error
            ? err.message
            : "No se pudieron cargar tus afiliaciones."
        );
      })
      .finally(() => {
        if (active) setLoadedKey(key);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [token, requestKey]);

  const myHandle = sellerProfile?.handle?.trim() ?? "";

  const availableItems = useMemo(
    () => items.filter((item) => item.productIsActive && item.allowAffiliates),
    [items]
  );

  const toggleSelect = (productId: string) => {
    setSelectedProductIds((prev) =>
      prev.includes(productId)
        ? prev.filter((id) => id !== productId)
        : [...prev, productId]
    );
  };

  const toggleSelectAll = () => {
    const ids = availableItems.map((i) => i.productId);
    if (ids.length === 0) return;
    const allSelected = ids.every((id) => selectedProductIds.includes(id));
    setSelectedProductIds(allSelected ? [] : ids);
  };

  const copyText = async (url: string, label: string) => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success(label, { description: url });
    } catch {
      toast.info(label, { description: url });
    }
  };

  const handleUnsubscribe = async (item: MyAffiliationItem) => {
    if (removingId) return;
    setRemovingId(item.productId);
    try {
      await unsubscribeAffiliate(token, item.productId);
      setItems((prev) => prev.filter((x) => x.productId !== item.productId));
      setSelectedProductIds((prev) => prev.filter((id) => id !== item.productId));
      toast.info(`Dejaste de promocionar “${item.productName}”`);
      onMutated();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "No se pudo quitar la afiliación."
      );
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Banner con vitrina pública de afiliado y selección para publicar */}
      <div className="flex flex-col gap-4 rounded-3xl border border-camel/35 bg-gradient-to-br from-secondary/80 via-card to-cream-deep/60 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-card px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-foreground shadow-2xs ring-1 ring-camel/30">
            <Handshake className="h-3.5 w-3.5 text-camel-deep" />
            Programa de Afiliados
          </span>
          <h2 className="mt-2 font-display text-lg font-bold text-foreground">
            Productos que estás promocionando ({items.length})
          </h2>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted-foreground">
            Comparte un producto en WhatsApp o Facebook, tu vitrina completa o
            marca varios artículos para crear una publicación seleccionada con
            tu enlace de afiliado.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {availableItems.length > 0 && (
            <button
              type="button"
              onClick={toggleSelectAll}
              className="inline-flex h-9 items-center rounded-full border border-border bg-card px-3.5 text-xs font-semibold text-foreground hover:bg-secondary/40"
            >
              {availableItems.every((i) =>
                selectedProductIds.includes(i.productId)
              )
                ? "Deseleccionar"
                : `Seleccionar todos (${availableItems.length})`}
            </button>
          )}
          {myHandle && onSharePublication && selectedProductIds.length > 0 && (
            <button
              type="button"
              onClick={() => onSharePublication(selectedProductIds)}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-emerald-600 px-4 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700"
            >
              <Share2 className="h-3.5 w-3.5" />
              Compartir seleccionados ({selectedProductIds.length})
            </button>
          )}
          {myHandle && onSharePublication && (
            <button
              type="button"
              onClick={() => onSharePublication([])}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-semibold text-white shadow-xs transition hover:bg-foreground/90"
            >
              <Share2 className="h-3.5 w-3.5" />
              Compartir mi vitrina
            </button>
          )}
          <Link
            href="/catalogo"
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-card px-4 text-xs font-semibold text-foreground transition hover:border-camel hover:bg-secondary hover:text-foreground"
          >
            <Store className="h-3.5 w-3.5" />
            Explorar productos
          </Link>
        </div>
      </div>

      {errorMsg && (
        <p className="rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
          {errorMsg}
        </p>
      )}

      {loading && items.length === 0 ? (
        <div className="flex items-center justify-center py-14 text-sm text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-camel-deep" />
          Cargando tus afiliaciones…
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-zinc-300 bg-secondary/40/70 px-6 py-12 text-center">
          <Handshake className="mx-auto h-8 w-8 text-camel" />
          <p className="mt-3 text-sm font-bold text-foreground">
            Todavía no te has afiliado a ningún producto
          </p>
          <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-muted-foreground">
            Visita el perfil de cualquier vendedor en la tienda o abre un
            producto con comisión activa para afiliarte con un clic y empezar a
            ganar por cada venta referida.
          </p>
          <Link
            href="/catalogo"
            className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-primary px-5 py-2.5 text-xs font-semibold text-white hover:bg-foreground/90"
          >
            Explorar el catálogo
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3.5 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">
          {items.map((item) => {
            const available = item.productIsActive && item.allowAffiliates;
            const isSelected = selectedProductIds.includes(item.productId);
            const commissionShort = formatCommissionText(
              item.commissionType,
              item.commissionValue,
              undefined,
              { includeCurrencyCode: false }
            );
            const commissionFull = formatCommissionText(
              item.commissionType,
              item.commissionValue,
              item.effectivePriceUsd ?? undefined
            );
            const shareUrl = myHandle
              ? buildAffiliateProductUrl(myHandle, item.productSlug)
              : "";
            const effectivePrice = item.effectivePriceUsd ?? 0;

            return (
              <article key={item.id} className="group min-w-0">
                {/* Tarjeta vertical 3:4 igual al catálogo NOVA MODA */}
                <div
                  className={`relative aspect-[3/4] w-full overflow-hidden rounded-[1.6rem] bg-secondary shadow-card transition ${
                    !available
                      ? "ring-2 ring-amber-300/90"
                      : isSelected
                        ? "ring-2 ring-camel"
                        : ""
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      item.primaryImage &&
                      onPreviewImage({
                        src: item.primaryImage,
                        alt: item.productName,
                      })
                    }
                    aria-label={`Ampliar foto de ${item.productName}`}
                    className="block h-full w-full text-left focus-visible:outline-none"
                  >
                    {item.primaryImage ? (
                      <LazyImage
                        src={item.primaryImage}
                        alt={item.productName}
                        sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
                        wrapperClassName="h-full w-full"
                        className={`transition-transform duration-500 group-hover:scale-[1.06] ${
                          !available ? "opacity-65 grayscale-[30%]" : ""
                        }`}
                      />
                    ) : (
                      <span className="flex h-full w-full items-center justify-center text-xs font-semibold text-muted-foreground">
                        Sin foto
                      </span>
                    )}
                  </button>

                  {/* Degradado inferior sutil */}
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/45 via-black/15 to-transparent" />

                  {/* Arriba izquierda: selector + comisión o aviso */}
                  <div className="absolute left-2.5 top-2.5 right-22 flex flex-wrap items-center gap-1">
                    {available && (
                      <label
                        title="Seleccionar para compartir en publicación"
                        className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-background/90 shadow-card backdrop-blur transition hover:scale-105"
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelect(item.productId)}
                          aria-label={`Seleccionar ${item.productName} para compartir`}
                          className="h-3.5 w-3.5 cursor-pointer accent-[#8F6A4B]"
                        />
                      </label>
                    )}
                    {commissionShort && available ? (
                      <span
                        title={
                          commissionFull
                            ? `Comisión: ${commissionFull}`
                            : undefined
                        }
                        className="inline-flex items-center gap-0.5 rounded-full bg-emerald-700/95 px-2 py-0.5 text-[10px] font-bold text-white shadow-xs"
                      >
                        <Handshake className="h-2.5 w-2.5" />
                        {commissionShort}
                      </span>
                    ) : (
                      <span className="pointer-events-none rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-white shadow-xs">
                        {!item.productIsActive ? "Pausado" : "Sin afiliados"}
                      </span>
                    )}
                  </div>

                  {/* Arriba derecha: Ver producto + Quitar afiliación */}
                  <div className="absolute right-2.5 top-2.5 flex items-center gap-1.5">
                    <Link
                      href={`/producto/${encodeURIComponent(item.productSlug)}`}
                      aria-label={`Ver ${item.productName}`}
                      title="Ver ficha del producto"
                      className="flex h-8.5 w-8.5 items-center justify-center rounded-full bg-background/90 text-foreground shadow-card backdrop-blur transition hover:scale-105 hover:text-camel-deep"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => void handleUnsubscribe(item)}
                      disabled={removingId === item.productId}
                      aria-label={`Dejar de promocionar ${item.productName}`}
                      title="Dejar de ser afiliado de este producto"
                      className="flex h-8.5 w-8.5 items-center justify-center rounded-full bg-background/90 text-rose-600 shadow-card backdrop-blur transition hover:scale-105 hover:bg-rose-600 hover:text-white disabled:opacity-45"
                    >
                      {removingId === item.productId ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>

                  {/* Abajo dentro de la imagen: Compartir (píldora) + Copiar enlace (circular) */}
                  <div className="absolute inset-x-2.5 bottom-2.5 flex items-center gap-1.5 sm:inset-x-3 sm:bottom-3 sm:gap-2">
                    <button
                      type="button"
                      onClick={() => setSharingItem(item)}
                      disabled={!available || !shareUrl}
                      title={
                        available && shareUrl
                          ? "Compartir enlace de afiliado por WhatsApp o Facebook"
                          : "Producto no disponible para compartir"
                      }
                      className="flex h-9 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full bg-primary px-3 text-xs font-medium text-primary-foreground shadow-card transition hover:bg-foreground/90 disabled:bg-zinc-900/60 disabled:opacity-60 sm:h-10 sm:text-sm"
                    >
                      <Share2 className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
                      <span className="truncate">
                        {available ? "Compartir" : "No disponible"}
                      </span>
                    </button>

                    {available && shareUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          void copyText(
                            shareUrl,
                            `Enlace de afiliado copiado para “${item.productName}”`
                          )
                        }
                        aria-label={`Copiar enlace de afiliado de ${item.productName}`}
                        title="Copiar enlace de afiliado"
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-background/95 text-foreground shadow-card backdrop-blur transition hover:scale-105 hover:bg-background hover:text-camel-deep sm:h-10 sm:w-10"
                      >
                        <Copy className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Pie mínimo igual al catálogo */}
                <div className="mt-2.5 px-1">
                  <Link
                    href={`/producto/${encodeURIComponent(item.productSlug)}`}
                    className="block focus-visible:outline-none"
                  >
                    <p className="truncate text-sm font-medium text-foreground transition group-hover:text-camel-deep">
                      {item.productName}
                    </p>
                  </Link>

                  {item.ownerHandle ? (
                    <Link
                      href={`/vendedor/${encodeURIComponent(item.ownerHandle)}`}
                      className="mt-0.5 inline-flex max-w-full items-center gap-1 text-[11px] font-medium text-muted-foreground transition hover:text-camel-deep"
                    >
                      <Store className="h-3 w-3 shrink-0" />
                      <span className="truncate">Por {item.ownerDisplayName}</span>
                    </Link>
                  ) : (
                    <p className="mt-0.5 inline-flex max-w-full items-center gap-1 text-[11px] font-medium text-muted-foreground">
                      <Store className="h-3 w-3 shrink-0" />
                      <span className="truncate">Por {item.ownerDisplayName}</span>
                    </p>
                  )}

                  <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <span
                      className={`text-sm font-semibold tabular-nums ${
                        effectivePrice > 0
                          ? "text-foreground"
                          : "text-camel-deep"
                      }`}
                    >
                      {formatPriceLabel(effectivePrice)}
                    </span>
                  </div>

                  <p className="mt-0.5 inline-flex max-w-full items-center gap-1 text-[10.5px] font-medium text-muted-foreground">
                    <MessageCircle className="h-3 w-3 shrink-0 text-emerald-600" />
                    <span className="truncate">
                      {item.ownerAffiliateOrderRouting === "affiliate"
                        ? "WhatsApp directo a ti"
                        : "WhatsApp al dueño"}
                    </span>
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {sharingItem && myHandle && (
        <ShareModal
          open={Boolean(sharingItem)}
          onClose={() => setSharingItem(null)}
          title={sharingItem.productName}
          subtitle={`${formatPriceLabel(sharingItem.effectivePriceUsd ?? 0)} · ${sharingItem.categoryName}`}
          url={buildAffiliateProductUrl(myHandle, sharingItem.productSlug)}
          message={buildProductShareMessage(
            {
              name: sharingItem.productName,
              price: sharingItem.effectivePriceUsd ?? 0,
              categoryName: sharingItem.categoryName,
            },
            buildAffiliateProductUrl(myHandle, sharingItem.productSlug)
          )}
          quote={`${sharingItem.productName} (${formatPriceLabel(sharingItem.effectivePriceUsd ?? 0)}) en NOVA MODA`}
          image={sharingItem.primaryImage}
          previewImagePath={buildSharePreviewImagePath({
            product: sharingItem.productSlug || sharingItem.productId,
          })}
          isAffiliateLink={true}
        />
      )}
    </div>
  );
}
