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
import {
  ZoomableThumb,
  type PreviewImageData,
} from "@/components/admin/ImagePreviewModal";
import { ShareModal } from "@/components/shop/ShareModal";
import {
  fetchMyAffiliations,
  unsubscribeAffiliate,
  type AdminSellerProfile,
  type MyAffiliationItem,
} from "@/lib/admin-api";
import { formatPrice, formatPriceLabel } from "@/lib/format";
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
        <ul className="space-y-2.5">
          {items.map((item) => {
            const available = item.productIsActive && item.allowAffiliates;
            const isSelected = selectedProductIds.includes(item.productId);
            const commissionLabel = formatCommissionText(
              item.commissionType,
              item.commissionValue,
              item.effectivePriceUsd ?? undefined
            );
            const shareUrl = myHandle
              ? buildAffiliateProductUrl(myHandle, item.productSlug)
              : "";

            return (
              <li
                key={item.id}
                className={`flex flex-col gap-3 rounded-2xl border bg-card p-3.5 sm:flex-row sm:items-center ${
                  !available
                    ? "border-amber-200 bg-amber-50/40"
                    : isSelected
                      ? "border-camel ring-1 ring-camel/30"
                      : "border-border"
                }`}
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  {available && (
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleSelect(item.productId)}
                      aria-label={`Seleccionar ${item.productName} para compartir`}
                      className="h-4 w-4 shrink-0 accent-[#8F6A4B]"
                    />
                  )}
                  <ZoomableThumb
                    src={item.primaryImage}
                    alt={item.productName}
                    onPreview={onPreviewImage}
                    className="h-14 w-14 rounded-xl"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-camel-deep">
                        {item.categoryName}
                      </span>
                      {commissionLabel && available ? (
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10.5px] font-bold text-emerald-800">
                          Comisión: {commissionLabel}
                        </span>
                      ) : (
                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10.5px] font-bold text-amber-900">
                          {!item.productIsActive
                            ? "Producto pausado"
                            : "Afiliados desactivados por el dueño"}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-sm font-bold text-foreground">
                      {item.productName}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                      <span>
                        Dueño:{" "}
                        {item.ownerHandle ? (
                          <Link
                            href={`/vendedor/${encodeURIComponent(item.ownerHandle)}`}
                            className="font-semibold text-camel-deep hover:underline"
                          >
                            {item.ownerDisplayName} (@{item.ownerHandle})
                          </Link>
                        ) : (
                          <span className="font-semibold text-foreground/80">
                            {item.ownerDisplayName}
                          </span>
                        )}
                      </span>
                      <span>·</span>
                      <span className="font-semibold text-foreground tabular-nums">
                        {item.effectivePriceUsd && item.effectivePriceUsd > 0
                          ? formatPrice(item.effectivePriceUsd)
                          : formatPriceLabel(0)}
                      </span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1 text-muted-foreground">
                        <MessageCircle className="h-3 w-3 text-emerald-600" />
                        {item.ownerAffiliateOrderRouting === "affiliate"
                          ? "WhatsApp directo a ti"
                          : "WhatsApp al dueño (con alerta para ti)"}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-1.5 border-t border-zinc-100 pt-2.5 sm:border-t-0 sm:pt-0">
                  {available && shareUrl && (
                    <>
                      <button
                        type="button"
                        onClick={() => setSharingItem(item)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-3.5 text-xs font-semibold text-white transition hover:bg-foreground/90"
                      >
                        <Share2 className="h-3.5 w-3.5" />
                        Compartir
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void copyText(
                            shareUrl,
                            `Enlace de afiliado copiado para “${item.productName}”`
                          )
                        }
                        title="Copiar enlace de afiliado"
                        className="inline-flex h-9 items-center gap-1 rounded-full border border-camel/40 bg-secondary px-3 text-xs font-semibold text-foreground transition hover:bg-accent"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        Copiar
                      </button>
                    </>
                  )}
                  <Link
                    href={`/producto/${encodeURIComponent(item.productSlug)}`}
                    className="inline-flex h-9 items-center gap-1 rounded-full border border-border bg-card px-3 text-xs font-semibold text-foreground/80 hover:bg-secondary/40"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Ver
                  </Link>
                  <button
                    type="button"
                    onClick={() => void handleUnsubscribe(item)}
                    disabled={removingId === item.productId}
                    title="Dejar de ser afiliado de este producto"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-rose-200 bg-rose-50 text-rose-600 transition hover:bg-rose-100 disabled:opacity-50"
                  >
                    {removingId === item.productId ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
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
