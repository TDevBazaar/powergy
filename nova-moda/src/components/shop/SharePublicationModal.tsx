"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import {
  Check,
  CheckSquare,
  Copy,
  Download,
  ExternalLink,
  Handshake,
  Image as ImageIcon,
  ListChecks,
  Loader2,
  Search,
  Share2,
  Square,
  Store,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { AdminModal } from "@/components/admin/AdminModal";
import { FacebookIcon, WhatsAppIcon } from "@/components/shop/ShareModal";
import {
  fetchAllAdminProducts,
  fetchMyAffiliations,
  type AdminSellerProfile,
} from "@/lib/admin-api";
import { formatPriceLabel } from "@/lib/format";
import {
  MAX_SELECTED_SHARE_PRODUCTS,
  buildFacebookShareUrl,
  buildPublicationShareMessage,
  buildSellerPublicationUrl,
  buildShareImageFileName,
  buildSharePreviewImagePath,
  buildWhatsAppShareUrl,
  canNativeShareImageFiles,
  downloadShareImageAsset,
  fetchSharePreviewAsset,
  shareImageFileNative,
  type LoadedShareImage,
} from "@/lib/share";

const emptySubscribe = () => () => {};
const getServerFalse = () => false;

export interface ShareableCatalogItem {
  id: string;
  slug: string;
  name: string;
  price: number;
  image: string;
  categoryName: string;
  source: "own" | "affiliate";
}

interface SharePublicationModalProps {
  open: boolean;
  onClose: () => void;
  token?: string;
  sellerProfile?: AdminSellerProfile | null;
  sellerHandle?: string;
  sellerName?: string;
  prefetchedOwnProducts?: ShareableCatalogItem[];
  prefetchedAffiliateProducts?: ShareableCatalogItem[];
  initialMode?: "all" | "selected";
  initialSource?: "own" | "affiliate";
  initialSelectedIds?: string[];
  onRequireHandle?: () => void;
}

function SharePublicationModalBody({
  onClose,
  token,
  sellerProfile,
  sellerHandle,
  sellerName,
  prefetchedOwnProducts,
  prefetchedAffiliateProducts,
  initialMode = "all",
  initialSource = "own",
  initialSelectedIds = [],
  onRequireHandle,
}: Omit<SharePublicationModalProps, "open">) {
  const effectiveHandle = (sellerHandle || sellerProfile?.handle || "").trim();
  const effectiveName =
    (sellerName || sellerProfile?.displayName || "").trim() ||
    (effectiveHandle ? `@${effectiveHandle}` : "Mi tienda");

  const [mode, setMode] = useState<"all" | "selected">(
    initialSelectedIds.length > 0 ? "selected" : initialMode
  );
  const [source, setSource] = useState<"own" | "affiliate">(initialSource);
  const [customTitle, setCustomTitle] = useState("");
  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>(
    initialSelectedIds.slice(0, MAX_SELECTED_SHARE_PRODUCTS)
  );
  const [fetchedOwn, setFetchedOwn] = useState<ShareableCatalogItem[] | null>(
    null
  );
  const [fetchedAffiliate, setFetchedAffiliate] = useState<
    ShareableCatalogItem[] | null
  >(null);
  const [loadedToken, setLoadedToken] = useState("");
  const [copiedKey, setCopiedKey] = useState<"url" | "msg" | null>(null);
  const [debouncedPreviewPath, setDebouncedPreviewPath] = useState("");
  const [previewAsset, setPreviewAsset] = useState<LoadedShareImage | null>(
    null
  );
  const [failedPreviewPath, setFailedPreviewPath] = useState("");
  const [sharingImage, setSharingImage] = useState(false);

  const canShareFiles = useSyncExternalStore(
    emptySubscribe,
    canNativeShareImageFiles,
    getServerFalse
  );

  const needsFetch = Boolean(
    token && (!prefetchedOwnProducts || !prefetchedAffiliateProducts)
  );
  const loadingItems = needsFetch && loadedToken !== token;

  useEffect(() => {
    if (!needsFetch || !token) return;

    let active = true;
    const controller = new AbortController();
    const currentToken = token;

    Promise.all([
      prefetchedOwnProducts
        ? Promise.resolve(prefetchedOwnProducts)
        : fetchAllAdminProducts(currentToken, controller.signal).then((rows) =>
            rows
              .filter((p) => p.isActive && !p.moderated_at)
              .map<ShareableCatalogItem>((p) => ({
                id: p.id,
                slug: p.slug,
                name: p.name,
                price: p.price_usd ?? 0,
                image: p.primary_image ?? "",
                categoryName: p.category,
                source: "own",
              }))
          ),
      prefetchedAffiliateProducts
        ? Promise.resolve(prefetchedAffiliateProducts)
        : fetchMyAffiliations(currentToken, controller.signal).then((rows) =>
            rows
              .filter((a) => a.productIsActive && a.allowAffiliates)
              .map<ShareableCatalogItem>((a) => ({
                id: a.productId,
                slug: a.productSlug,
                name: a.productName,
                price: a.effectivePriceUsd ?? 0,
                image: a.primaryImage ?? "",
                categoryName: a.categoryName,
                source: "affiliate",
              }))
          ),
    ])
      .then(([own, aff]) => {
        if (!active) return;
        setFetchedOwn(own);
        setFetchedAffiliate(aff);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadedToken(currentToken);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [needsFetch, token, prefetchedOwnProducts, prefetchedAffiliateProducts]);

  const ownItems = useMemo(
    () => prefetchedOwnProducts ?? fetchedOwn ?? [],
    [prefetchedOwnProducts, fetchedOwn]
  );
  const affiliateItems = useMemo(
    () => prefetchedAffiliateProducts ?? fetchedAffiliate ?? [],
    [prefetchedAffiliateProducts, fetchedAffiliate]
  );

  const allItemsById = useMemo(() => {
    const map = new Map<string, ShareableCatalogItem>();
    for (const item of ownItems) map.set(item.id, item);
    for (const item of affiliateItems) {
      if (!map.has(item.id)) map.set(item.id, item);
    }
    return map;
  }, [ownItems, affiliateItems]);

  const currentList = source === "affiliate" ? affiliateItems : ownItems;

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return currentList;
    return currentList.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.categoryName.toLowerCase().includes(q)
    );
  }, [currentList, search]);

  const selectedItems = useMemo(
    () =>
      selectedIds
        .map((id) => allItemsById.get(id))
        .filter((item): item is ShareableCatalogItem => Boolean(item)),
    [selectedIds, allItemsById]
  );

  const selectionIncludesAffiliate = useMemo(
    () =>
      mode === "selected"
        ? selectedItems.some((item) => item.source === "affiliate") ||
          source === "affiliate"
        : source === "affiliate",
    [mode, selectedItems, source]
  );

  const shareUrl = useMemo(() => {
    if (!effectiveHandle) return "";
    if (mode === "selected") {
      return buildSellerPublicationUrl(effectiveHandle, {
        productIds: selectedIds,
        title: customTitle,
        affiliateHandle: selectionIncludesAffiliate ? effectiveHandle : null,
      });
    }
    return buildSellerPublicationUrl(effectiveHandle, {
      tab: source === "affiliate" ? "afiliados" : "publicados",
      affiliateHandle: source === "affiliate" ? effectiveHandle : null,
    });
  }, [
    effectiveHandle,
    mode,
    selectedIds,
    customTitle,
    source,
    selectionIncludesAffiliate,
  ]);

  const ogPreviewPath = useMemo(() => {
    if (!effectiveHandle) return "";
    return buildSharePreviewImagePath({
      handle: effectiveHandle,
      productIds: mode === "selected" ? selectedIds : undefined,
      title: mode === "selected" ? customTitle : undefined,
      tab:
        mode === "all" && source === "affiliate" ? "afiliados" : "publicados",
    });
  }, [effectiveHandle, mode, selectedIds, customTitle, source]);

  useEffect(() => {
    if (!ogPreviewPath) return;
    if (mode === "selected" && selectedIds.length === 0) return;
    const controller = new AbortController();
    const currentPreview = ogPreviewPath;
    const currentUrl = shareUrl;
    const timer = window.setTimeout(() => {
      setDebouncedPreviewPath(currentPreview);
      if (currentUrl) {
        void fetch(currentUrl, {
          signal: controller.signal,
          credentials: "omit",
        }).catch(() => {});
      }
    }, 300);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [ogPreviewPath, shareUrl, mode, selectedIds.length]);

  useEffect(() => {
    if (!debouncedPreviewPath) return;
    let cancelled = false;
    const controller = new AbortController();
    const targetPath = debouncedPreviewPath;
    const fileName = buildShareImageFileName(
      customTitle || `catalogo-${effectiveHandle || "novamoda"}`,
      "novamoda-catalogo"
    );

    fetchSharePreviewAsset(targetPath, fileName, controller.signal)
      .then((asset) => {
        if (cancelled) {
          URL.revokeObjectURL(asset.objectUrl);
          return;
        }
        setPreviewAsset(asset);
      })
      .catch((err) => {
        if (
          cancelled ||
          (err instanceof DOMException && err.name === "AbortError")
        ) {
          return;
        }
        setFailedPreviewPath(targetPath);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [debouncedPreviewPath, customTitle, effectiveHandle]);

  useEffect(() => {
    return () => {
      if (previewAsset) {
        URL.revokeObjectURL(previewAsset.objectUrl);
      }
    };
  }, [previewAsset]);

  const shareMessage = useMemo(() => {
    if (!shareUrl) return "";
    const productsForMsg =
      mode === "selected"
        ? selectedItems
        : source === "affiliate"
          ? affiliateItems
          : ownItems;

    return buildPublicationShareMessage(
      {
        sellerName: effectiveName,
        title: mode === "selected" ? customTitle : null,
        products: productsForMsg.map((p) => ({ name: p.name, price: p.price })),
        totalCount: productsForMsg.length,
        isSelection: mode === "selected",
        isAffiliateShowcase: mode === "all" && source === "affiliate",
      },
      shareUrl
    );
  }, [
    shareUrl,
    mode,
    selectedItems,
    source,
    affiliateItems,
    ownItems,
    effectiveName,
    customTitle,
  ]);

  const canShare =
    Boolean(effectiveHandle && shareUrl) &&
    (mode === "all" || selectedIds.length > 0);

  const toggleProduct = (id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      if (prev.length >= MAX_SELECTED_SHARE_PRODUCTS) {
        toast.info(
          `Puedes seleccionar hasta ${MAX_SELECTED_SHARE_PRODUCTS} productos por publicación.`
        );
        return prev;
      }
      return [...prev, id];
    });
  };

  const toggleSelectVisible = () => {
    const visibleIds = filteredList.map((item) => item.id);
    if (visibleIds.length === 0) return;
    const allVisibleSelected = visibleIds.every((id) =>
      selectedIds.includes(id)
    );
    if (allVisibleSelected) {
      setSelectedIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
      return;
    }
    setSelectedIds((prev) => {
      const merged = [...prev];
      for (const id of visibleIds) {
        if (!merged.includes(id)) {
          if (merged.length >= MAX_SELECTED_SHARE_PRODUCTS) break;
          merged.push(id);
        }
      }
      return merged;
    });
  };

  const copyValue = async (
    value: string,
    key: "url" | "msg",
    label: string
  ) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      toast.success(label);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      toast.info("Copia manualmente:", { description: value });
    }
  };

  if (!effectiveHandle) {
    return (
      <div className="rounded-2xl border border-camel/40 bg-secondary/60 p-5 text-center">
        <p className="text-sm font-bold text-foreground">
          Configura primero tu @usuario público
        </p>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          Necesitas un <span className="font-mono font-semibold">@usuario</span>{" "}
          en tu perfil para generar el enlace compartible de tu tienda y tus
          publicaciones.
        </p>
        {onRequireHandle && (
          <button
            type="button"
            onClick={() => {
              onClose();
              onRequireHandle();
            }}
            className="mt-4 inline-flex h-9 items-center rounded-full bg-primary px-5 text-xs font-semibold text-primary-foreground hover:bg-foreground/90"
          >
            Ir a Mi perfil
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => setMode("all")}
          className={`flex items-start gap-3 rounded-2xl border p-3.5 text-left transition ${
            mode === "all"
              ? "border-camel bg-secondary/70 ring-1 ring-camel/30"
              : "border-border bg-card hover:bg-secondary/40"
          }`}
        >
          <span
            className={`mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
              mode === "all"
                ? "bg-primary text-primary-foreground"
                : "bg-secondary text-camel-deep"
            }`}
          >
            <Store className="h-4 w-4" />
          </span>
          <div>
            <p className="text-xs font-bold text-foreground">
              Todos mis productos
            </p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
              Enlace a tu perfil completo con todos tus artículos activos.
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setMode("selected")}
          className={`flex items-start gap-3 rounded-2xl border p-3.5 text-left transition ${
            mode === "selected"
              ? "border-camel bg-secondary/70 ring-1 ring-camel/30"
              : "border-border bg-card hover:bg-secondary/40"
          }`}
        >
          <span
            className={`mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
              mode === "selected"
                ? "bg-primary text-primary-foreground"
                : "bg-secondary text-camel-deep"
            }`}
          >
            <ListChecks className="h-4 w-4" />
          </span>
          <div>
            <p className="text-xs font-bold text-foreground">
              Solo los que yo seleccione
              {selectedIds.length > 0 && (
                <span className="ml-1.5 rounded-full bg-camel px-1.5 py-0.5 text-[10px] text-white">
                  {selectedIds.length}
                </span>
              )}
            </p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
              Crea un enlace enfocado únicamente en los productos de esta
              publicación.
            </p>
          </div>
        </button>
      </div>

      {(affiliateItems.length > 0 || source === "affiliate") && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSource("own")}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              source === "own"
                ? "bg-primary text-primary-foreground"
                : "border border-input bg-card text-foreground hover:bg-secondary"
            }`}
          >
            <Store className="h-3.5 w-3.5" />
            Mis productos ({ownItems.length})
          </button>
          <button
            type="button"
            onClick={() => setSource("affiliate")}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              source === "affiliate"
                ? "bg-emerald-700 text-white"
                : "border border-input bg-card text-foreground hover:bg-emerald-50"
            }`}
          >
            <Handshake className="h-3.5 w-3.5" />
            Mis afiliados ({affiliateItems.length})
          </button>
        </div>
      )}

      {mode === "selected" && (
        <div className="space-y-3 rounded-2xl border border-border bg-secondary/40 p-3.5">
          <div>
            <label
              htmlFor="nova-share-pub-title"
              className="block text-[11px] font-bold uppercase tracking-wider text-muted-foreground"
            >
              Título de la publicación (opcional)
            </label>
            <input
              id="nova-share-pub-title"
              type="text"
              maxLength={80}
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              placeholder="Ej. Ofertas de hoy · Nueva colección"
              className="mt-1 h-9 w-full rounded-xl border border-input bg-card px-3 text-xs text-foreground focus:border-camel focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-44 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar producto para incluir..."
                className="h-9 w-full rounded-full border border-input bg-card pl-8 pr-8 text-xs text-foreground focus:border-camel focus:outline-none"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label="Limpiar búsqueda"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground hover:bg-secondary"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>

            {filteredList.length > 0 && (
              <button
                type="button"
                onClick={toggleSelectVisible}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-input bg-card px-3 text-xs font-semibold text-foreground hover:bg-secondary"
              >
                {filteredList.every((item) => selectedIds.includes(item.id)) ? (
                  <>
                    <CheckSquare className="h-3.5 w-3.5 text-camel-deep" />
                    Quitar visibles
                  </>
                ) : (
                  <>
                    <Square className="h-3.5 w-3.5" />
                    Marcar visibles
                  </>
                )}
              </button>
            )}

            {selectedIds.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="inline-flex h-9 items-center rounded-full border border-input bg-card px-3 text-xs font-semibold text-muted-foreground hover:border-destructive/40 hover:text-destructive"
              >
                Limpiar ({selectedIds.length})
              </button>
            )}
          </div>

          <div className="flex items-center justify-between text-[11px] font-semibold text-muted-foreground">
            <span>
              Seleccionados: {selectedIds.length} / {MAX_SELECTED_SHARE_PRODUCTS}
            </span>
            {selectionIncludesAffiliate && (
              <span className="inline-flex items-center gap-1 text-emerald-800">
                <Handshake className="h-3 w-3" />
                Incluye tu código ?aff=@{effectiveHandle}
              </span>
            )}
          </div>

          {loadingItems ? (
            <div className="flex items-center justify-center py-8 text-xs text-muted-foreground">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-camel-deep" />
              Cargando tus productos activos…
            </div>
          ) : filteredList.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border bg-card py-6 text-center text-xs text-muted-foreground">
              {currentList.length === 0
                ? source === "affiliate"
                  ? "Aún no tienes productos afiliados activos."
                  : "Aún no tienes productos publicados activos."
                : "Ningún producto coincide con tu búsqueda."}
            </p>
          ) : (
            <ul className="nice-scroll max-h-56 space-y-1.5 overflow-y-auto pr-1">
              {filteredList.map((item) => {
                const checked = selectedIds.includes(item.id);
                return (
                  <li key={item.id}>
                    <label
                      className={`flex cursor-pointer items-center gap-2.5 rounded-xl border p-2 transition ${
                        checked
                          ? "border-camel bg-secondary/80"
                          : "border-border bg-card hover:bg-secondary/40"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleProduct(item.id)}
                        className="h-4 w-4 shrink-0 accent-[#8F6A4B]"
                      />
                      {item.image ? (
                        <img
                          src={item.image}
                          alt={item.name}
                          className="h-10 w-10 shrink-0 rounded-lg border border-border object-cover"
                        />
                      ) : (
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-xs font-bold text-camel-deep">
                          {item.name.slice(0, 1).toUpperCase()}
                        </span>
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-bold text-foreground">
                          {item.name}
                        </span>
                        <span className="block truncate text-[11px] text-muted-foreground">
                          {item.categoryName}
                        </span>
                      </span>
                      <span className="shrink-0 text-xs font-bold text-foreground tabular-nums">
                        {formatPriceLabel(item.price)}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      <div className="space-y-3 rounded-2xl border border-border bg-background p-3.5">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            {mode === "selected"
              ? "Enlace de tu publicación seleccionada"
              : source === "affiliate"
                ? "Enlace de tu vitrina de afiliados"
                : "Enlace de todos tus productos"}
          </p>
          {canShare && (
            <a
              href={shareUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-camel-deep hover:underline"
            >
              Ver vista previa
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>

        {mode === "selected" && selectedIds.length === 0 ? (
          <p className="rounded-xl bg-secondary px-3 py-2 text-xs font-medium text-camel-deep">
            Marca al menos un producto arriba para generar el enlace de esta
            publicación.
          </p>
        ) : (
          <>
            {(() => {
              const isSynced = Boolean(
                ogPreviewPath && debouncedPreviewPath === ogPreviewPath
              );
              const activeAsset =
                isSynced && previewAsset?.path === debouncedPreviewPath
                  ? previewAsset
                  : null;
              const isReady = Boolean(activeAsset);
              const isFailed =
                isSynced &&
                failedPreviewPath === debouncedPreviewPath &&
                !activeAsset;
              const isLoadingPreview =
                Boolean(ogPreviewPath) && !isReady && !isFailed;
              const waHref = buildWhatsAppShareUrl(shareMessage);
              const fbHref = buildFacebookShareUrl(
                shareUrl,
                customTitle ||
                  (mode === "selected"
                    ? `Selección de ${effectiveName} (${selectedIds.length} productos)`
                    : `Catálogo de ${effectiveName} en NOVA MODA`)
              );

              const handleSharePubImage = async () => {
                if (!activeAsset || sharingImage) return;
                setSharingImage(true);
                try {
                  const res = await shareImageFileNative({
                    file: activeAsset.file,
                    title: customTitle || `Catálogo de ${effectiveName}`,
                    text: shareMessage,
                  });
                  if (res === "unsupported") {
                    window.open(waHref, "_blank", "noopener,noreferrer");
                  }
                } finally {
                  setSharingImage(false);
                }
              };

              const handleDownloadPubImage = () => {
                if (!activeAsset) return;
                downloadShareImageAsset(activeAsset);
                toast.success(
                  "Imagen guardada (lista para enviar en WhatsApp o redes)"
                );
              };

              return (
                <>
                  {ogPreviewPath && (
                    <div className="overflow-hidden rounded-2xl border border-border bg-secondary/40">
                      <div className="flex items-center justify-between gap-2 border-b border-border/70 px-3 py-1.5 text-[10.5px] font-semibold text-muted-foreground">
                        <span>Tarjeta visual lista para compartir</span>
                        <div className="flex items-center gap-2">
                          {isReady && (
                            <button
                              type="button"
                              onClick={handleDownloadPubImage}
                              className="inline-flex items-center gap-1 rounded-full bg-card px-2 py-0.5 text-[10.5px] font-semibold text-foreground shadow-2xs ring-1 ring-border transition hover:bg-secondary"
                            >
                              <Download className="h-3 w-3" />
                              Guardar
                            </button>
                          )}
                          {isReady ? (
                            <span className="text-emerald-700">Lista ✓</span>
                          ) : isFailed ? (
                            <span>Sin imagen</span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-camel-deep">
                              <Loader2 className="h-3 w-3 animate-spin" />
                              Preparando…
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="relative aspect-[800/420] w-full bg-secondary/60">
                        {isLoadingPreview && (
                          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-secondary/75 text-xs font-medium text-muted-foreground">
                            <Loader2 className="h-6 w-6 animate-spin text-camel-deep" />
                            <span>Generando minicatálogo…</span>
                          </div>
                        )}
                        {isFailed ? (
                          <div className="flex h-full w-full items-center justify-center px-4 text-center text-xs text-muted-foreground">
                            No se pudo cargar la tarjeta, pero el enlace funciona correctamente.
                          </div>
                        ) : activeAsset ? (
                          <img
                            src={activeAsset.objectUrl}
                            alt="Vista previa de tu publicación"
                            className="h-full w-full object-cover"
                          />
                        ) : null}
                      </div>
                    </div>
                  )}

                  <p className="break-all rounded-xl border border-border bg-card px-3 py-2 font-mono text-[11px] text-foreground">
                    {shareUrl}
                  </p>

                  {canShareFiles && ogPreviewPath && !isFailed ? (
                    <div className="space-y-2.5">
                      <button
                        type="button"
                        onClick={() => void handleSharePubImage()}
                        disabled={!isReady || sharingImage}
                        className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#25D366] px-4 text-xs font-bold text-white shadow-card transition hover:bg-[#1FB858] disabled:opacity-65"
                      >
                        {isLoadingPreview || sharingImage ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <ImageIcon className="h-4 w-4" />
                        )}
                        {isLoadingPreview
                          ? "Generando imagen…"
                          : "Enviar imagen directo (WhatsApp / Estados / Redes)"}
                      </button>

                      <div className="grid grid-cols-2 gap-2">
                        <a
                          href={waHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50/80 px-3 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100"
                        >
                          <WhatsAppIcon className="h-3.5 w-3.5" />
                          Solo enlace WA
                        </a>

                        <a
                          href={fbHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-[#1877F2] px-3 text-xs font-bold text-white shadow-card transition hover:bg-[#1465CE]"
                        >
                          <FacebookIcon className="h-3.5 w-3.5" />
                          Facebook
                        </a>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <a
                        href={waHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#25D366] px-4 text-xs font-bold text-white shadow-card transition hover:bg-[#1FB858]"
                      >
                        <WhatsAppIcon className="h-4 w-4" />
                        Compartir por WhatsApp
                      </a>

                      <a
                        href={fbHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#1877F2] px-4 text-xs font-bold text-white shadow-card transition hover:bg-[#1465CE]"
                      >
                        <FacebookIcon className="h-4 w-4" />
                        Compartir en Facebook
                      </a>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void copyValue(
                          shareUrl,
                          "url",
                          "Enlace copiado al portapapeles"
                        )
                      }
                      className="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground transition hover:bg-foreground/90"
                    >
                      {copiedKey === "url" ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copiedKey === "url" ? "Copiado" : "Copiar enlace"}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        void copyValue(
                          shareMessage,
                          "msg",
                          "Texto con lista de productos y enlace copiado"
                        )
                      }
                      className="inline-flex h-9 items-center gap-1.5 rounded-full border border-input bg-card px-4 text-xs font-semibold text-foreground transition hover:border-camel hover:bg-secondary"
                    >
                      {copiedKey === "msg" ? (
                        <Check className="h-3.5 w-3.5 text-emerald-700" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      Copiar texto + enlace
                    </button>

                    {isReady && (
                      <button
                        type="button"
                        onClick={handleDownloadPubImage}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full border border-input bg-card px-3.5 text-xs font-semibold text-foreground transition hover:border-camel hover:bg-secondary"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Descargar imagen
                      </button>
                    )}
                  </div>
                </>
              );
            })()}
          </>
        )}
      </div>
    </div>
  );
}

export function SharePublicationModal({
  open,
  onClose,
  ...rest
}: SharePublicationModalProps) {
  return (
    <AdminModal
      open={open}
      onClose={onClose}
      maxWidthClass="max-w-2xl"
      title={
        <span className="inline-flex items-center gap-2">
          <Share2 className="h-5 w-5 text-camel-deep" />
          Compartir tu catálogo o selección
        </span>
      }
      description="Comparte el enlace con todos tus productos o selecciona únicamente los que quieres mostrar en esta publicación de Facebook o WhatsApp."
    >
      {open ? <SharePublicationModalBody onClose={onClose} {...rest} /> : null}
    </AdminModal>
  );
}
