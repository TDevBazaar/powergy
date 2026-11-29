"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Copy,
  ExternalLink,
  Handshake,
  Link2,
  ListChecks,
  Loader2,
  MessageCircle,
  Store,
  UserCheck,
} from "lucide-react";
import { toast } from "sonner";
import { ProfileAvatarUploader } from "@/components/shop/ProfileAvatarUploader";
import { AccountFidelityCard } from "@/components/shop/ReputationBadge";
import { FacebookIcon, WhatsAppIcon } from "@/components/shop/ShareModal";
import {
  updateAdminSellerProfile,
  type AdminSellerProfile,
} from "@/lib/admin-api";
import type { AffiliateOrderRouting } from "@/lib/powergy-api";
import {
  buildAffiliateShowcaseUrl,
  buildSellerProfileUrl,
  buildShareReferralUrl,
  normalizeHandle,
  normalizeReferralCode,
  sanitizeHandleInput,
  sanitizeReferralCodeInput,
} from "@/lib/referral";
import {
  buildFacebookShareUrl,
  buildPublicationShareMessage,
  buildWhatsAppShareUrl,
} from "@/lib/share";
import { normalizeWhatsAppPhone } from "@/lib/whatsapp";

interface SellerLinkTabProps {
  token: string;
  profile: AdminSellerProfile | null;
  available: boolean;
  loading: boolean;
  onUpdated: (profile: AdminSellerProfile) => void;
  onOpenShareSelection?: () => void;
}

export function SellerLinkTab({
  token,
  profile,
  available,
  loading,
  onUpdated,
  onOpenShareSelection,
}: SellerLinkTabProps) {
  const [displayName, setDisplayName] = useState(profile?.displayName ?? "");
  const [handle, setHandle] = useState(profile?.handle ?? "");
  const [bio, setBio] = useState(profile?.bio ?? "");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(
    profile?.avatarUrl ?? null
  );
  const [whatsAppPhone, setWhatsAppPhone] = useState(
    profile?.whatsAppPhone ?? ""
  );
  const [routing, setRouting] = useState<AffiliateOrderRouting>(
    profile?.affiliateOrderRouting ?? "owner"
  );
  const [referralCode, setReferralCode] = useState(profile?.referralCode ?? "");
  const [saving, setSaving] = useState(false);

  const isSuperAdmin = profile?.role === "admin";

  if (!available) {
    return (
      <div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
        El perfil de vendedor no está habilitado en el servidor actual.
      </div>
    );
  }

  if (loading && !profile) {
    return (
      <div className="flex items-center justify-center py-12 text-sm text-muted-foreground">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-camel-deep" />
        Cargando tu perfil…
      </div>
    );
  }

  const copyUrl = async (url: string, label: string) => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success(label, { description: url });
    } catch {
      toast.info("Copia manualmente:", { description: url });
    }
  };

  const handleAvatarChange = async (nextUrl: string | null) => {
    setAvatarUrl(nextUrl);
    if (!profile) return;
    try {
      const updated = await updateAdminSellerProfile(token, {
        displayName: displayName.trim() || profile.displayName || null,
        handle: normalizeHandle(handle.trim()) ?? profile.handle,
        bio: bio.trim() || null,
        avatarUrl: nextUrl ?? "",
        whatsAppPhone:
          normalizeWhatsAppPhone(whatsAppPhone.trim()) ?? profile.whatsAppPhone,
        affiliateOrderRouting: routing,
        ...(isSuperAdmin
          ? {
              referralCode:
                normalizeReferralCode(referralCode.trim()) ??
                profile.referralCode,
            }
          : {}),
      });
      onUpdated(updated);
      toast.success(
        nextUrl ? "Foto de perfil actualizada" : "Foto de perfil eliminada"
      );
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Subimos la foto, pero pulsa «Guardar perfil» para aplicarla."
      );
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = displayName.trim();
    if (cleanName.length < 2 || cleanName.length > 100) {
      toast.error(
        "El nombre visible o de tienda debe tener entre 2 y 100 caracteres."
      );
      return;
    }
    if (bio.trim().length > 400) {
      toast.error("La descripción del perfil no puede superar los 400 caracteres.");
      return;
    }

    const rawHandle = handle.trim();
    const validHandle = rawHandle ? normalizeHandle(rawHandle) : null;
    if (rawHandle && !validHandle) {
      toast.error(
        "El @usuario debe tener entre 3 y 50 caracteres (letras minúsculas, números, - o _)."
      );
      return;
    }

    const rawPhone = whatsAppPhone.trim();
    const validPhone = rawPhone ? normalizeWhatsAppPhone(rawPhone) : null;
    if (!validPhone) {
      toast.error(
        "Tu número de WhatsApp con código de país es obligatorio para comprar y vender (7 a 15 dígitos, ej. 5352529615)."
      );
      return;
    }

    const rawCode = referralCode.trim();
    const validCode = isSuperAdmin && rawCode ? normalizeReferralCode(rawCode) : null;
    if (isSuperAdmin && rawCode && !validCode) {
      toast.error(
        "El código legacy debe tener entre 2 y 40 caracteres (letras, números, - o _)."
      );
      return;
    }
    if (isSuperAdmin && validCode && !validPhone) {
      toast.error("Ingresa tu WhatsApp si deseas mantener un código legacy (?v=).");
      return;
    }

    setSaving(true);
    try {
      const updated = await updateAdminSellerProfile(token, {
        displayName: cleanName,
        handle: validHandle,
        bio: bio.trim() || null,
        avatarUrl: avatarUrl ?? "",
        whatsAppPhone: validPhone,
        affiliateOrderRouting: routing,
        ...(isSuperAdmin ? { referralCode: validCode } : {}),
      });
      onUpdated(updated);
      toast.success("Perfil de vendedor actualizado");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo guardar.");
    } finally {
      setSaving(false);
    }
  };

  const activeHandle = normalizeHandle(profile?.handle);
  const activeLegacyCode = normalizeReferralCode(profile?.referralCode);

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <form
        onSubmit={handleSave}
        className="space-y-4 rounded-3xl border border-border bg-card p-5 shadow-2xs sm:p-6 lg:col-span-7"
      >
        <div>
          <h2 className="font-display text-lg font-bold text-foreground">
            Mi perfil público de vendedor y afiliados
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Configura tu foto de perfil, nombre,{" "}
            <span className="font-mono font-semibold">@usuario</span> público,
            número de WhatsApp para recibir pedidos y cómo prefieres atender las
            ventas traídas por tus afiliados.
          </p>
        </div>

        <ProfileAvatarUploader
          avatarUrl={avatarUrl}
          displayName={displayName || profile?.displayName}
          supabaseUserId={profile?.supabaseUserId}
          disabled={saving}
          onChange={handleAvatarChange}
        />

        <div className="grid gap-3.5 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-foreground">
              Nombre visible o tienda
            </label>
            <input
              type="text"
              maxLength={100}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Ej. María Boutique"
              className="mt-1 h-10 w-full rounded-xl border border-border px-3 text-sm text-foreground focus:border-camel focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-foreground">
              @usuario público (URL de tu tienda)
            </label>
            <div className="relative mt-1">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-sm font-bold text-muted-foreground/70">
                @
              </span>
              <input
                type="text"
                maxLength={50}
                value={handle}
                onChange={(e) => setHandle(sanitizeHandleInput(e.target.value))}
                placeholder="maria-boutique"
                className="h-10 w-full rounded-xl border border-border pl-7 pr-3 font-mono text-sm text-foreground focus:border-camel focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-foreground">
            WhatsApp para recibir pedidos (con código de país) *
          </label>
          <input
            type="tel"
            maxLength={30}
            value={whatsAppPhone}
            onChange={(e) => setWhatsAppPhone(e.target.value)}
            placeholder="Ej. 5359749037"
            className="mt-1 h-10 w-full rounded-xl border border-border px-3 text-sm text-foreground focus:border-camel focus:outline-none"
          />
          <p className="mt-1 text-[11px] text-muted-foreground">
            Los clientes que compren tus productos abrirán WhatsApp a este
            número (sin espacios ni símbolos, con código de país).
          </p>
        </div>

        <div>
          <label className="block text-xs font-semibold text-foreground">
            Descripción corta / Bio (opcional)
          </label>
          <textarea
            rows={2}
            maxLength={400}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Ej. Ropa, calzado y accesorios seleccionados con entrega en La Habana."
            className="mt-1 w-full rounded-xl border border-border p-3 text-sm text-foreground focus:border-camel focus:outline-none"
          />
        </div>

        {/* Enrutamiento WhatsApp para pedidos de afiliados */}
        <div className="space-y-2.5 rounded-2xl border border-border bg-secondary/40/70 p-4">
          <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
            <MessageCircle className="h-4 w-4 text-emerald-600" />
            ¿A quién le llega el WhatsApp cuando un afiliado vende un producto tuyo?
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2">
            <label
              className={`flex cursor-pointer flex-col gap-1 rounded-2xl border p-3 transition ${
                routing === "owner"
                  ? "border-camel bg-secondary/80 ring-1 ring-camel/30"
                  : "border-border bg-card hover:bg-secondary/40"
              }`}
            >
              <span className="flex items-center justify-between text-xs font-bold text-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <UserCheck className="h-3.5 w-3.5 text-camel-deep" />
                  A mi WhatsApp (Dueño)
                </span>
                <input
                  type="radio"
                  name="affiliateOrderRouting"
                  value="owner"
                  checked={routing === "owner"}
                  onChange={() => setRouting("owner")}
                  className="accent-[#8F6A4B]"
                />
              </span>
              <span className="text-[11px] leading-relaxed text-muted-foreground">
                Atiendes directo al cliente. El pedido indica quién fue el
                afiliado + su comisión, y el afiliado recibe una notificación
                automática.
              </span>
            </label>

            <label
              className={`flex cursor-pointer flex-col gap-1 rounded-2xl border p-3 transition ${
                routing === "affiliate"
                  ? "border-camel bg-secondary/80 ring-1 ring-camel/30"
                  : "border-border bg-card hover:bg-secondary/40"
              }`}
            >
              <span className="flex items-center justify-between text-xs font-bold text-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <Handshake className="h-3.5 w-3.5 text-emerald-600" />
                  Al WhatsApp del afiliado
                </span>
                <input
                  type="radio"
                  name="affiliateOrderRouting"
                  value="affiliate"
                  checked={routing === "affiliate"}
                  onChange={() => setRouting("affiliate")}
                  className="accent-[#8F6A4B]"
                />
              </span>
              <span className="text-[11px] leading-relaxed text-muted-foreground">
                El afiliado atiende al cliente y coordina la entrega contigo.
                Ambos reciben notificación y el pedido queda registrado.
              </span>
            </label>
          </div>
        </div>

        {isSuperAdmin && (
          <div className="rounded-2xl border border-border bg-card p-3.5">
            <label className="block text-xs font-semibold text-foreground/80">
              Código legacy de administrador (?v=) — opcional
            </label>
            <input
              type="text"
              maxLength={40}
              value={referralCode}
              onChange={(e) =>
                setReferralCode(sanitizeReferralCodeInput(e.target.value))
              }
              placeholder="Ej. novamoda"
              className="mt-1 h-9 w-full rounded-xl border border-border px-3 font-mono text-xs text-foreground"
            />
          </div>
        )}

        <div className="pt-1">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-6 text-xs font-semibold text-white transition hover:bg-foreground/90 disabled:opacity-50"
          >
            {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Guardar perfil
          </button>
        </div>
      </form>

      <div className="space-y-4 lg:col-span-5">
        <AccountFidelityCard reputation={profile?.reputation} />

        <aside className="space-y-4 rounded-3xl border border-border bg-card p-5 shadow-2xs sm:p-6">
        <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-secondary text-camel-deep">
          <Link2 className="h-5 w-5" />
        </span>
        <div>
          <h3 className="font-display text-base font-bold text-foreground">
            Tus enlaces públicos
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Comparte tu página para que clientes compren tus artículos o para
            que otros vendedores se afilien a tus productos elegibles.
          </p>
        </div>

        {activeHandle ? (
          <div className="space-y-3">
            {onOpenShareSelection && (
              <button
                type="button"
                onClick={onOpenShareSelection}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-primary px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-foreground/90"
              >
                <ListChecks className="h-4 w-4" />
                Elegir productos específicos para una publicación
              </button>
            )}
            {[
              {
                label: "Mi tienda / perfil de vendedor",
                icon: Store,
                url: buildSellerProfileUrl(activeHandle),
                href: `/vendedor/${encodeURIComponent(activeHandle)}`,
                isAffiliateShowcase: false,
              },
              {
                label: "Mi vitrina de afiliados (?aff=)",
                icon: Handshake,
                url: buildAffiliateShowcaseUrl(activeHandle),
                href: `/vendedor/${encodeURIComponent(activeHandle)}?tab=afiliados&aff=${encodeURIComponent(activeHandle)}`,
                isAffiliateShowcase: true,
              },
              ...(isSuperAdmin && activeLegacyCode
                ? [
                    {
                      label: "Enlace legacy (?v=)",
                      icon: Link2,
                      url: buildShareReferralUrl(activeLegacyCode, "/"),
                      href: `/?v=${encodeURIComponent(activeLegacyCode)}`,
                      isAffiliateShowcase: false,
                    },
                  ]
                : []),
            ].map((item) => {
              const Icon = item.icon;
              const sellerLabel =
                profile?.displayName?.trim() || `@${activeHandle}`;
              const shareText = buildPublicationShareMessage(
                {
                  sellerName: sellerLabel,
                  isSelection: false,
                  isAffiliateShowcase: item.isAffiliateShowcase,
                },
                item.url
              );
              return (
                <div
                  key={item.label}
                  className="rounded-2xl border border-border bg-secondary/40 p-3.5"
                >
                  <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    <Icon className="h-3.5 w-3.5 text-camel-deep" />
                    {item.label}
                  </p>
                  <p className="mt-1 break-all font-mono text-xs text-foreground">
                    {item.url}
                  </p>
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    <a
                      href={buildWhatsAppShareUrl(shareText)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-full bg-[#25D366] px-3 py-1 text-xs font-bold text-white transition hover:bg-[#1FB858]"
                    >
                      <WhatsAppIcon className="h-3 w-3" />
                      WhatsApp
                    </a>
                    <a
                      href={buildFacebookShareUrl(
                        item.url,
                        item.isAffiliateShowcase
                          ? `Productos recomendados por ${sellerLabel}`
                          : `Catálogo de ${sellerLabel} en NOVA MODA`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-full bg-[#1877F2] px-3 py-1 text-xs font-bold text-white transition hover:bg-[#1465CE]"
                    >
                      <FacebookIcon className="h-3 w-3" />
                      Facebook
                    </a>
                    <button
                      type="button"
                      onClick={() =>
                        void copyUrl(item.url, `${item.label} copiado`)
                      }
                      className="inline-flex items-center gap-1 rounded-full border border-camel/40 bg-card px-3 py-1 text-xs font-semibold text-foreground hover:bg-secondary"
                    >
                      <Copy className="h-3 w-3" />
                      Copiar
                    </button>
                    <Link
                      href={item.href}
                      target="_blank"
                      className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-3 py-1 text-xs font-semibold text-foreground/80 hover:bg-zinc-100"
                    >
                      <ExternalLink className="h-3 w-3" />
                      Abrir
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-xs leading-relaxed text-muted-foreground">
            Define tu <span className="font-mono font-semibold">@usuario</span>{" "}
            a la izquierda para generar tu página pública de vendedor y enlaces
            de afiliado.
          </p>
        )}
        </aside>
      </div>
    </div>
  );
}
