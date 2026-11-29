"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  CheckCircle2,
  ClipboardList,
  Handshake,
  Loader2,
  MessageCircle,
  ShieldCheck,
  ShoppingBag,
  Store,
  UserCheck,
} from "lucide-react";
import { Separator } from "@/components/ui/separator";
import {
  ImagePreviewModal,
  ZoomableThumb,
  type PreviewImageData,
} from "@/components/admin/ImagePreviewModal";
import { CompleteProfileModal } from "@/components/shop/CompleteProfileModal";
import { EmptyState } from "@/components/shop/EmptyState";
import {
  isProfileComplete,
  registerCurrentSeller,
  type AdminSellerProfile,
} from "@/lib/admin-api";
import {
  cartSubtotal,
  hasUnpricedLines,
  useCartLinesState,
} from "@/lib/catalog";
import { formatPrice, formatPriceLabel } from "@/lib/format";
import {
  buildOrderPreviewImagePath,
  buildOrderPreviewPath,
} from "@/lib/order-preview";
import { NOVA_STORE, apiSend, type ApiOrder } from "@/lib/powergy-api";
import {
  readStoredReferral,
  resolveActiveReferralForCheckout,
} from "@/lib/referral";
import { href, navigate } from "@/lib/router";
import { useNova } from "@/lib/store";
import { getSupabaseClient } from "@/lib/supabase";
import type { CartLine } from "@/lib/types";
import { whatsappUrl } from "@/lib/whatsapp";

const MAX_ORDER_LINES = 30;

interface SellerOrderGroup {
  key: string;
  sellerName: string;
  sellerHandle: string | null;
  sellerPhone: string | null;
  lines: CartLine[];
  subtotal: number;
}

interface ConfirmedOrderSummary {
  id: string;
  subtotal: number;
  total: number;
  status: string;
  createdAt: string;
  sellerName: string;
  whatsappUrl: string;
  whatsappRouting: string | null;
  whatsappRecipientName: string;
  affiliateHandle: string | null;
  totalAffiliateCommissionUsd: number | null;
}

function buildWhatsAppMessage(
  order: ApiOrder,
  lines: CartLine[],
  subtotal: number,
  previewUrl: string,
  adminUrl: string
): string {
  const greetingName =
    order.whatsAppRecipientName?.trim() ||
    order.ownerDisplayName?.trim() ||
    "NOVA MODA";
  const detalle = lines
    .map(
      (l) =>
        `• ${l.qty} × ${l.product.name} — ${
          l.product.price > 0 ? formatPrice(l.lineTotal) : "precio por confirmar"
        }`
    )
    .join("\n");

  const extraLines: string[] = [];
  if (order.buyerDisplayName || order.buyerWhatsAppPhone) {
    const buyerLabel = [
      order.buyerDisplayName?.trim(),
      order.buyerWhatsAppPhone ? `(${order.buyerWhatsAppPhone})` : null,
    ]
      .filter(Boolean)
      .join(" ");
    if (buyerLabel) {
      extraLines.push(`👤 Comprador: ${buyerLabel}`);
    }
  }
  if (order.affiliateHandle) {
    const commText =
      typeof order.totalAffiliateCommissionUsd === "number" &&
      order.totalAffiliateCommissionUsd > 0
        ? ` (Comisión estimada: ${formatPrice(order.totalAffiliateCommissionUsd)})`
        : "";
    extraLines.push(
      `🤝 Referido por afiliado: @${order.affiliateHandle}${commText}`
    );
  }

  return [
    `Hola ${greetingName}, quiero confirmar este pedido de NOVA MODA.`,
    "",
    `📋 Pedido: ${order.reference}`,
    ...extraLines,
    "",
    "Artículos:",
    detalle,
    "",
    `Subtotal: ${formatPrice(subtotal)}`,
    "Envío: Por confirmar vía WhatsApp",
    `Total productos: ${formatPrice(subtotal)}`,
    "",
    "🖼️ Vista previa con fotos:",
    previewUrl,
    "",
    "🔗 Enlace directo al pedido (Panel):",
    adminUrl,
  ].join("\n");
}

export function CheckoutView() {
  const { lines, pending } = useCartLinesState();
  const clearCart = useNova((s) => s.clearCart);
  const [confirmedOrders, setConfirmedOrders] = useState<
    ConfirmedOrderSummary[]
  >([]);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const [previewImage, setPreviewImage] = useState<PreviewImageData | null>(
    null
  );
  const [activeAffiliateHandle, setActiveAffiliateHandle] = useState<
    string | null
  >(null);

  // Sesión del comprador y perfil obligatorio (nombre + WhatsApp)
  const [authChecking, setAuthChecking] = useState(true);
  const [authToken, setAuthToken] = useState("");
  const [googleName, setGoogleName] = useState<string | null>(null);
  const [buyerProfile, setBuyerProfile] = useState<AdminSellerProfile | null>(
    null
  );
  const [googleLoading, setGoogleLoading] = useState(false);

  const subtotal = cartSubtotal(lines);
  const sinPrecio = hasUnpricedLines(lines);

  useEffect(() => {
    let active = true;
    let client: ReturnType<typeof getSupabaseClient> | null = null;
    try {
      client = getSupabaseClient();
    } catch {
      Promise.resolve().then(() => {
        if (active) setAuthChecking(false);
      });
      return () => {
        active = false;
      };
    }

    const loadSession = async (
      session: {
        access_token: string;
        user: { user_metadata?: Record<string, unknown> };
      } | null
    ) => {
      if (!active) return;
      if (!session?.access_token) {
        setAuthToken("");
        setBuyerProfile(null);
        setGoogleName(null);
        setAuthChecking(false);
        return;
      }

      const tok = session.access_token;
      const meta = session.user.user_metadata ?? {};
      const displayName =
        (typeof meta.full_name === "string" && meta.full_name) ||
        (typeof meta.name === "string" && meta.name) ||
        null;
      const avatarUrl =
        (typeof meta.avatar_url === "string" && meta.avatar_url) ||
        (typeof meta.picture === "string" && meta.picture) ||
        null;

      setAuthToken(tok);
      setGoogleName(displayName);
      try {
        const prof = await registerCurrentSeller(tok, {
          displayName,
          avatarUrl,
        });
        if (!active) return;
        setBuyerProfile(prof);
      } catch (err) {
        if (!active) return;
        setSendError(
          err instanceof Error
            ? err.message
            : "No pudimos verificar tu cuenta."
        );
      } finally {
        if (active) setAuthChecking(false);
      }
    };

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_event, nextSession) => {
      void loadSession(nextSession);
    });

    client.auth
      .getSession()
      .then(({ data }) => void loadSession(data.session))
      .catch(() => {
        if (active) setAuthChecking(false);
      });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const handleGoogleSignIn = async () => {
    setGoogleLoading(true);
    setSendError("");
    try {
      const client = getSupabaseClient();
      const origin = window.location.origin;
      const { error } = await client.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${origin}/auth/callback?next=${encodeURIComponent("/pedido")}`,
        },
      });
      if (error) {
        setSendError(error.message);
        setGoogleLoading(false);
      }
    } catch (err) {
      setSendError(
        err instanceof Error
          ? err.message
          : "No pudimos iniciar sesión con Google."
      );
      setGoogleLoading(false);
    }
  };

  const handleSignOut = async () => {
    try {
      const client = getSupabaseClient();
      await client.auth.signOut();
    } catch {
      /* Ignorar */
    }
    setAuthToken("");
    setBuyerProfile(null);
  };

  const profileComplete = isProfileComplete(buyerProfile);
  const needsProfilePopup = Boolean(
    authToken && buyerProfile && !buyerProfile.isSuspended && !profileComplete
  );

  // Agrupa automáticamente por vendedor (1 pedido y 1 botón WhatsApp por vendedor)
  const sellerGroups = useMemo<SellerOrderGroup[]>(() => {
    const map = new Map<string, SellerOrderGroup>();
    for (const line of lines) {
      const ownerId =
        line.product.owner?.id ??
        line.product.ownerAdminUserId ??
        "nova-moda-default";
      const existing = map.get(ownerId);
      if (existing) {
        existing.lines.push(line);
        existing.subtotal += line.lineTotal;
      } else {
        map.set(ownerId, {
          key: ownerId,
          sellerName: line.product.owner?.displayName ?? "NOVA MODA",
          sellerHandle: line.product.owner?.handle ?? null,
          sellerPhone: line.product.owner?.whatsAppPhone ?? null,
          lines: [line],
          subtotal: line.lineTotal,
        });
      }
    }
    return Array.from(map.values());
  }, [lines]);

  const previewItems = useMemo(
    () =>
      lines.map((l) => ({
        productId: l.productId,
        qty: l.qty,
        name: l.product.name,
        price: l.product.price,
        image: l.product.images[0] || l.product.image,
        categoryName: l.product.categoryName,
        slug: l.product.slug,
      })),
    [lines]
  );

  const warmupPath =
    previewItems.length > 0
      ? buildOrderPreviewImagePath("warmup", previewItems)
      : "";

  useEffect(() => {
    if (confirmedOrders.length > 0 || !warmupPath) return;
    const controller = new AbortController();
    void fetch(warmupPath, { signal: controller.signal }).catch(() => {});
    return () => controller.abort();
  }, [confirmedOrders.length, warmupPath]);

  useEffect(() => {
    if (confirmedOrders.length > 0 || lines.length === 0) return;
    let active = true;
    resolveActiveReferralForCheckout(1500)
      .then((ref) => {
        if (!active) return;
        const current = ref ?? readStoredReferral();
        if (current?.kind === "affiliate") {
          setActiveAffiliateHandle(current.code);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [confirmedOrders.length, lines.length]);

  if (confirmedOrders.length > 0) {
    const isMulti = confirmedOrders.length > 1;
    return (
      <div className="mx-auto max-w-2xl px-4 pb-20 pt-10 text-center sm:px-6">
        <div className="rounded-[2rem] bg-card p-7 shadow-card sm:p-10">
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <CheckCircle2 className="h-9 w-9" />
          </span>
          <h1 className="mt-5 text-2xl font-bold tracking-tight sm:text-3xl">
            {isMulti
              ? `¡${confirmedOrders.length} pedidos registrados!`
              : "¡Pedido registrado!"}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            {isMulti
              ? "Como tu carrito incluía artículos de distintos vendedores, dividimos tu compra automáticamente. Envía cada pedido por WhatsApp tocando su botón correspondiente:"
              : `Tu pedido ${confirmedOrders[0].id} quedó registrado. Continúa en WhatsApp para confirmar disponibilidad, pago y entrega.`}
          </p>

          <div className="mt-6 space-y-4 text-left">
            {confirmedOrders.map((order) => (
              <div
                key={order.id}
                className="rounded-2xl border border-border bg-secondary/45 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-bold text-foreground">
                      {order.id}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-card px-2.5 py-0.5 text-xs font-semibold text-foreground ring-1 ring-border">
                      <Store className="h-3 w-3 text-camel-deep" />
                      {order.sellerName}
                    </span>
                  </div>
                  <span className="text-base font-bold text-foreground tabular-nums">
                    {formatPrice(order.total)}
                  </span>
                </div>

                {order.affiliateHandle && (
                  <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-900">
                    <Handshake className="h-3 w-3" />
                    Afiliado acreditado: @{order.affiliateHandle}
                    {order.whatsappRouting === "affiliate"
                      ? " (atención directa por afiliado)"
                      : ""}
                  </p>
                )}

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <a
                    href={order.whatsappUrl || whatsappUrl("Hola NOVA MODA")}
                    target={isMulti ? "_blank" : undefined}
                    rel={isMulti ? "noopener noreferrer" : undefined}
                    className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-full bg-emerald-700 px-5 text-xs font-semibold text-white shadow-card transition hover:bg-emerald-800 sm:flex-none"
                  >
                    <MessageCircle className="h-4 w-4" />
                    Enviar a {order.whatsappRecipientName}
                  </a>
                  <button
                    type="button"
                    onClick={() =>
                      navigate(`/admin?order=${encodeURIComponent(order.id)}`)
                    }
                    className="inline-flex h-10 items-center gap-1 rounded-full border border-input bg-card px-3.5 text-xs font-semibold text-muted-foreground hover:border-camel hover:text-foreground"
                  >
                    <ClipboardList className="h-3.5 w-3.5" />
                    Panel
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-7 flex justify-center">
            <button
              type="button"
              onClick={() => navigate("/catalogo")}
              className="inline-flex h-11 items-center justify-center rounded-full border border-input bg-card px-6 text-sm font-semibold text-foreground transition hover:border-camel hover:bg-secondary"
            >
              Seguir comprando
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (pending && lines.length === 0) {
    return (
      <div className="mx-auto max-w-2xl px-4 pb-16 pt-6 sm:px-6 sm:pt-8 animate-pulse">
        <div className="mb-6 space-y-2 sm:mb-7">
          <div className="h-3 w-28 rounded-md bg-secondary" />
          <div className="h-9 w-56 rounded-md bg-secondary" />
        </div>
        <div className="h-96 rounded-[1.5rem] bg-secondary/70 shadow-card" />
      </div>
    );
  }

  if (lines.length === 0) {
    return (
      <div className="mx-auto max-w-6xl px-4 pb-16 pt-8 sm:px-6">
        <EmptyState
          icon={ShoppingBag}
          title="No hay nada que pedir"
          description="Tu carrito está vacío. Añade algunos productos antes de completar el pedido."
          ctaLabel="Ir al catálogo"
          ctaHref="/catalogo"
        />
      </div>
    );
  }

  const handleConfirm = async (e: FormEvent) => {
    e.preventDefault();
    if (!authToken || !buyerProfile) {
      setSendError("Inicia sesión con Google para confirmar tu pedido.");
      return;
    }
    if (buyerProfile.isSuspended) {
      setSendError(
        buyerProfile.suspensionReason
          ? `Tu cuenta tiene una restricción activa: ${buyerProfile.suspensionReason}`
          : "Tu cuenta tiene una restricción activa y no puede realizar compras."
      );
      return;
    }
    if (!profileComplete) {
      setSendError(
        "Completa tu nombre y número de WhatsApp para continuar con la compra."
      );
      return;
    }
    if (sellerGroups.some((g) => g.lines.length > MAX_ORDER_LINES)) {
      setSendError(
        `Cada pedido admite hasta ${MAX_ORDER_LINES} artículos distintos por vendedor. Ajusta tu carrito antes de continuar.`
      );
      return;
    }

    setSending(true);
    setSendError("");
    try {
      const referral = await resolveActiveReferralForCheckout(1500);
      const origin =
        typeof window !== "undefined" ? window.location.origin : "";
      const createdSummaries: ConfirmedOrderSummary[] = [];
      const warmupFetches: Promise<Response>[] = [];

      for (const group of sellerGroups) {
        const respuesta = await apiSend<ApiOrder>("orders", {
          method: "POST",
          token: authToken,
          body: {
            store: NOVA_STORE,
            idempotencyKey: crypto.randomUUID(),
            affiliateHandle:
              referral?.kind === "affiliate" ? referral.code : undefined,
            referralCode:
              referral?.kind === "legacy" ? referral.code : undefined,
            items: group.lines.map((l) => ({
              productId: l.productId,
              quantity: l.qty,
            })),
          },
        });

        const groupPreviewItems = group.lines.map((l) => ({
          productId: l.productId,
          qty: l.qty,
          name: l.product.name,
          price: l.product.price,
          image: l.product.images[0] || l.product.image,
          categoryName: l.product.categoryName,
          slug: l.product.slug,
        }));

        const previewUrl = `${origin}${buildOrderPreviewPath(
          respuesta.reference,
          groupPreviewItems
        )}`;
        const ogImageUrl = `${origin}${buildOrderPreviewImagePath(
          respuesta.reference,
          groupPreviewItems
        )}`;
        const adminUrl = `${origin}/admin?order=${encodeURIComponent(
          respuesta.reference
        )}`;

        const mensaje = buildWhatsAppMessage(
          respuesta,
          group.lines,
          group.subtotal,
          previewUrl,
          adminUrl
        );

        const recipientPhone =
          respuesta.whatsAppRecipientPhone ??
          (referral?.kind === "legacy" ? referral.whatsAppPhone : null) ??
          group.sellerPhone ??
          null;

        const urlWa = whatsappUrl(mensaje, recipientPhone);
        warmupFetches.push(fetch(previewUrl), fetch(ogImageUrl));

        createdSummaries.push({
          id: respuesta.reference,
          subtotal: group.subtotal,
          total: group.subtotal,
          status: respuesta.status,
          createdAt: respuesta.createdAt,
          sellerName: respuesta.ownerDisplayName ?? group.sellerName,
          whatsappUrl: urlWa,
          whatsappRouting: respuesta.whatsAppRouting ?? null,
          whatsappRecipientName:
            respuesta.whatsAppRecipientName ??
            respuesta.ownerDisplayName ??
            group.sellerName,
          affiliateHandle: respuesta.affiliateHandle ?? null,
          totalAffiliateCommissionUsd:
            respuesta.totalAffiliateCommissionUsd ?? null,
        });
      }

      clearCart();
      setConfirmedOrders(createdSummaries);
      window.scrollTo({ top: 0 });

      await Promise.race([
        Promise.allSettled(warmupFetches),
        new Promise<void>((resolve) => setTimeout(resolve, 1100)),
      ]);

      if (createdSummaries.length === 1 && createdSummaries[0].whatsappUrl) {
        try {
          window.location.assign(createdSummaries[0].whatsappUrl);
        } catch {
          /* Botón manual disponible */
        }
      }
    } catch (error) {
      setSendError(
        error instanceof Error
          ? error.message
          : "No pudimos registrar el pedido. Inténtalo de nuevo."
      );
    } finally {
      setSending(false);
    }
  };

  const totalQty = lines.reduce((a, l) => a + l.qty, 0);

  return (
    <div className="mx-auto max-w-2xl px-4 pb-16 pt-6 sm:px-6 sm:pt-8">
      <header className="mb-6 sm:mb-7">
        <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-camel-deep">
          ÚLTIMO PASO
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
          Confirmar pedido
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {sellerGroups.length > 1
            ? `Tu carrito incluye productos de ${sellerGroups.length} vendedores distintos. Generaremos una referencia NM-… y su botón de WhatsApp separado para cada vendedor.`
            : "Revisa tu selección y confirma para registrar el pedido y continuar por WhatsApp con vista previa de fotos."}
        </p>
      </header>

      <form onSubmit={handleConfirm} noValidate>
        <section className="rounded-[1.5rem] bg-card p-4 shadow-card sm:p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-base font-semibold">Tu pedido</h2>
            <div className="flex items-center gap-2">
              {activeAffiliateHandle && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                  <Handshake className="h-3 w-3" />
                  Afiliado @{activeAffiliateHandle}
                </span>
              )}
              <span className="text-xs text-muted-foreground">
                {totalQty} {totalQty === 1 ? "artículo" : "artículos"}
              </span>
            </div>
          </div>

          <div className="mt-4 space-y-4">
            {sellerGroups.map((group) => (
              <div
                key={group.key}
                className="rounded-2xl border border-border bg-secondary/30 p-3.5"
              >
                <div className="mb-3 flex items-center justify-between gap-2 border-b border-border/70 pb-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-foreground">
                    <Store className="h-3.5 w-3.5 text-camel-deep" />
                    {group.sellerName}
                    {group.sellerHandle && (
                      <span className="font-mono text-[11px] font-normal text-muted-foreground">
                        @{group.sellerHandle}
                      </span>
                    )}
                  </span>
                  <span className="text-xs font-bold text-foreground tabular-nums">
                    {formatPrice(group.subtotal)}
                  </span>
                </div>

                <ul className="space-y-3">
                  {group.lines.map((l) => (
                    <li
                      key={l.productId}
                      className="flex min-w-0 items-center gap-3"
                    >
                      <span className="relative shrink-0">
                        <ZoomableThumb
                          src={l.product.images[0]}
                          alt={l.product.name}
                          onPreview={setPreviewImage}
                          priority
                          className="h-16 w-14 rounded-xl"
                        />
                        <span className="pointer-events-none absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-foreground px-1 text-[10px] font-semibold text-background shadow-card">
                          {l.qty}
                        </span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-2 break-words text-[13.5px] font-medium leading-snug sm:text-[14px]">
                          {l.product.name}
                        </span>
                        <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
                          {l.product.categoryName}
                        </span>
                      </span>
                      <span className="shrink-0 text-right">
                        {l.product.onSale &&
                        l.product.discountPercent &&
                        l.product.discountPercent > 0 &&
                        l.product.price > 0 &&
                        l.product.originalPrice > l.product.price ? (
                          <>
                            <span className="block text-[13.5px] font-semibold text-[#B3402E] tabular-nums sm:text-sm">
                              {formatPriceLabel(l.lineTotal)}
                            </span>
                            <span className="mt-0.5 flex items-center justify-end gap-1 text-[10.5px]">
                              <span className="text-muted-foreground line-through tabular-nums">
                                {formatPrice(l.product.originalPrice * l.qty)}
                              </span>
                              <span className="rounded-full bg-[#B3402E]/12 px-1.5 py-0.5 font-bold text-[#B3402E] tabular-nums">
                                -{l.product.discountPercent}%
                              </span>
                            </span>
                          </>
                        ) : (
                          <span className="text-[13.5px] font-semibold tabular-nums sm:text-sm">
                            {formatPriceLabel(l.lineTotal)}
                          </span>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <Separator className="my-4 bg-border" />

          <div className="space-y-2.5 text-sm">
            <div className="flex items-baseline justify-between gap-3">
              <span className="shrink-0 text-muted-foreground">Subtotal</span>
              <span className="text-right font-medium tabular-nums">
                {formatPrice(subtotal)}
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-3">
              <span className="shrink-0 text-muted-foreground">Envío</span>
              <span className="text-right text-xs font-medium text-camel-deep">
                Por confirmar por WhatsApp
              </span>
            </div>
            <Separator className="bg-border" />
            <div className="flex items-baseline justify-between gap-3 text-base">
              <span className="shrink-0 font-semibold">Total productos</span>
              <span className="text-right font-bold tabular-nums">
                {formatPrice(subtotal)}
              </span>
            </div>
          </div>

          {sinPrecio && (
            <p className="mt-3 rounded-2xl bg-secondary/70 p-3 text-[12px] leading-relaxed text-muted-foreground">
              Tu pedido incluye artículos sin precio publicado: los confirmamos
              contigo por WhatsApp.
            </p>
          )}

          {sendError && (
            <p className="mt-3 rounded-2xl bg-destructive/10 p-3 text-[12px] leading-relaxed text-destructive">
              {sendError}
            </p>
          )}

          {authChecking ? (
            <div className="mt-6 flex h-12 items-center justify-center gap-2 rounded-full border border-input bg-secondary/50 text-xs font-semibold text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin text-camel-deep" />
              Comprobando tu cuenta…
            </div>
          ) : !authToken || !buyerProfile ? (
            <div className="mt-6 space-y-3 rounded-2xl border border-camel/30 bg-secondary/50 p-4 text-center">
              <p className="inline-flex items-center justify-center gap-1.5 text-xs font-bold text-foreground">
                <ShieldCheck className="h-4 w-4 text-camel-deep" />
                Inicia sesión para confirmar tu pedido
              </p>
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                Usamos el nombre y WhatsApp de tu cuenta automáticamente (sin
                formularios repetidos) para que el vendedor y el afiliado puedan
                dar seguimiento a tu solicitud. Tu carrito se mantendrá intacto.
              </p>
              <button
                type="button"
                onClick={() => void handleGoogleSignIn()}
                disabled={googleLoading}
                className="inline-flex h-11 w-full items-center justify-center gap-2.5 rounded-full border border-input bg-card px-5 text-xs font-bold text-foreground shadow-card transition hover:border-camel hover:bg-background disabled:opacity-50"
              >
                {googleLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin text-camel-deep" />
                ) : (
                  <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.64Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.3v3.09A12 12 0 0 0 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.29 14.29A7.22 7.22 0 0 1 4.91 12c0-.79.14-1.56.38-2.29V6.62H1.3A12 12 0 0 0 0 12c0 1.94.46 3.77 1.3 5.38l3.99-3.09Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.3 6.62l3.99 3.09c.94-2.84 3.59-4.95 6.71-4.95Z"
                    />
                  </svg>
                )}
                Continuar con Google y confirmar pedido
              </button>
            </div>
          ) : (
            <>
              <div className="mt-5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200/80 bg-emerald-50/70 px-3.5 py-2.5 text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-950">
                  <UserCheck className="h-3.5 w-3.5 text-emerald-700" />
                  Comprando como{" "}
                  <strong>{buyerProfile.displayName || "Tu cuenta"}</strong>
                  {buyerProfile.whatsAppPhone && (
                    <span className="font-mono text-[11px] font-medium text-emerald-800">
                      · WA +{buyerProfile.whatsAppPhone}
                    </span>
                  )}
                </span>
                <a
                  href={href("/admin?tab=enlace")}
                  className="text-[11px] font-semibold text-camel-deep hover:underline"
                >
                  Editar datos
                </a>
              </div>

              <button
                type="submit"
                disabled={sending || !profileComplete || buyerProfile.isSuspended}
                className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground shadow-card transition hover:bg-foreground/90 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <MessageCircle className="h-4 w-4" />
                {sending
                  ? "Registrando pedido…"
                  : sellerGroups.length > 1
                    ? `Confirmar ${sellerGroups.length} pedidos`
                    : "Confirmar y abrir WhatsApp"}
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => navigate("/carrito")}
            className="mt-2 inline-flex h-10 w-full items-center justify-center rounded-full text-[13px] font-medium text-muted-foreground transition hover:bg-secondary hover:text-foreground"
          >
            Volver al carrito
          </button>
        </section>
      </form>

      <CompleteProfileModal
        key={buyerProfile?.id ?? "nova-checkout-onboarding"}
        open={needsProfilePopup}
        token={authToken}
        profile={buyerProfile}
        defaultName={googleName}
        contextLabel="confirmar tu compra en NOVA MODA"
        onCompleted={setBuyerProfile}
        onSignOut={handleSignOut}
      />

      <ImagePreviewModal
        image={previewImage}
        onClose={() => setPreviewImage(null)}
      />
    </div>
  );
}
