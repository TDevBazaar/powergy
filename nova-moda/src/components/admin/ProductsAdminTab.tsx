"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ArrowUpCircle,
  Clock,
  Handshake,
  ImageDown,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Share2,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Store,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { AdminModal } from "@/components/admin/AdminModal";
import { OptimizeCatalogImagesDialog } from "@/components/admin/OptimizeCatalogImagesDialog";
import {
  ZoomableThumb,
  type PreviewImageData,
} from "@/components/admin/ImagePreviewModal";
import { LazyImage } from "@/components/shop/LazyImage";
import { PaginationControls } from "@/components/shop/PaginationControls";
import { ShareModal } from "@/components/shop/ShareModal";
import {
  buildProductPayloadFromApi,
  createProduct,
  deactivateProduct,
  fetchAdminProducts,
  renewProducts,
  updateProduct,
  type AdminProductSort,
  type AdminProductVisibility,
} from "@/lib/admin-api";
import {
  calculateDiscountedPrice,
  formatPrice,
  formatPriceLabel,
} from "@/lib/format";
import {
  MAX_SOURCE_IMAGE_BYTES,
  fetchRemoteImageBlob,
  formatFileSize,
  inspectRemoteImageWeight,
  isHeavyImageMeta,
  isSupportedImageFile,
  optimizeImageBlob,
  uploadOptimizedImageToStorage,
} from "@/lib/image-upload";
import {
  NOVA_STORE,
  formatCommissionText,
  slugify,
  type AffiliateCommissionType,
  type ApiCategory,
  type ApiProduct,
} from "@/lib/powergy-api";
import {
  buildProductShareMessage,
  buildProductShareUrl,
  buildSharePreviewImagePath,
} from "@/lib/share";
import { STORAGE_BUCKET } from "@/lib/supabase";

const ADMIN_PAGE_SIZE = 20;

interface ProductForm {
  id: string | null;
  slug: string;
  originalName: string;
  name: string;
  categoryId: string;
  subcategory: string;
  brand: string;
  model: string;
  price: string;
  image: string;
  specifications: string;
  onSale: boolean;
  discountPercent: string;
  warranty: boolean;
  transport: boolean;
  invoice: boolean;
  topVentas: boolean;
  active: boolean;
  allowAffiliates: boolean;
  affiliateCommissionType: AffiliateCommissionType;
  affiliateCommissionValue: string;
}

const emptyProduct: ProductForm = {
  id: null,
  slug: "",
  originalName: "",
  name: "",
  categoryId: "",
  subcategory: "",
  brand: "",
  model: "",
  price: "",
  image: "",
  specifications: "",
  onSale: false,
  discountPercent: "",
  warranty: false,
  transport: false,
  invoice: false,
  topVentas: false,
  active: true,
  allowAffiliates: false,
  affiliateCommissionType: "percent",
  affiliateCommissionValue: "10",
};

interface ProductsAdminTabProps {
  token: string;
  supabase: SupabaseClient | null;
  categories: ApiCategory[];
  isSuperAdmin: boolean;
  isSuspended: boolean;
  storageFolder: string;
  refreshTick: number;
  onMutated: () => void;
  onTotalUpdated?: (total: number) => void;
  onImagesDiscovered: (entries: Record<string, string>) => void;
  onPreviewImage: (image: PreviewImageData) => void;
  onSharePublication?: (selectedIds?: string[]) => void;
  onGoToCategories?: () => void;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Ocurrió un error inesperado.";
}

function isValidImageReference(raw: string): boolean {
  const clean = raw.trim();
  if (!clean || clean.length > 1000 || /\s/.test(clean)) return false;
  if (clean.startsWith("/")) {
    return !clean.startsWith("//") && !clean.includes("..");
  }
  try {
    const parsed = new URL(clean);
    return (
      (parsed.protocol === "https:" || parsed.protocol === "http:") &&
      Boolean(parsed.hostname)
    );
  } catch {
    return false;
  }
}

function parseStrictNonNegativeNumber(raw: string): number | null {
  const clean = raw.trim().replace(",", ".");
  if (!/^\d+(?:\.\d{1,2})?$/.test(clean)) return null;
  const num = Number(clean);
  return Number.isFinite(num) ? num : null;
}

function getRenewalStatus(
  p: ApiProduct,
  nowMs: number
): { canRenew: boolean; label: string; shortLabel: string } {
  if (!p.isActive || p.moderated_at) {
    return {
      canRenew: false,
      label: "No renovable",
      shortLabel: p.moderated_at ? "Retirado" : "Oculto",
    };
  }
  const nextRaw = p.next_renewable_at;
  if (!nextRaw) {
    return {
      canRenew: Boolean(p.can_renew),
      label: "Listo para renovar",
      shortLabel: "Renovar",
    };
  }
  const nextMs = new Date(nextRaw).getTime();
  if (!Number.isFinite(nextMs) || nextMs <= nowMs) {
    return {
      canRenew: true,
      label: "Listo para renovar",
      shortLabel: "Renovar",
    };
  }
  const diffMin = Math.max(1, Math.ceil((nextMs - nowMs) / 60000));
  const hours = Math.floor(diffMin / 60);
  const mins = diffMin % 60;
  return {
    canRenew: false,
    label: hours > 0 ? `Disponible en ${hours}h ${mins}m` : `Disponible en ${mins}m`,
    shortLabel: hours > 0 ? `${hours}h` : `${mins}m`,
  };
}

export function ProductsAdminTab({
  token,
  supabase,
  categories,
  isSuperAdmin,
  isSuspended,
  storageFolder,
  refreshTick,
  onMutated,
  onTotalUpdated,
  onImagesDiscovered,
  onPreviewImage,
  onSharePublication,
  onGoToCategories,
}: ProductsAdminTabProps) {
  const [products, setProducts] = useState<ApiProduct[]>([]);
  const [page, setPage] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loadedKey, setLoadedKey] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [sharingProduct, setSharingProduct] = useState<ApiProduct | null>(null);

  // Selección y renovación 24h
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [renewingMode, setRenewingMode] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [visibility, setVisibility] = useState<AdminProductVisibility>("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [priceFilter, setPriceFilter] = useState<"all" | "priced" | "unpriced">(
    "all"
  );
  const [tagFilter, setTagFilter] = useState<
    "all" | "onSale" | "featured" | "affiliates"
  >("all");
  const [sort, setSort] = useState<AdminProductSort>("recientes");
  const [showFilters, setShowFilters] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<ProductForm>(emptyProduct);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [optimizingCurrent, setOptimizingCurrent] = useState(false);
  const [optimizeDialogOpen, setOptimizeDialogOpen] = useState(false);

  const [imageWeightInfo, setImageWeightInfo] = useState<{
    url: string;
    bytes: number | null;
    contentType: string | null;
    checking: boolean;
  } | null>(null);
  const lastUploadedWeightRef = useRef<{
    url: string;
    bytes: number;
    contentType: string;
  } | null>(null);
  const productsTopRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const interval = window.setInterval(() => setNowMs(Date.now()), 60000);
    return () => window.clearInterval(interval);
  }, []);

  const activeCategories = useMemo(
    () => categories.filter((c) => c.isActive),
    [categories]
  );

  const hasFilters = Boolean(
    debouncedQuery ||
      visibility !== "all" ||
      categoryFilter !== "all" ||
      priceFilter !== "all" ||
      tagFilter !== "all"
  );

  useEffect(() => {
    const clean = query.trim();
    if (clean === debouncedQuery) return;
    const timer = window.setTimeout(() => {
      setDebouncedQuery(clean);
      setPage(1);
    }, 260);
    return () => window.clearTimeout(timer);
  }, [query, debouncedQuery]);

  const productsRequestKey = `${token}|${debouncedQuery}|${categoryFilter}|${visibility}|${priceFilter}|${tagFilter}|${sort}|${page}|${refreshTick}`;
  const loading = Boolean(token) && loadedKey !== productsRequestKey;

  useEffect(() => {
    if (!token) return;
    let active = true;
    const controller = new AbortController();
    const key = productsRequestKey;

    fetchAdminProducts(token, {
      term: debouncedQuery,
      category: categoryFilter === "all" ? undefined : categoryFilter,
      visibility,
      hasPrice:
        priceFilter === "priced"
          ? true
          : priceFilter === "unpriced"
            ? false
            : undefined,
      onSale: tagFilter === "onSale" ? true : undefined,
      featured: tagFilter === "featured" ? true : undefined,
      allowAffiliates: tagFilter === "affiliates" ? true : undefined,
      sort,
      page,
      pageSize: ADMIN_PAGE_SIZE,
      signal: controller.signal,
    })
      .then((res) => {
        if (!active) return;
        const safePages = Math.max(1, res.totalPages);
        if (page > safePages) {
          setPage(safePages);
          return;
        }
        setErrorMsg("");
        setProducts(res.items);
        setSelectedIds((prev) =>
          prev.filter((id) => res.items.some((item) => item.id === id))
        );
        setTotalItems(res.totalItems);
        setTotalPages(safePages);
        if (!hasFilters) onTotalUpdated?.(res.totalItems);
        const imgs: Record<string, string> = {};
        for (const p of res.items) {
          if (p.primary_image) imgs[p.id] = p.primary_image;
        }
        onImagesDiscovered(imgs);
      })
      .catch((err) => {
        if (!active || (err instanceof DOMException && err.name === "AbortError")) {
          return;
        }
        setErrorMsg(errorMessage(err));
      })
      .finally(() => {
        if (active) setLoadedKey(key);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [
    token,
    debouncedQuery,
    categoryFilter,
    visibility,
    priceFilter,
    tagFilter,
    sort,
    page,
    refreshTick,
    hasFilters,
    productsRequestKey,
    onTotalUpdated,
    onImagesDiscovered,
  ]);

  useEffect(() => {
    const cleanUrl = form.image.trim();
    if (!modalOpen || !/^https?:\/\//i.test(cleanUrl)) {
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      const cached = lastUploadedWeightRef.current;
      if (cached && cached.url === cleanUrl) {
        setImageWeightInfo({
          url: cleanUrl,
          bytes: cached.bytes,
          contentType: cached.contentType,
          checking: false,
        });
        return;
      }

      setImageWeightInfo({
        url: cleanUrl,
        bytes: null,
        contentType: null,
        checking: true,
      });
      const weight = await inspectRemoteImageWeight(cleanUrl, controller.signal);
      if (controller.signal.aborted) return;
      if (!weight) {
        setImageWeightInfo(null);
        return;
      }
      setImageWeightInfo({
        url: cleanUrl,
        bytes: weight.bytes,
        contentType: weight.contentType,
        checking: false,
      });
    }, 240);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [modalOpen, form.image]);

  const activeOnPage = useMemo(
    () => products.filter((p) => p.isActive && !p.moderated_at),
    [products]
  );

  const selectedActiveIds = useMemo(
    () =>
      selectedIds.filter((id) =>
        activeOnPage.some((item) => item.id === id)
      ),
    [selectedIds, activeOnPage]
  );

  const selectedRenewableIds = useMemo(
    () =>
      selectedIds.filter((id) => {
        const prod = products.find((p) => p.id === id);
        return prod ? getRenewalStatus(prod, nowMs).canRenew : false;
      }),
    [selectedIds, products, nowMs]
  );

  const toggleSelectProduct = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAllActive = () => {
    const eligibleIds = activeOnPage.map((p) => p.id);
    if (eligibleIds.length === 0) return;
    const allSelected = eligibleIds.every((id) => selectedIds.includes(id));
    setSelectedIds(allSelected ? [] : eligibleIds);
  };

  const handleRenew = async (mode: "all" | "selected", ids?: string[]) => {
    if (renewingMode || isSuspended) return;
    if (mode === "selected" && (!ids || ids.length === 0)) {
      toast.info("Selecciona al menos un anuncio listo para renovar.");
      return;
    }
    const key =
      mode === "all" ? "all" : ids && ids.length === 1 ? ids[0] : "selected";
    setRenewingMode(key);
    try {
      const result = await renewProducts(token, {
        mode,
        productIds: mode === "selected" ? ids : undefined,
      });
      if (result.totalRenewed > 0) {
        toast.success(
          `${result.totalRenewed} ${result.totalRenewed === 1 ? "anuncio renovado" : "anuncios renovados"}`,
          {
            description:
              "Tus productos volvieron a posicionarse arriba en la tienda.",
          }
        );
        setSelectedIds([]);
        setNowMs(Date.now());
        onMutated();
      } else {
        const firstReason =
          result.skipped[0]?.reason ??
          "Todos tus anuncios están dentro del periodo de espera de 24 horas.";
        toast.info("No hubo anuncios listos para renovar", {
          description: firstReason,
        });
      }
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setRenewingMode(null);
    }
  };

  const openNew = () => {
    if (isSuspended) {
      toast.error("Tu cuenta está suspendida y no puede publicar anuncios ahora.");
      return;
    }
    setForm({
      ...emptyProduct,
      categoryId: activeCategories[0]?.id ?? "",
    });
    setModalOpen(true);
  };

  const openEdit = (p: ApiProduct) => {
    const basePrice = p.original_price_usd ?? p.price_usd;
    const activeDiscount =
      p.oferta && typeof p.discount_percent === "number" && p.discount_percent > 0
        ? String(Math.round(p.discount_percent))
        : "";
    setForm({
      id: p.id,
      slug: p.slug,
      originalName: p.name,
      name: p.name,
      categoryId: p.categoryId,
      subcategory: p.subcategory,
      brand: p.brand,
      model: p.model,
      price: basePrice === null ? "" : String(basePrice),
      image: p.primary_image,
      specifications: p.specifications,
      onSale: p.oferta,
      discountPercent: activeDiscount,
      warranty: p.garantia,
      transport: p.transporte,
      invoice: p.factura,
      topVentas: p.top_ventas || p.top_rank !== null,
      active: p.isActive,
      allowAffiliates: Boolean(p.allow_affiliates),
      affiliateCommissionType: p.affiliate_commission_type ?? "percent",
      affiliateCommissionValue:
        typeof p.affiliate_commission_value === "number" &&
        p.affiliate_commission_value > 0
          ? String(p.affiliate_commission_value)
          : "10",
    });
    setModalOpen(true);
  };

  const optimizeAndUploadBlob = async (blob: Blob, label: string) => {
    if (!supabase) return;
    const optimized = await optimizeImageBlob(blob);
    const { publicUrl } = await uploadOptimizedImageToStorage(
      supabase,
      STORAGE_BUCKET,
      storageFolder,
      optimized
    );
    lastUploadedWeightRef.current = {
      url: publicUrl,
      bytes: optimized.optimizedBytes,
      contentType: optimized.contentType,
    };
    setForm((prev) => ({ ...prev, image: publicUrl }));
    setImageWeightInfo({
      url: publicUrl,
      bytes: optimized.optimizedBytes,
      contentType: optimized.contentType,
      checking: false,
    });
    const savedBytes = optimized.originalBytes - optimized.optimizedBytes;
    const savedPct =
      optimized.originalBytes > 0
        ? Math.round((savedBytes / optimized.originalBytes) * 100)
        : 0;
    if (optimized.wasOptimized && savedBytes > 0 && savedPct >= 5) {
      toast.success(
        `${label} (${formatFileSize(optimized.originalBytes)} → ${formatFileSize(optimized.optimizedBytes)}, -${savedPct}%)`
      );
    } else {
      toast.success(`${label} (${formatFileSize(optimized.optimizedBytes)})`);
    }
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !supabase) return;
    if (!isSupportedImageFile(file)) {
      toast.error("Usa una imagen JPG, PNG, WebP o AVIF.");
      return;
    }
    if (file.size > MAX_SOURCE_IMAGE_BYTES) {
      toast.error(
        `La imagen no puede superar los ${formatFileSize(MAX_SOURCE_IMAGE_BYTES)}.`
      );
      return;
    }
    setUploadingImage(true);
    try {
      await optimizeAndUploadBlob(file, "Imagen optimizada y subida");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setUploadingImage(false);
    }
  };

  const handleOptimizeCurrentImage = async () => {
    const url = form.image.trim();
    if (!supabase || !url || optimizingCurrent || uploadingImage) return;
    setOptimizingCurrent(true);
    try {
      const blob = await fetchRemoteImageBlob(url);
      await optimizeAndUploadBlob(blob, "Imagen comprimida a WebP");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setOptimizingCurrent(false);
    }
  };

  const handleSave = async () => {
    const name = form.name.trim();
    const nameChanged =
      !form.id ||
      name.toLowerCase() !== form.originalName.trim().toLowerCase();
    const slug =
      nameChanged || !form.slug.trim() ? slugify(name) : form.slug.trim();
    if (name.length < 3 || name.length > 240) {
      toast.error("El nombre debe tener entre 3 y 240 caracteres.");
      return;
    }
    if (!slug || slug.length > 180) {
      toast.error("El nombre debe generar un enlace válido (máx. 180 caracteres).");
      return;
    }
    if (!form.categoryId) {
      toast.error("Elige una categoría activa.");
      return;
    }
    const imageUrl = form.image.trim();
    if (!imageUrl) {
      toast.error("Sube una imagen o pega su URL.");
      return;
    }
    if (!isValidImageReference(imageUrl)) {
      toast.error("La URL de la imagen debe comenzar con https:// o http:// (máx. 1000 caracteres).");
      return;
    }
    if (form.subcategory.trim().length > 120) {
      toast.error("La subcategoría no puede superar los 120 caracteres.");
      return;
    }
    if (form.brand.trim().length > 120) {
      toast.error("La marca no puede superar los 120 caracteres.");
      return;
    }
    if (form.model.trim().length > 180) {
      toast.error("El modelo no puede superar los 180 caracteres.");
      return;
    }
    if (form.specifications.trim().length > 5000) {
      toast.error("Las especificaciones no pueden superar los 5000 caracteres.");
      return;
    }

    const priceText = form.price.trim();
    const price = priceText === "" ? null : parseStrictNonNegativeNumber(priceText);
    if (priceText !== "" && (price === null || price > 9999999999.99)) {
      toast.error("El precio debe ser un número válido mayor o igual a 0 (máx. 2 decimales).");
      return;
    }

    let discountPercent: number | null = null;
    if (form.onSale) {
      const discText = form.discountPercent.trim();
      if (discText !== "") {
        if (!/^\d+$/.test(discText)) {
          toast.error("El % de rebaja debe ser un número entero entre 1 y 99.");
          return;
        }
        const pct = Number.parseInt(discText, 10);
        if (pct < 1 || pct > 99) {
          toast.error("El % de rebaja debe estar entre 1 y 99.");
          return;
        }
        if (price === null || price <= 0) {
          toast.error("Define un precio mayor que 0 para aplicar un % de rebaja.");
          return;
        }
        discountPercent = pct;
      }
    }

    let affiliateCommissionType: AffiliateCommissionType | null = null;
    let affiliateCommissionValue: number | null = null;
    if (form.allowAffiliates) {
      const rawComm = parseStrictNonNegativeNumber(form.affiliateCommissionValue);
      if (rawComm === null || rawComm <= 0) {
        toast.error("Define una comisión numérica mayor que 0 para tus afiliados.");
        return;
      }
      if (form.affiliateCommissionType === "percent") {
        if (rawComm < 1 || rawComm > 90) {
          toast.error("La comisión en porcentaje debe estar entre 1% y 90%.");
          return;
        }
      } else {
        if (rawComm > 100000) {
          toast.error("La comisión fija no puede superar $100,000 USD.");
          return;
        }
        if (price !== null && price > 0) {
          const eff =
            discountPercent !== null
              ? calculateDiscountedPrice(price, discountPercent)
              : price;
          if (rawComm >= eff) {
            toast.error(
              "La comisión fija en USD debe ser menor que el precio final del producto."
            );
            return;
          }
        }
      }
      affiliateCommissionType = form.affiliateCommissionType;
      affiliateCommissionValue = Math.round(rawComm * 100) / 100;
    }

    setSaving(true);
    try {
      const payload = {
        slug,
        categoryId: form.categoryId,
        subcategory: form.subcategory.trim() || "General",
        brand: form.brand.trim() || "NOVA MODA",
        model: form.model.trim() || name,
        name,
        priceUsd: price,
        specifications: form.specifications.trim() || name,
        primaryImage: form.image.trim(),
        onSale: form.onSale,
        discountPercent,
        warranty: form.warranty,
        transport: form.transport,
        invoice: form.invoice,
        topRank: isSuperAdmin && form.topVentas ? 1 : null,
        isActive: form.active,
        allowAffiliates: form.allowAffiliates,
        affiliateCommissionType,
        affiliateCommissionValue,
      };

      if (form.id) {
        await updateProduct(token, form.id, payload);
        onImagesDiscovered({ [form.id]: payload.primaryImage });
        toast.success("Producto actualizado");
      } else {
        const created = await createProduct(token, payload);
        onImagesDiscovered({ [created.id]: created.primary_image });
        toast.success("Producto publicado arriba en la tienda");
      }
      setModalOpen(false);
      onMutated();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (p: ApiProduct) => {
    if (togglingId || isSuspended) return;
    if (!isSuperAdmin && !p.isActive && p.moderated_at) {
      toast.error("Este anuncio fue retirado por moderación y solo un admin puede restaurarlo.");
      return;
    }
    setTogglingId(p.id);
    try {
      if (p.isActive) {
        await deactivateProduct(token, p.id);
        toast.info(`“${p.name}” eliminado de la tienda`, {
          description:
            "Quedó oculto. Puedes restaurarlo desde Filtros → Solo ocultos (se elimina definitivamente tras 25 días inactivo).",
          action: {
            label: "Deshacer",
            onClick: () => {
              void updateProduct(
                token,
                p.id,
                buildProductPayloadFromApi(p, { isActive: true })
              )
                .then(() => {
                  toast.success(`“${p.name}” restaurado`);
                  onMutated();
                })
                .catch((err) => toast.error(errorMessage(err)));
            },
          },
        });
      } else {
        await updateProduct(
          token,
          p.id,
          buildProductPayloadFromApi(p, { isActive: true })
        );
        toast.success(`“${p.name}” restaurado en la tienda`);
      }
      onMutated();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setTogglingId(null);
    }
  };

  const resetFilters = () => {
    setQuery("");
    setDebouncedQuery("");
    setVisibility("all");
    setCategoryFilter("all");
    setPriceFilter("all");
    setTagFilter("all");
    setSort("recientes");
    setPage(1);
  };

  const previewBasePrice = Number.parseFloat(form.price.replace(",", "."));
  const previewDiscountPct = Number.parseInt(form.discountPercent, 10);
  const previewDiscountedPrice =
    form.onSale &&
    Number.isFinite(previewBasePrice) &&
    previewBasePrice > 0 &&
    Number.isFinite(previewDiscountPct) &&
    previewDiscountPct >= 1 &&
    previewDiscountPct <= 99
      ? calculateDiscountedPrice(previewBasePrice, previewDiscountPct)
      : null;

  const previewEffectivePrice =
    previewDiscountedPrice ??
    (Number.isFinite(previewBasePrice) && previewBasePrice > 0
      ? previewBasePrice
      : undefined);

  const previewCommissionNum = Number.parseFloat(
    form.affiliateCommissionValue.replace(",", ".")
  );
  const previewCommissionLabel =
    form.allowAffiliates &&
    Number.isFinite(previewCommissionNum) &&
    previewCommissionNum > 0
      ? formatCommissionText(
          form.affiliateCommissionType,
          previewCommissionNum,
          previewEffectivePrice
        )
      : null;

  const activeImageWeight =
    modalOpen && imageWeightInfo && imageWeightInfo.url === form.image.trim()
      ? imageWeightInfo
      : null;

  const isCurrentHeavy =
    activeImageWeight &&
    !activeImageWeight.checking &&
    isHeavyImageMeta(activeImageWeight.bytes, activeImageWeight.contentType);

  return (
    <div className="space-y-4">
      {/* Aviso si aún no hay categorías */}
      {activeCategories.length === 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-camel/40 bg-secondary/70 p-4 text-xs text-foreground">
          <p className="font-medium">
            Aún no hay categorías activas en la tienda{" "}
            <span className="font-mono font-bold">{NOVA_STORE}</span>.
            {isSuperAdmin
              ? " Crea al menos una categoría antes de publicar."
              : " Espera a que el administrador habilite categorías."}
          </p>
          {isSuperAdmin && onGoToCategories && (
            <button
              type="button"
              onClick={onGoToCategories}
              className="rounded-full bg-primary px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-foreground/90"
            >
              Ir a Categorías
            </button>
          )}
        </div>
      )}

      {/* Barra de renovación de anuncios cada 24h */}
      <div className="flex flex-col gap-2.5 rounded-2xl border border-emerald-200/80 bg-emerald-50/50 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-4">
        <p className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-950">
          <ArrowUpCircle className="h-4 w-4 shrink-0 text-emerald-600" />
          Renovar anuncios y volver arriba (cada 24h)
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {activeOnPage.length > 0 && (
            <button
              type="button"
              onClick={toggleSelectAllActive}
              className="inline-flex h-9 items-center rounded-full border border-emerald-300 bg-card px-3 text-xs font-semibold text-emerald-900 hover:bg-emerald-50"
            >
              {activeOnPage.every((p) => selectedIds.includes(p.id))
                ? "Deseleccionar"
                : `Seleccionar activos (${activeOnPage.length})`}
            </button>
          )}
          {onSharePublication && selectedActiveIds.length > 0 && (
            <button
              type="button"
              onClick={() => onSharePublication(selectedActiveIds)}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-semibold text-white shadow-xs transition hover:bg-foreground/90"
            >
              <Share2 className="h-3.5 w-3.5" />
              Compartir seleccionados ({selectedActiveIds.length})
            </button>
          )}
          {selectedRenewableIds.length > 0 && (
            <button
              type="button"
              onClick={() => void handleRenew("selected", selectedRenewableIds)}
              disabled={Boolean(renewingMode) || isSuspended}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-zinc-950 px-4 text-xs font-semibold text-white transition hover:bg-zinc-800 disabled:opacity-50"
            >
              {renewingMode === "selected" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              Renovar seleccionados ({selectedRenewableIds.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleRenew("all")}
            disabled={Boolean(renewingMode) || isSuspended}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-emerald-600 px-4 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-50"
          >
            {renewingMode === "all" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ArrowUpCircle className="h-3.5 w-3.5" />
            )}
            Renovar todos disponibles
          </button>
        </div>
      </div>

      {/* Barra de búsqueda y acciones */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground/70" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar productos por nombre, marca o modelo..."
            className="h-10 w-full rounded-full border border-border bg-card pl-10 pr-8 text-sm text-foreground focus:border-camel focus:outline-none focus:ring-2 focus:ring-camel/20"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setDebouncedQuery("");
                setPage(1);
              }}
              aria-label="Limpiar búsqueda"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground/70 hover:bg-zinc-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            className={`inline-flex h-10 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition ${
              showFilters || hasFilters
                ? "border-camel bg-secondary text-foreground"
                : "border-border bg-card text-foreground/80 hover:bg-secondary/40"
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Filtros
          </button>

          {onSharePublication && (
            <button
              type="button"
              onClick={() => onSharePublication(selectedActiveIds)}
              className="inline-flex h-10 min-w-0 max-w-full items-center gap-1.5 rounded-full border border-camel/40 bg-secondary px-3.5 text-xs font-semibold text-foreground transition hover:bg-accent"
            >
              <Share2 className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">
                {selectedActiveIds.length > 0
                  ? `Publicar (${selectedActiveIds.length})`
                  : "Compartir catálogo"}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setOptimizeDialogOpen(true)}
            disabled={isSuspended}
            className="inline-flex h-10 items-center gap-1.5 rounded-full border border-border bg-card px-3.5 text-xs font-semibold text-foreground/80 transition hover:border-camel hover:bg-secondary hover:text-foreground disabled:opacity-50"
          >
            <ImageDown className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Optimizar fotos</span>
          </button>

          <button
            type="button"
            onClick={openNew}
            disabled={isSuspended}
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-semibold text-white shadow-xs shadow-card transition hover:bg-foreground/90 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            Publicar producto
          </button>
        </div>
      </div>

      {/* Filtros avanzados */}
      {showFilters && (
        <div className="grid gap-3 rounded-2xl border border-border bg-secondary/40/80 p-4 sm:grid-cols-2 lg:grid-cols-5">
          <select
            value={visibility}
            onChange={(e) => {
              setVisibility(e.target.value as AdminProductVisibility);
              setPage(1);
            }}
            className="h-9 rounded-xl border border-border bg-card px-3 text-xs font-medium text-foreground"
          >
            <option value="all">Visibilidad: Todos</option>
            <option value="visible">Solo visibles</option>
            <option value="hidden">Solo ocultos</option>
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-xl border border-border bg-card px-3 text-xs font-medium text-foreground"
          >
            <option value="all">Todas las categorías</option>
            {categories.map((c) => (
              <option key={c.id} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={priceFilter}
            onChange={(e) => {
              setPriceFilter(e.target.value as "all" | "priced" | "unpriced");
              setPage(1);
            }}
            className="h-9 rounded-xl border border-border bg-card px-3 text-xs font-medium text-foreground"
          >
            <option value="all">Precio: Todos</option>
            <option value="priced">Con precio</option>
            <option value="unpriced">Sin precio (Consultar)</option>
          </select>

          <select
            value={tagFilter}
            onChange={(e) => {
              setTagFilter(
                e.target.value as "all" | "onSale" | "featured" | "affiliates"
              );
              setPage(1);
            }}
            className="h-9 rounded-xl border border-border bg-card px-3 text-xs font-medium text-foreground"
          >
            <option value="all">Etiqueta: Todas</option>
            <option value="affiliates">Con afiliados activos</option>
            <option value="onSale">En oferta</option>
            <option value="featured">Top ventas</option>
          </select>

          <div className="flex items-center gap-2">
            <select
              value={sort}
              onChange={(e) => {
                setSort(e.target.value as AdminProductSort);
                setPage(1);
              }}
              className="h-9 flex-1 rounded-xl border border-border bg-card px-3 text-xs font-medium text-foreground"
            >
              <option value="recientes">Más recientes / renovados</option>
              <option value="nuevos">Fecha de creación</option>
              <option value="destacados">Destacados</option>
              <option value="precio-asc">Menor precio</option>
              <option value="precio-desc">Mayor precio</option>
            </select>
            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                title="Limpiar filtros"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border bg-card text-muted-foreground hover:bg-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      )}

      {errorMsg && (
        <p className="rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
          {errorMsg}
        </p>
      )}

      {/* Listado de productos */}
      <div ref={productsTopRef}>
      {loading && products.length === 0 ? (
        <div className="flex items-center justify-center py-14 text-sm text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-camel-deep" />
          Cargando productos…
        </div>
      ) : products.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-secondary/40/70 px-6 py-12 text-center">
          <p className="text-sm font-semibold text-foreground">
            {hasFilters
              ? "Ningún producto coincide con los filtros."
              : "Todavía no has publicado productos."}
          </p>
          <button
            type="button"
            onClick={hasFilters ? resetFilters : openNew}
            disabled={!hasFilters && isSuspended}
            className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-foreground/90 disabled:opacity-50"
          >
            {hasFilters ? "Limpiar filtros" : "Publicar primer producto"}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3.5 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">
          {products.map((p) => {
            const effectivePrice = p.price_usd ?? 0;
            const origPrice = p.original_price_usd ?? effectivePrice;
            const hasDiscount =
              p.oferta &&
              typeof p.discount_percent === "number" &&
              p.discount_percent > 0 &&
              effectivePrice > 0 &&
              origPrice > effectivePrice;

            const renewal = getRenewalStatus(p, nowMs);
            const isSelected = selectedIds.includes(p.id);
            const commLabel = p.allow_affiliates
              ? formatCommissionText(
                  p.affiliate_commission_type,
                  p.affiliate_commission_value,
                  undefined,
                  { includeCurrencyCode: false }
                )
              : null;
            const canShare = p.isActive && !p.moderated_at;
            const cannotRestore =
              !isSuperAdmin && !p.isActive && Boolean(p.moderated_at);

            return (
              <article key={p.id} className="group min-w-0">
                {/* Tarjeta todo-imagen estilo catálogo NOVA MODA (3:4) */}
                <div
                  className={`relative aspect-[3/4] w-full overflow-hidden rounded-[1.6rem] bg-secondary shadow-card transition ${
                    p.moderated_at && !p.isActive
                      ? "ring-2 ring-rose-400/80"
                      : p.isActive && isSelected
                        ? "ring-2 ring-emerald-500"
                        : ""
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      p.primary_image &&
                      onPreviewImage({ src: p.primary_image, alt: p.name })
                    }
                    aria-label={`Ampliar foto de ${p.name}`}
                    className="block h-full w-full text-left focus-visible:outline-none"
                  >
                    {p.primary_image ? (
                      <LazyImage
                        src={p.primary_image}
                        alt={p.name}
                        sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
                        wrapperClassName="h-full w-full"
                        className={`transition-transform duration-500 group-hover:scale-[1.06] ${
                          !p.isActive ? "opacity-65 grayscale-[30%]" : ""
                        }`}
                      />
                    ) : (
                      <span className="flex h-full w-full items-center justify-center text-xs font-semibold text-muted-foreground">
                        Sin foto
                      </span>
                    )}
                  </button>

                  {/* Degradado inferior sutil para contraste de los botones */}
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/45 via-black/15 to-transparent" />

                  {/* Arriba izquierda: selector masivo + insignias */}
                  <div className="absolute left-2.5 top-2.5 right-22 flex flex-wrap items-center gap-1">
                    {canShare && (
                      <label
                        title={
                          renewal.canRenew
                            ? "Seleccionar para compartir o renovar"
                            : `Seleccionar para compartir (${renewal.label})`
                        }
                        className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-background/90 shadow-card backdrop-blur transition hover:scale-105"
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectProduct(p.id)}
                          aria-label={`Seleccionar ${p.name}`}
                          className="h-3.5 w-3.5 cursor-pointer accent-[#8F6A4B]"
                        />
                      </label>
                    )}
                    {!p.isActive && (
                      <span
                        className={`pointer-events-none rounded-full px-2 py-0.5 text-[10px] font-bold shadow-xs ${
                          p.moderated_at
                            ? "bg-rose-600 text-white"
                            : "bg-zinc-900/85 text-white"
                        }`}
                      >
                        {p.moderated_at ? "Retirado" : "Oculto"}
                      </span>
                    )}
                    {!hasDiscount && p.oferta && (
                      <span className="pointer-events-none rounded-full bg-[#B3402E] px-2 py-0.5 text-[10px] font-bold text-[#FBF6EE] shadow-xs">
                        Oferta
                      </span>
                    )}
                    {(p.top_ventas || p.top_rank !== null) && (
                      <span className="pointer-events-none inline-flex items-center gap-0.5 rounded-full bg-camel px-2 py-0.5 text-[10px] font-bold text-white shadow-xs">
                        <Sparkles className="h-2.5 w-2.5" />
                        Top
                      </span>
                    )}
                    {commLabel && (
                      <span className="pointer-events-none inline-flex items-center gap-0.5 rounded-full bg-emerald-700/95 px-2 py-0.5 text-[10px] font-bold text-white shadow-xs">
                        <Handshake className="h-2.5 w-2.5" />
                        {commLabel}
                      </span>
                    )}
                  </div>

                  {/* Arriba derecha: botones circulares Editar + Eliminar/Restaurar */}
                  <div className="absolute right-2.5 top-2.5 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEdit(p)}
                      disabled={isSuspended}
                      aria-label={`Editar ${p.name}`}
                      title="Editar producto"
                      className="flex h-8.5 w-8.5 items-center justify-center rounded-full bg-background/90 text-foreground shadow-card backdrop-blur transition hover:scale-105 hover:text-camel-deep disabled:opacity-45"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleActive(p)}
                      disabled={
                        togglingId === p.id || isSuspended || cannotRestore
                      }
                      aria-label={
                        p.isActive ? `Eliminar ${p.name}` : `Restaurar ${p.name}`
                      }
                      title={
                        p.isActive
                          ? "Eliminar / ocultar de la tienda"
                          : cannotRestore
                            ? "Retirado por moderación"
                            : "Restaurar en la tienda"
                      }
                      className={`flex h-8.5 w-8.5 items-center justify-center rounded-full shadow-card backdrop-blur transition hover:scale-105 disabled:opacity-40 ${
                        p.isActive
                          ? "bg-background/90 text-rose-600 hover:bg-rose-600 hover:text-white"
                          : "bg-emerald-600 text-white hover:bg-emerald-700"
                      }`}
                    >
                      {togglingId === p.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : p.isActive ? (
                        <Trash2 className="h-3.5 w-3.5" />
                      ) : (
                        <RotateCcw className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>

                  {/* Abajo dentro de la imagen: Compartir (píldora) + Renovar (circular) */}
                  <div className="absolute inset-x-2.5 bottom-2.5 flex items-center gap-1.5 sm:inset-x-3 sm:bottom-3 sm:gap-2">
                    <button
                      type="button"
                      onClick={() => setSharingProduct(p)}
                      disabled={!canShare}
                      title={
                        canShare
                          ? "Compartir por WhatsApp o Facebook"
                          : "Restaura el producto para compartirlo"
                      }
                      className="flex h-9 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full bg-primary px-3 text-xs font-medium text-primary-foreground shadow-card transition hover:bg-foreground/90 disabled:bg-zinc-900/60 disabled:opacity-60 sm:h-10 sm:text-sm"
                    >
                      <Share2 className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
                      <span className="truncate">Compartir</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleRenew("selected", [p.id])}
                      disabled={
                        !renewal.canRenew || Boolean(renewingMode) || isSuspended
                      }
                      aria-label={
                        renewal.canRenew
                          ? `Renovar ${p.name}`
                          : `Renovación de ${p.name}: ${renewal.label}`
                      }
                      title={
                        renewal.canRenew
                          ? "Renovar anuncio (subir arriba, cada 24h)"
                          : renewal.label
                      }
                      className={`flex h-9 shrink-0 items-center justify-center rounded-full shadow-card backdrop-blur transition sm:h-10 ${
                        renewal.canRenew && !isSuspended
                          ? "w-9 bg-emerald-600 text-white hover:scale-105 hover:bg-emerald-700 sm:w-10"
                          : canShare
                            ? "gap-1 bg-background/90 px-2.5 text-[10.5px] font-bold text-foreground/80 opacity-90"
                            : "w-9 bg-background/80 text-muted-foreground opacity-60 sm:w-10"
                      }`}
                    >
                      {renewingMode === p.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : renewal.canRenew ? (
                        <ArrowUpCircle className="h-4 w-4" />
                      ) : canShare ? (
                        <>
                          <Clock className="h-3 w-3 shrink-0" />
                          <span className="tabular-nums">{renewal.shortLabel}</span>
                        </>
                      ) : (
                        <Clock className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Pie mínimo igual al catálogo: solo nombre y precio */}
                <div className="mt-2.5 px-1">
                  <p className="truncate text-sm font-medium text-foreground">
                    {p.name}
                  </p>

                  <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <span
                      className={`text-sm font-semibold tabular-nums ${
                        hasDiscount
                          ? "text-[#B3402E]"
                          : effectivePrice > 0
                            ? "text-foreground"
                            : "text-camel-deep"
                      }`}
                    >
                      {formatPriceLabel(effectivePrice)}
                    </span>
                    {hasDiscount && (
                      <>
                        <span className="text-xs text-muted-foreground line-through tabular-nums">
                          {formatPrice(origPrice)}
                        </span>
                        <span className="rounded-full bg-[#B3402E]/12 px-1.5 py-0.5 text-[10.5px] font-bold leading-none text-[#B3402E] tabular-nums">
                          -{Math.round(p.discount_percent!)}%
                        </span>
                      </>
                    )}
                  </div>

                  {isSuperAdmin && p.owner && (
                    <p className="mt-0.5 inline-flex max-w-full items-center gap-1 text-[11px] font-medium text-muted-foreground">
                      <Store className="h-3 w-3 shrink-0" />
                      <span className="truncate">{p.owner.displayName}</span>
                    </p>
                  )}

                  {p.moderation_reason && (
                    <p className="mt-0.5 inline-flex max-w-full items-center gap-1 text-[10.5px] font-semibold text-rose-700">
                      <ShieldAlert className="h-3 w-3 shrink-0" />
                      <span className="truncate">{p.moderation_reason}</span>
                    </p>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
      </div>

      <PaginationControls
        page={page}
        totalPages={totalPages}
        totalItems={totalItems}
        pageSize={ADMIN_PAGE_SIZE}
        onPageChange={setPage}
        disabled={loading}
        scrollTargetRef={productsTopRef}
      />

      {/* Modal Crear / Editar producto */}
      <AdminModal
        open={modalOpen}
        onClose={() => !saving && setModalOpen(false)}
        title={form.id ? "Editar producto" : "Publicar producto"}
        description="El producto quedará ligado a tu perfil y aparecerá en las primeras posiciones de NOVA MODA."
        footer={
          <>
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              disabled={saving}
              className="inline-flex h-10 items-center rounded-full border border-border bg-card px-4 text-xs font-semibold text-foreground/80 hover:bg-zinc-100"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={saving || uploadingImage}
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-5 text-xs font-semibold text-white transition hover:bg-foreground/90 disabled:opacity-50"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {form.id ? "Guardar cambios" : "Publicar ahora"}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid gap-3.5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-foreground">
                Nombre del producto *
              </label>
              <input
                type="text"
                maxLength={240}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Ej. Vestido midi de lino, Zapatillas urbanas..."
                className="mt-1 h-10 w-full rounded-xl border border-border px-3 text-sm text-foreground focus:border-camel focus:outline-none"
              />
              {form.name.trim() && (
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Enlace:{" "}
                  <span className="font-mono">
                    {form.id &&
                    form.slug &&
                    form.name.trim().toLowerCase() ===
                      form.originalName.trim().toLowerCase()
                      ? form.slug
                      : slugify(form.name)}
                  </span>
                  {(!form.id ||
                    form.name.trim().toLowerCase() !==
                      form.originalName.trim().toLowerCase()) &&
                    " · si ya existe, se ajusta automáticamente"}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-foreground">
                Categoría *
              </label>
              <select
                value={form.categoryId}
                onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
                className="mt-1 h-10 w-full rounded-xl border border-border bg-card px-3 text-sm text-foreground focus:border-camel focus:outline-none"
              >
                <option value="">Selecciona una categoría…</option>
                {activeCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-foreground">
                Subcategoría{" "}
                <span className="font-normal text-muted-foreground">
                  (opcional)
                </span>
              </label>
              <input
                type="text"
                maxLength={120}
                value={form.subcategory}
                onChange={(e) =>
                  setForm({ ...form, subcategory: e.target.value })
                }
                placeholder="Ej. Vestidos, Calzado, Bolsos..."
                className="mt-1 h-10 w-full rounded-xl border border-border px-3 text-sm text-foreground focus:border-camel focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-foreground">
                Marca{" "}
                <span className="font-normal text-muted-foreground">
                  (opcional)
                </span>
              </label>
              <input
                type="text"
                maxLength={120}
                value={form.brand}
                onChange={(e) => setForm({ ...form, brand: e.target.value })}
                placeholder="Ej. Zara, Mango, Nike..."
                className="mt-1 h-10 w-full rounded-xl border border-border px-3 text-sm text-foreground focus:border-camel focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-foreground">
                Modelo{" "}
                <span className="font-normal text-muted-foreground">
                  (opcional)
                </span>
              </label>
              <input
                type="text"
                maxLength={180}
                value={form.model}
                onChange={(e) => setForm({ ...form, model: e.target.value })}
                placeholder="Ej. Colección 2026 / Talla M"
                className="mt-1 h-10 w-full rounded-xl border border-border px-3 text-sm text-foreground focus:border-camel focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-foreground">
                Precio base USD{" "}
                <span className="font-normal text-muted-foreground">
                  (opcional · vacío = Consultar)
                </span>
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={form.price}
                onChange={(e) => setForm({ ...form, price: e.target.value })}
                placeholder="Ej. 65.00"
                className="mt-1 h-10 w-full rounded-xl border border-border px-3 text-sm text-foreground focus:border-camel focus:outline-none"
              />
            </div>

            {/* Imagen con compresión automática */}
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-foreground">
                Imagen del producto *
              </label>
              <div className="mt-1.5 flex flex-wrap items-center gap-3">
                <ZoomableThumb
                  src={form.image}
                  alt={form.name || "Vista previa"}
                  onPreview={onPreviewImage}
                  className="h-16 w-16 rounded-xl"
                />
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-camel/40 bg-secondary px-3.5 text-xs font-semibold text-foreground transition hover:bg-accent">
                      {uploadingImage ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" />
                      )}
                      {uploadingImage ? "Subiendo…" : "Subir foto (auto WebP)"}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/avif"
                        onChange={handleUploadFile}
                        disabled={uploadingImage || !supabase}
                        className="sr-only"
                      />
                    </label>
                    {isCurrentHeavy && supabase && (
                      <button
                        type="button"
                        onClick={() => void handleOptimizeCurrentImage()}
                        disabled={optimizingCurrent}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                      >
                        {optimizingCurrent ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <ImageDown className="h-3.5 w-3.5" />
                        )}
                        Comprimir ({formatFileSize(activeImageWeight?.bytes ?? 0)})
                      </button>
                    )}
                    {activeImageWeight &&
                      !activeImageWeight.checking &&
                      activeImageWeight.bytes !== null &&
                      !isCurrentHeavy && (
                        <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
                          Ligera · {formatFileSize(activeImageWeight.bytes)}
                        </span>
                      )}
                  </div>
                  <input
                    type="url"
                    maxLength={1000}
                    value={form.image}
                    onChange={(e) => setForm({ ...form, image: e.target.value })}
                    placeholder="https://... o sube una foto arriba"
                    className="h-9 w-full rounded-xl border border-border px-3 text-xs text-foreground focus:border-camel focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-foreground">
                Especificaciones / Descripción{" "}
                <span className="font-normal text-muted-foreground">
                  (opcional)
                </span>
              </label>
              <textarea
                rows={4}
                maxLength={5000}
                value={form.specifications}
                onChange={(e) =>
                  setForm({ ...form, specifications: e.target.value })
                }
                placeholder="Tallas, colores, tela, estado, qué incluye..."
                className="mt-1 w-full rounded-xl border border-border p-3 text-sm text-foreground focus:border-camel focus:outline-none"
              />
            </div>
          </div>

          {/* Programa de afiliados por producto */}
          <div className="space-y-3 rounded-2xl border border-camel/40 bg-secondary/50 p-3.5">
            <label className="flex cursor-pointer items-center justify-between gap-2 text-xs font-bold text-foreground">
              <span className="inline-flex items-center gap-1.5">
                <Handshake className="h-4 w-4 text-camel-deep" />
                Permitir referidos / afiliados en este producto
              </span>
              <input
                type="checkbox"
                checked={form.allowAffiliates}
                onChange={(e) =>
                  setForm({ ...form, allowAffiliates: e.target.checked })
                }
                className="h-4 w-4 accent-[#8F6A4B]"
              />
            </label>
            <p className="text-[11px] leading-relaxed text-foreground/80">
              Si lo activas, otros usuarios podrán afiliarse a este producto,
              promocionarlo y ganar la comisión que definas por cada venta.
            </p>
            {form.allowAffiliates && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-[11px] font-semibold text-foreground/80">
                    Tipo de comisión
                  </label>
                  <select
                    value={form.affiliateCommissionType}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        affiliateCommissionType: e.target
                          .value as AffiliateCommissionType,
                      })
                    }
                    className="mt-1 h-9 w-full rounded-xl border border-border bg-card px-3 text-xs font-semibold text-foreground"
                  >
                    <option value="percent">Porcentaje (%)</option>
                    <option value="fixed_usd">Monto fijo (USD)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-foreground/80">
                    {form.affiliateCommissionType === "percent"
                      ? "Comisión (% entre 1 y 90)"
                      : "Comisión fija en USD por unidad"}
                  </label>
                  <input
                    type="number"
                    min="0.5"
                    max={form.affiliateCommissionType === "percent" ? "90" : "100000"}
                    step="0.5"
                    value={form.affiliateCommissionValue}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        affiliateCommissionValue: e.target.value,
                      })
                    }
                    placeholder={
                      form.affiliateCommissionType === "percent" ? "Ej. 10" : "Ej. 5"
                    }
                    className="mt-1 h-9 w-full rounded-xl border border-border bg-card px-3 text-sm text-foreground"
                  />
                </div>
                {previewCommissionLabel && (
                  <p className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 sm:col-span-2">
                    Ganancia estimada para el afiliado por unidad:{" "}
                    <span className="font-bold">{previewCommissionLabel}</span>
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Oferta y descuento */}
          <div className="space-y-3 rounded-2xl border border-border bg-secondary/40/70 p-3.5">
            <label className="flex cursor-pointer items-center justify-between text-xs font-semibold text-foreground">
              <span>Marcar en oferta</span>
              <input
                type="checkbox"
                checked={form.onSale}
                onChange={(e) =>
                  setForm({
                    ...form,
                    onSale: e.target.checked,
                    discountPercent: e.target.checked ? form.discountPercent : "",
                  })
                }
                className="h-4 w-4 accent-[#8F6A4B]"
              />
            </label>
            {form.onSale && (
              <div className="grid gap-2 sm:grid-cols-2 sm:items-center">
                <div>
                  <label className="block text-[11px] font-semibold text-muted-foreground">
                    % de rebaja (opcional, 1–99)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="99"
                    value={form.discountPercent}
                    onChange={(e) =>
                      setForm({ ...form, discountPercent: e.target.value })
                    }
                    placeholder="Ej. 15"
                    className="mt-1 h-9 w-full rounded-xl border border-border bg-card px-3 text-sm text-foreground"
                  />
                </div>
                {previewDiscountedPrice !== null && (
                  <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                    Precio final en tienda:{" "}
                    <span className="font-bold">
                      {formatPrice(previewDiscountedPrice)}
                    </span>
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Atributos técnicos y estado */}
          <div className="grid gap-2.5 sm:grid-cols-2">
            {[
              { key: "warranty" as const, label: "Garantía incluida" },
              { key: "transport" as const, label: "Transporte disponible" },
              { key: "invoice" as const, label: "Factura disponible" },
              ...(isSuperAdmin
                ? [{ key: "topVentas" as const, label: "Destacado / Top ventas" }]
                : []),
              ...(form.id
                ? [{ key: "active" as const, label: "Visible en la tienda" }]
                : []),
            ].map((item) => (
              <label
                key={item.key}
                className="flex cursor-pointer items-center justify-between rounded-xl border border-border bg-card px-3.5 py-2.5 text-xs font-semibold text-foreground"
              >
                <span>{item.label}</span>
                <input
                  type="checkbox"
                  checked={form[item.key]}
                  onChange={(e) =>
                    setForm({ ...form, [item.key]: e.target.checked })
                  }
                  className="h-4 w-4 accent-[#8F6A4B]"
                />
              </label>
            ))}
          </div>
        </div>
      </AdminModal>

      <OptimizeCatalogImagesDialog
        open={optimizeDialogOpen}
        onOpenChange={(nextOpen) => { if (!nextOpen) setOptimizeDialogOpen(false); }}
        token={token}
        supabase={supabase}
        storageFolder={storageFolder}
        onCompleted={(updatedImages) => {
          onImagesDiscovered(updatedImages);
          onMutated();
        }}
      />

      {sharingProduct && (
        <ShareModal
          open={Boolean(sharingProduct)}
          onClose={() => setSharingProduct(null)}
          title={sharingProduct.name}
          subtitle={`${formatPriceLabel(sharingProduct.price_usd ?? 0)} · ${sharingProduct.category}`}
          url={buildProductShareUrl(sharingProduct.slug || sharingProduct.id)}
          message={buildProductShareMessage(
            {
              name: sharingProduct.name,
              price: sharingProduct.price_usd ?? 0,
              originalPrice:
                sharingProduct.original_price_usd ??
                sharingProduct.price_usd ??
                0,
              discountPercent: sharingProduct.discount_percent ?? null,
              categoryName: sharingProduct.category,
            },
            buildProductShareUrl(sharingProduct.slug || sharingProduct.id)
          )}
          quote={`${sharingProduct.name} (${formatPriceLabel(sharingProduct.price_usd ?? 0)}) en NOVA MODA`}
          image={sharingProduct.primary_image}
          previewImagePath={buildSharePreviewImagePath({
            product: sharingProduct.slug || sharingProduct.id,
          })}
        />
      )}
    </div>
  );
}
