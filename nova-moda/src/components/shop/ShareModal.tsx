"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Handshake,
  Image as ImageIcon,
  Loader2,
  Share2,
} from "lucide-react";
import { toast } from "sonner";
import { AdminModal } from "@/components/admin/AdminModal";
import {
  buildFacebookShareUrl,
  buildShareImageFileName,
  buildWhatsAppShareUrl,
  canNativeShareImageFiles,
  downloadShareImageAsset,
  fetchSharePreviewAsset,
  shareImageFileNative,
  type LoadedShareImage,
} from "@/lib/share";

const emptySubscribe = () => () => {};
const getCanNativeShare = () =>
  typeof navigator !== "undefined" && typeof navigator.share === "function";
const getServerFalse = () => false;

export function WhatsAppIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.5 0 .16 5.34.16 11.9c0 2.1.55 4.15 1.59 5.95L0 24l6.33-1.66a11.86 11.86 0 0 0 5.73 1.46h.01c6.55 0 11.9-5.34 11.9-11.9 0-3.18-1.24-6.17-3.45-8.42ZM12.07 21.8h-.01a9.86 9.86 0 0 1-5.03-1.38l-.36-.21-3.76.99 1-3.66-.24-.38a9.86 9.86 0 0 1-1.52-5.26c0-5.45 4.44-9.89 9.91-9.89 2.64 0 5.13 1.03 7 2.9a9.82 9.82 0 0 1 2.9 7c0 5.45-4.44 9.89-9.89 9.89Zm5.42-7.41c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.64.08-.3-.15-1.26-.46-2.39-1.48-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.8.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.22 3.08.15.2 2.1 3.21 5.09 4.5.71.31 1.27.49 1.7.63.72.23 1.37.2 1.88.12.57-.09 1.76-.72 2.01-1.41.25-.69.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35Z" />
    </svg>
  );
}

export function FacebookIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M24 12.07C24 5.41 18.63 0 12 0S0 5.41 0 12.07c0 6.02 4.39 11.01 10.13 11.93v-8.44H7.08v-3.49h3.05V9.41c0-3.02 1.79-4.69 4.53-4.69 1.31 0 2.69.24 2.69.24v2.97h-1.52c-1.49 0-1.96.93-1.96 1.89v2.26h3.33l-.53 3.49h-2.8V24C19.61 23.08 24 18.09 24 12.07Z" />
    </svg>
  );
}

export interface ShareModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  url: string;
  message: string;
  quote?: string;
  image?: string | null;
  previewImagePath?: string | null;
  isAffiliateLink?: boolean;
}

export function ShareModal({
  open,
  onClose,
  title,
  subtitle,
  url,
  message,
  quote,
  image,
  previewImagePath,
  isAffiliateLink = false,
}: ShareModalProps) {
  const [copiedKey, setCopiedKey] = useState<"url" | "msg" | null>(null);
  const [previewAsset, setPreviewAsset] = useState<LoadedShareImage | null>(
    null
  );
  const [failedPreview, setFailedPreview] = useState("");
  const [sharingImage, setSharingImage] = useState(false);

  const canNativeShare = useSyncExternalStore(
    emptySubscribe,
    getCanNativeShare,
    getServerFalse
  );
  const canShareFiles = useSyncExternalStore(
    emptySubscribe,
    canNativeShareImageFiles,
    getServerFalse
  );

  // Pre-calienta la página HTML (meta tags OG) para envíos por enlace
  useEffect(() => {
    if (!open || !url) return;
    const controller = new AbortController();
    void fetch(url, {
      signal: controller.signal,
      credentials: "omit",
    }).catch(() => {});
    return () => controller.abort();
  }, [open, url]);

  // Una sola descarga alimenta la vista previa Y deja el archivo JPEG listo en RAM (0 ms al pulsar compartir)
  useEffect(() => {
    if (!open || !previewImagePath) return;
    let cancelled = false;
    const controller = new AbortController();
    const targetPath = previewImagePath;
    const fileName = buildShareImageFileName(title, "novamoda-producto");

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
        setFailedPreview(targetPath);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [open, previewImagePath, title]);

  // Libera la URL local del blob cuando cambia o se desmonta
  useEffect(() => {
    return () => {
      if (previewAsset) {
        URL.revokeObjectURL(previewAsset.objectUrl);
      }
    };
  }, [previewAsset]);

  const activeAsset =
    previewImagePath && previewAsset?.path === previewImagePath
      ? previewAsset
      : null;
  const isReady = Boolean(activeAsset);
  const isFailed =
    Boolean(previewImagePath) &&
    failedPreview === previewImagePath &&
    !activeAsset;
  const isLoadingPreview = Boolean(previewImagePath) && !isReady && !isFailed;

  const waHref = buildWhatsAppShareUrl(message);
  const fbHref = buildFacebookShareUrl(url, quote || title);

  const copyValue = async (
    value: string,
    key: "url" | "msg",
    label: string
  ) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      toast.success(label);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      toast.info("Copia manualmente:", { description: value });
    }
  };

  const handleShareDirectImage = async () => {
    if (!activeAsset || sharingImage) return;
    setSharingImage(true);
    try {
      const result = await shareImageFileNative({
        file: activeAsset.file,
        title,
        text: message,
      });
      if (result === "unsupported") {
        window.open(waHref, "_blank", "noopener,noreferrer");
      }
    } finally {
      setSharingImage(false);
    }
  };

  const handleNativeShare = async () => {
    if (activeAsset && canShareFiles) {
      await handleShareDirectImage();
      return;
    }
    if (!getCanNativeShare()) return;
    try {
      await navigator.share({
        title,
        text: quote || message,
        url,
      });
    } catch {
      /* Cancelado */
    }
  };

  const handleDownloadImage = () => {
    if (!activeAsset) return;
    downloadShareImageAsset(activeAsset);
    toast.success("Imagen guardada (lista para enviar en WhatsApp o redes)");
  };

  return (
    <AdminModal
      open={open}
      onClose={onClose}
      maxWidthClass="max-w-lg"
      title={
        <span className="inline-flex items-center gap-2">
          <Share2 className="h-4.5 w-4.5 text-camel-deep" />
          Compartir
        </span>
      }
      description="Envía la imagen directamente a WhatsApp, Estados o redes sin esperar a que cargue la vista previa."
    >
      <div className="space-y-4">
        <div className="flex items-center gap-3 rounded-2xl border border-border bg-secondary/50 p-3">
          {image ? (
            <img
              src={image}
              alt={title}
              className="h-14 w-14 shrink-0 rounded-xl border border-border bg-card object-cover"
            />
          ) : null}
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold text-foreground">{title}</p>
            {subtitle && (
              <p className="mt-0.5 truncate text-xs text-muted-foreground">
                {subtitle}
              </p>
            )}
            {isAffiliateLink && (
              <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10.5px] font-bold text-emerald-800">
                <Handshake className="h-3 w-3" />
                Incluye tu enlace de afiliado
              </span>
            )}
          </div>
        </div>

        {open && previewImagePath && (
          <div className="overflow-hidden rounded-2xl border border-border bg-secondary/40">
            <div className="flex items-center justify-between gap-2 border-b border-border/70 px-3 py-1.5 text-[10.5px] font-semibold text-muted-foreground">
              <span>Tarjeta lista para compartir</span>
              <div className="flex items-center gap-2">
                {isReady && (
                  <button
                    type="button"
                    onClick={handleDownloadImage}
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
                  <span>Preparando imagen…</span>
                </div>
              )}
              {isFailed ? (
                <div className="flex h-full w-full items-center justify-center px-4 text-center text-xs text-muted-foreground">
                  No se pudo cargar la tarjeta, pero el enlace funciona correctamente.
                </div>
              ) : activeAsset ? (
                <img
                  src={activeAsset.objectUrl}
                  alt={`Vista previa de ${title}`}
                  className="h-full w-full object-cover"
                />
              ) : null}
            </div>
          </div>
        )}

        {canShareFiles && previewImagePath && !isFailed ? (
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => void handleShareDirectImage()}
              disabled={!isReady || sharingImage}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#25D366] px-4 text-xs font-bold text-white shadow-card transition hover:bg-[#1FB858] disabled:opacity-65"
            >
              {isLoadingPreview || sharingImage ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ImageIcon className="h-4 w-4" />
              )}
              {isLoadingPreview
                ? "Preparando imagen…"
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

        <div className="rounded-2xl border border-border bg-background p-3">
          <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            Enlace directo
          </p>
          <p className="mt-1 break-all font-mono text-xs text-foreground">
            {url}
          </p>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                void copyValue(url, "url", "Enlace copiado al portapapeles")
              }
              className="inline-flex h-8.5 items-center gap-1.5 rounded-full bg-primary px-3.5 text-xs font-semibold text-primary-foreground transition hover:bg-foreground/90"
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
                  message,
                  "msg",
                  "Texto y enlace copiados (listo para pegar en Facebook o WhatsApp)"
                )
              }
              className="inline-flex h-8.5 items-center gap-1.5 rounded-full border border-input bg-card px-3.5 text-xs font-semibold text-foreground transition hover:border-camel hover:bg-secondary"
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
                onClick={handleDownloadImage}
                className="inline-flex h-8.5 items-center gap-1.5 rounded-full border border-input bg-card px-3 text-xs font-semibold text-foreground transition hover:border-camel hover:bg-secondary"
              >
                <Download className="h-3.5 w-3.5" />
                Descargar imagen
              </button>
            )}

            {canNativeShare && !canShareFiles && (
              <button
                type="button"
                onClick={() => void handleNativeShare()}
                className="inline-flex h-8.5 items-center gap-1.5 rounded-full border border-input bg-secondary/70 px-3 text-xs font-semibold text-foreground hover:bg-secondary"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Más apps
              </button>
            )}
          </div>
        </div>
      </div>
    </AdminModal>
  );
}
