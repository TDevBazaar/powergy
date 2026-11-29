"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  CheckCircle2,
  ImageDown,
  Loader2,
  RefreshCw,
  TriangleAlert,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  buildProductPayloadFromApi,
  fetchAllAdminProducts,
  updateProduct,
} from "@/lib/admin-api";
import {
  HEAVY_IMAGE_THRESHOLD_BYTES,
  extractStoragePathFromPublicUrl,
  fetchRemoteImageBlob,
  formatFileSize,
  inspectRemoteImageWeight,
  isHeavyImageMeta,
  optimizeImageBlob,
  uploadOptimizedImageToStorage,
} from "@/lib/image-upload";
import { NOVA_STORE, type ApiProduct } from "@/lib/powergy-api";
import { STORAGE_BUCKET } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

type CandidateStatus = "pending" | "processing" | "done" | "skipped" | "error";

interface HeavyImageCandidate {
  product: ApiProduct;
  originalBytes: number;
  contentType: string | null;
  status: CandidateStatus;
  optimizedBytes?: number;
  note?: string;
}

interface ScanReport {
  totalProducts: number;
  inspectedCount: number;
  unreadableCount: number;
  totalMeasuredBytes: number;
  candidates: HeavyImageCandidate[];
  urlRefCounts: Record<string, number>;
}

interface OptimizeCatalogImagesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  token: string;
  supabase: SupabaseClient | null;
  storageFolder?: string;
  onCompleted: (updatedImages: Record<string, string>) => void;
}

const SCAN_CONCURRENCY = 6;

async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;

  async function next() {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await worker(items[idx]);
    }
  }

  const workers = Array.from(
    { length: Math.min(limit, Math.max(1, items.length)) },
    () => next()
  );
  await Promise.all(workers);
  return results;
}

function shortFormatLabel(mimeType: string | null): string {
  const clean = mimeType?.split(";")[0]?.trim().toLowerCase() ?? "";
  if (clean === "image/png") return "PNG";
  if (clean === "image/webp") return "WebP";
  if (clean === "image/avif") return "AVIF";
  if (clean === "image/jpeg") return "JPG";
  return "Imagen";
}

export function OptimizeCatalogImagesDialog({
  open,
  onOpenChange,
  token,
  supabase,
  storageFolder = NOVA_STORE,
  onCompleted,
}: OptimizeCatalogImagesDialogProps) {
  const [scanning, setScanning] = useState(false);
  const [optimizing, setOptimizing] = useState(false);
  const [scanError, setScanError] = useState("");
  const [report, setReport] = useState<ScanReport | null>(null);
  const [progressText, setProgressText] = useState("");
  const abortRef = useRef<AbortController | null>(null);

  const runScan = useCallback(async () => {
    if (!token) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setScanning(true);
    setScanError("");
    setProgressText("");

    try {
      const products = await fetchAllAdminProducts(token, controller.signal);
      if (controller.signal.aborted) return;

      const urlRefCounts: Record<string, number> = {};
      for (const product of products) {
        const cleanUrl = product.primary_image.trim();
        if (cleanUrl) {
          urlRefCounts[cleanUrl] = (urlRefCounts[cleanUrl] ?? 0) + 1;
        }
      }

      const uniqueUrls = Object.keys(urlRefCounts).filter((u) =>
        /^https?:\/\//i.test(u)
      );
      const urlWeights = new Map<
        string,
        { bytes: number | null; contentType: string | null } | null
      >();

      await mapWithConcurrency(uniqueUrls, SCAN_CONCURRENCY, async (url) => {
        if (controller.signal.aborted) return;
        const meta = await inspectRemoteImageWeight(url, controller.signal);
        urlWeights.set(url, meta);
      });

      if (controller.signal.aborted) return;

      let inspectedCount = 0;
      let unreadableCount = 0;
      let totalMeasuredBytes = 0;
      const countedUrls = new Set<string>();
      const candidates: HeavyImageCandidate[] = [];

      for (const product of products) {
        const cleanUrl = product.primary_image.trim();
        if (!/^https?:\/\//i.test(cleanUrl)) {
          if (cleanUrl) unreadableCount += 1;
          continue;
        }

        const meta = urlWeights.get(cleanUrl);
        if (!meta || meta.bytes === null) {
          unreadableCount += 1;
          continue;
        }

        inspectedCount += 1;
        if (!countedUrls.has(cleanUrl)) {
          countedUrls.add(cleanUrl);
          totalMeasuredBytes += meta.bytes;
        }

        if (isHeavyImageMeta(meta.bytes, meta.contentType)) {
          candidates.push({
            product,
            originalBytes: meta.bytes,
            contentType: meta.contentType,
            status: "pending",
          });
        }
      }

      candidates.sort((a, b) => b.originalBytes - a.originalBytes);
      setReport({
        totalProducts: products.length,
        inspectedCount,
        unreadableCount,
        totalMeasuredBytes,
        candidates,
        urlRefCounts,
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setScanError(
        error instanceof Error
          ? error.message
          : "No se pudo analizar el catálogo."
      );
    } finally {
      if (!controller.signal.aborted) {
        setScanning(false);
      }
    }
  }, [token]);

  useEffect(() => {
    if (open) {
      void runScan();
    } else {
      abortRef.current?.abort();
      setOptimizing(false);
      setScanning(false);
    }
  }, [open, runScan]);

  const updateCandidate = (
    productId: string,
    patch: Partial<HeavyImageCandidate>
  ) => {
    setReport((prev) =>
      prev
        ? {
            ...prev,
            candidates: prev.candidates.map((item) =>
              item.product.id === productId ? { ...item, ...patch } : item
            ),
          }
        : prev
    );
  };

  const optimizeAllPending = async () => {
    if (!report || !token || !supabase || optimizing) return;
    const pendingList = report.candidates.filter(
      (c) => c.status === "pending" || c.status === "error"
    );
    if (pendingList.length === 0) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setOptimizing(true);
    const refCounts: Record<string, number> = { ...report.urlRefCounts };
    const uploadCache = new Map<
      string,
      { publicUrl: string; optimizedBytes: number }
    >();
    const obsoleteStoragePaths = new Set<string>();
    const updatedImages: Record<string, string> = {};
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();

    let savedBytesTotal = 0;
    let optimizedCount = 0;

    try {
      for (let i = 0; i < pendingList.length; i += 1) {
        if (controller.signal.aborted) break;
        const candidate = pendingList[i];
        const product = candidate.product;
        const oldUrl = product.primary_image.trim();

        setProgressText(
          `Optimizando ${i + 1} de ${pendingList.length}: ${product.name}`
        );
        updateCandidate(product.id, { status: "processing", note: undefined });

        try {
          let cached = uploadCache.get(oldUrl);
          if (!cached) {
            const rawBlob = await fetchRemoteImageBlob(oldUrl, controller.signal);
            const result = await optimizeImageBlob(rawBlob);

            if (
              !result.wasOptimized ||
              result.optimizedBytes >= rawBlob.size
            ) {
              updateCandidate(product.id, {
                status: "skipped",
                note: "Ya está en su menor peso",
              });
              continue;
            }

            const uploaded = await uploadOptimizedImageToStorage(
              supabase,
              STORAGE_BUCKET,
              storageFolder,
              result
            );
            cached = {
              publicUrl: uploaded.publicUrl,
              optimizedBytes: result.optimizedBytes,
            };
            uploadCache.set(oldUrl, cached);
          }

          await updateProduct(
            token,
            product.id,
            buildProductPayloadFromApi(product, {
              primaryImage: cached.publicUrl,
            })
          );

          updatedImages[product.id] = cached.publicUrl;
          optimizedCount += 1;
          savedBytesTotal += Math.max(
            0,
            candidate.originalBytes - cached.optimizedBytes
          );

          refCounts[oldUrl] = Math.max(0, (refCounts[oldUrl] ?? 1) - 1);
          refCounts[cached.publicUrl] = (refCounts[cached.publicUrl] ?? 0) + 1;
          if (refCounts[oldUrl] === 0) {
            const oldStoragePath = extractStoragePathFromPublicUrl(
              oldUrl,
              STORAGE_BUCKET,
              supabaseUrl
            );
            if (oldStoragePath?.startsWith(`${NOVA_STORE}/`)) {
              obsoleteStoragePaths.add(oldStoragePath);
            }
          }

          const pct = Math.max(
            1,
            Math.round(
              ((candidate.originalBytes - cached.optimizedBytes) /
                candidate.originalBytes) *
                100
            )
          );
          updateCandidate(product.id, {
            status: "done",
            optimizedBytes: cached.optimizedBytes,
            note: `-${pct}%`,
          });
        } catch (error) {
          if (error instanceof DOMException && error.name === "AbortError") {
            updateCandidate(product.id, {
              status: "pending",
              note: "Detenida",
            });
            break;
          }
          updateCandidate(product.id, {
            status: "error",
            note:
              error instanceof Error
                ? error.message
                : "No se pudo optimizar.",
          });
        }
      }

      if (obsoleteStoragePaths.size > 0) {
        try {
          await supabase.storage
            .from(STORAGE_BUCKET)
            .remove([...obsoleteStoragePaths]);
        } catch {
          /* La actualización del producto ya quedó guardada; ignorar fallo al limpiar copia anterior */
        }
      }

      if (optimizedCount > 0) {
        onCompleted(updatedImages);
        toast.success(
          `${optimizedCount} ${optimizedCount === 1 ? "imagen optimizada" : "imágenes optimizadas"}`,
          {
            description: `Ahorro estimado: ${formatFileSize(savedBytesTotal)}`,
          }
        );
      }
    } finally {
      setOptimizing(false);
      setProgressText("");
    }
  };

  const pendingCandidates =
    report?.candidates.filter(
      (c) => c.status === "pending" || c.status === "error"
    ) ?? [];
  const totalHeavyBytes =
    report?.candidates.reduce((sum, c) => sum + c.originalBytes, 0) ?? 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-[1.6rem] bg-card p-4 sm:max-w-xl sm:p-6">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ImageDown className="h-5 w-5 text-camel-deep" />
            Optimizar imágenes pesadas
          </DialogTitle>
          <DialogDescription className="text-[13px] leading-relaxed">
            Detecta fotos de gran peso (por ejemplo PNGs de varios MB), las
            convierte a WebP ligero (máx. 1280 px) y actualiza cada producto.
          </DialogDescription>
        </DialogHeader>

        {scanning ? (
          <div className="flex flex-col items-center justify-center gap-2.5 rounded-2xl bg-secondary/50 px-4 py-10 text-center">
            <Loader2 className="h-6 w-6 animate-spin text-camel-deep" />
            <p className="text-sm font-medium">
              Analizando peso de las imágenes del catálogo…
            </p>
            <p className="text-xs text-muted-foreground">
              Esto tarda solo unos segundos.
            </p>
          </div>
        ) : scanError ? (
          <div className="rounded-2xl bg-destructive/10 p-4 text-sm text-destructive">
            <p className="flex items-start gap-2">
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{scanError}</span>
            </p>
          </div>
        ) : report ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2.5 rounded-2xl bg-secondary/60 p-3.5 text-xs sm:grid-cols-3">
              <div>
                <p className="text-muted-foreground">Productos revisados</p>
                <p className="mt-0.5 text-sm font-semibold tabular-nums">
                  {report.totalProducts}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Peso medido</p>
                <p className="mt-0.5 text-sm font-semibold tabular-nums">
                  {formatFileSize(report.totalMeasuredBytes)}
                </p>
              </div>
              <div className="col-span-2 sm:col-span-1">
                <p className="text-muted-foreground">Por optimizar</p>
                <p
                  className={cn(
                    "mt-0.5 text-sm font-semibold tabular-nums",
                    report.candidates.length > 0
                      ? "text-[#B3402E]"
                      : "text-[#4E5B48]"
                  )}
                >
                  {report.candidates.length}{" "}
                  {report.candidates.length === 1 ? "imagen" : "imágenes"}
                  {totalHeavyBytes > 0 && ` (${formatFileSize(totalHeavyBytes)})`}
                </p>
              </div>
            </div>

            {report.unreadableCount > 0 && (
              <p className="text-[11.5px] text-muted-foreground">
                {report.unreadableCount}{" "}
                {report.unreadableCount === 1
                  ? "imagen externa no permitió medir su tamaño"
                  : "imágenes externas no permitieron medir su tamaño"}{" "}
                desde el navegador.
              </p>
            )}

            {report.candidates.length === 0 ? (
              <div className="flex flex-col items-center gap-2 rounded-2xl border border-[#4E5B48]/25 bg-[#4E5B48]/8 px-4 py-8 text-center">
                <CheckCircle2 className="h-7 w-7 text-[#4E5B48]" />
                <p className="text-sm font-semibold">
                  Todas las imágenes medibles ya están optimizadas
                </p>
                <p className="max-w-sm text-xs leading-relaxed text-muted-foreground">
                  No se encontraron fotos mayores a{" "}
                  {formatFileSize(HEAVY_IMAGE_THRESHOLD_BYTES)} ni PNG/AVIF pesados.
                  Las nuevas imágenes que subas se comprimirán automáticamente.
                </p>
              </div>
            ) : (
              <ul className="nice-scroll max-h-72 space-y-2.5 overflow-y-auto pr-1">
                {report.candidates.map((item) => (
                  <li
                    key={item.product.id}
                    className="flex items-center gap-3 rounded-2xl border border-input bg-background p-2.5"
                  >
                    <img
                      src={item.product.primary_image}
                      alt={item.product.name}
                      className="h-12 w-10 shrink-0 rounded-lg bg-secondary object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium">
                        {item.product.name}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="rounded-full bg-[#B3402E]/12 px-2 py-0.5 font-semibold text-[#B3402E] tabular-nums">
                          {shortFormatLabel(item.contentType)} ·{" "}
                          {formatFileSize(item.originalBytes)}
                        </span>
                        {item.status === "done" && item.optimizedBytes && (
                          <span className="rounded-full bg-[#4E5B48]/15 px-2 py-0.5 font-semibold text-[#4E5B48] tabular-nums">
                            → {formatFileSize(item.optimizedBytes)}{" "}
                            {item.note ?? ""}
                          </span>
                        )}
                        {item.status === "skipped" && item.note && (
                          <span className="text-muted-foreground">
                            {item.note}
                          </span>
                        )}
                        {item.status === "error" && item.note && (
                          <span className="text-destructive">{item.note}</span>
                        )}
                      </div>
                    </div>
                    <div className="shrink-0">
                      {item.status === "processing" && (
                        <Loader2 className="h-4 w-4 animate-spin text-camel-deep" />
                      )}
                      {item.status === "done" && (
                        <CheckCircle2 className="h-4.5 w-4.5 text-[#4E5B48]" />
                      )}
                      {item.status === "error" && (
                        <TriangleAlert className="h-4 w-4 text-destructive" />
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {progressText && (
              <p className="flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-camel-deep" />
                <span className="truncate">{progressText}</span>
              </p>
            )}
          </div>
        ) : null}

        <DialogFooter className="mt-2 gap-2">
          {optimizing ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => abortRef.current?.abort()}
              className="h-10 rounded-full border-input bg-card"
            >
              Detener
            </Button>
          ) : (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                className="h-10 rounded-full border-input bg-card"
              >
                Cerrar
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => void runScan()}
                disabled={scanning}
                className="h-10 rounded-full border-input bg-card"
              >
                <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                Volver a analizar
              </Button>
              {pendingCandidates.length > 0 && (
                <Button
                  type="button"
                  onClick={() => void optimizeAllPending()}
                  disabled={!supabase || scanning}
                  className="h-10 rounded-full px-5"
                >
                  <ImageDown className="mr-1.5 h-4 w-4" />
                  Optimizar todas ({pendingCandidates.length})
                </Button>
              )}
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
