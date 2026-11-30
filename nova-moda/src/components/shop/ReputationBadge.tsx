"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Award,
  BadgeCheck,
  CheckCircle2,
  Loader2,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  User,
} from "lucide-react";
import { toast } from "sonner";
import { formatDate } from "@/lib/format";
import {
  deleteMySellerReview,
  deleteSellerReviewAsAdmin,
  fetchSellerReviews,
  upsertSellerReview,
  type ApiSellerReputation,
  type ApiSellerReviewsPage,
  type FidelityLevel,
} from "@/lib/powergy-api";
import { href } from "@/lib/router";

const RATING_LABELS: Record<number, string> = {
  1: "Mala experiencia",
  2: "Regular",
  3: "Buena",
  4: "Muy buena",
  5: "Excelente",
};

function getFidelityStyle(level: FidelityLevel): {
  pillClass: string;
  barClass: string;
  Icon: typeof ShieldCheck;
} {
  switch (level) {
    case "destacada":
      return {
        pillClass:
          "border-emerald-300 bg-emerald-50 text-emerald-900",
        barClass: "bg-emerald-600",
        Icon: Award,
      };
    case "confiable":
      return {
        pillClass:
          "border-camel/40 bg-secondary text-foreground",
        barClass: "bg-camel",
        Icon: ShieldCheck,
      };
    case "en_observacion":
      return {
        pillClass:
          "border-rose-300 bg-rose-50 text-rose-800",
        barClass: "bg-rose-500",
        Icon: AlertTriangle,
      };
    default:
      return {
        pillClass:
          "border-border bg-background text-muted-foreground",
        barClass: "bg-camel/70",
        Icon: Sparkles,
      };
  }
}

export function ReputationBadge({
  reputation,
  size = "sm",
  showScore = false,
}: {
  reputation?: ApiSellerReputation | null;
  size?: "xs" | "sm";
  showScore?: boolean;
}) {
  if (!reputation) return null;
  const { pillClass, Icon } = getFidelityStyle(reputation.fidelityLevel);

  return (
    <span
      className={`inline-flex max-w-full items-center gap-1 whitespace-nowrap rounded-full border font-semibold tabular-nums ${pillClass} ${
        size === "xs"
          ? "px-2 py-0.5 text-[10px]"
          : "px-2.5 py-0.5 text-[11px]"
      }`}
    >
      <Icon className={size === "xs" ? "h-2.5 w-2.5" : "h-3 w-3"} />
      <span>{reputation.fidelityLabel}</span>
      {reputation.reviewCount > 0 ? (
        <>
          <span aria-hidden="true">·</span>
          <Star
            className={`${
              size === "xs" ? "h-2.5 w-2.5" : "h-3 w-3"
            } fill-amber-400 text-amber-500`}
          />
          <span>{reputation.averageRating.toFixed(1)}</span>
          <span className="opacity-75">({reputation.reviewCount})</span>
        </>
      ) : showScore ? (
        <>
          <span aria-hidden="true">·</span>
          <span>{reputation.fidelityScore}/100</span>
        </>
      ) : null}
    </span>
  );
}

export function AccountFidelityCard({
  reputation,
  title = "Fidelidad y valoración de tu cuenta",
}: {
  reputation?: ApiSellerReputation | null;
  title?: string;
}) {
  if (!reputation) return null;
  const { barClass } = getFidelityStyle(reputation.fidelityLevel);

  return (
    <div className="rounded-3xl border border-border bg-card p-5 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
          {title}
        </p>
        <ReputationBadge reputation={reputation} showScore />
      </div>

      <div className="mt-4">
        <div className="flex items-baseline justify-between text-xs">
          <span className="font-semibold text-foreground">
            Índice de fidelidad
          </span>
          <span className="font-display text-lg font-bold text-foreground tabular-nums">
            {reputation.fidelityScore}
            <span className="text-xs font-medium text-muted-foreground">
              /100
            </span>
          </span>
        </div>
        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-secondary">
          <div
            className={`h-full rounded-full transition-all ${barClass}`}
            style={{ width: `${Math.max(4, reputation.fidelityScore)}%` }}
          />
        </div>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-2xl border border-border bg-secondary/40 p-2.5">
          <p className="inline-flex items-center justify-center gap-1 font-display text-base font-bold text-foreground tabular-nums">
            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
            {reputation.reviewCount > 0
              ? reputation.averageRating.toFixed(1)
              : "—"}
          </p>
          <p className="mt-0.5 text-[10.5px] text-muted-foreground">
            {reputation.reviewCount}{" "}
            {reputation.reviewCount === 1 ? "reseña" : "reseñas"}
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-secondary/40 p-2.5">
          <p className="font-display text-base font-bold text-foreground tabular-nums">
            {reputation.completedSalesCount}
          </p>
          <p className="mt-0.5 text-[10.5px] text-muted-foreground">
            Ventas cerradas
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-secondary/40 p-2.5">
          <p className="inline-flex items-center justify-center gap-1 font-display text-base font-bold text-foreground tabular-nums">
            <BadgeCheck className="h-3.5 w-3.5 text-emerald-700" />
            {reputation.verifiedReviewCount}
          </p>
          <p className="mt-0.5 text-[10.5px] text-muted-foreground">
            Verificadas
          </p>
        </div>
      </div>

      <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
        Se calcula con tus valoraciones (con más peso para compras verificadas),
        ventas cerradas, perfil completo y buen historial sin sanciones.
        Cancelar solicitudes no penaliza tu puntaje.
      </p>
    </div>
  );
}

interface SellerReviewsSectionProps {
  sellerHandle: string;
  sellerName: string;
  initialReputation?: ApiSellerReputation | null;
  authToken: string;
  isOwnProfile: boolean;
  isSuperAdminViewer?: boolean;
  onRequireLogin: () => void | Promise<void>;
  onReputationUpdated?: (reputation: ApiSellerReputation) => void;
}

export function SellerReviewsSection({
  sellerHandle,
  sellerName,
  initialReputation = null,
  authToken,
  isOwnProfile,
  isSuperAdminViewer = false,
  onRequireLogin,
  onReputationUpdated,
}: SellerReviewsSectionProps) {
  const [data, setData] = useState<ApiSellerReviewsPage | null>(null);
  const [loadedKey, setLoadedKey] = useState("");
  const [page, setPage] = useState(1);
  const [refreshTick, setRefreshTick] = useState(0);

  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [moderatingId, setModeratingId] = useState<string | null>(null);

  const requestKey = `${sellerHandle}:${authToken}:${page}:${refreshTick}`;
  const loading = loadedKey !== requestKey;

  const triggerReload = useCallback(() => {
    setRefreshTick((n) => n + 1);
  }, []);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const key = requestKey;

    fetchSellerReviews(sellerHandle, {
      token: authToken || undefined,
      page,
      pageSize: 10,
      signal: controller.signal,
    })
      .then((res) => {
        if (!active || !res) return;
        setData(res);
        if (res.myReview) {
          setRating(res.myReview.rating);
          setComment(res.myReview.comment ?? "");
        }
        onReputationUpdated?.(res.reputation);
      })
      .catch(() => {
        /* Respaldo silencioso */
      })
      .finally(() => {
        if (active) setLoadedKey(key);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [requestKey, sellerHandle, authToken, page, onReputationUpdated]);

  const reputation = data?.reputation ?? initialReputation;
  const breakdown = data?.breakdown ?? {
    stars5: 0,
    stars4: 0,
    stars3: 0,
    stars2: 0,
    stars1: 0,
  };
  const totalReviews = reputation?.reviewCount ?? 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) {
      await onRequireLogin();
      return;
    }
    if (rating < 1 || rating > 5) {
      toast.error("Elige entre 1 y 5 estrellas.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await upsertSellerReview(sellerHandle, authToken, {
        rating,
        comment,
      });
      toast.success(
        data?.myReview
          ? "Tu valoración fue actualizada"
          : "¡Gracias por valorar esta cuenta!"
      );
      onReputationUpdated?.(res.reputation);
      setPage(1);
      triggerReload();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "No se pudo guardar tu valoración."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteOwn = async () => {
    if (!authToken || deleting) return;
    setDeleting(true);
    try {
      const res = await deleteMySellerReview(sellerHandle, authToken);
      setComment("");
      setRating(5);
      toast.info("Tu valoración fue eliminada");
      onReputationUpdated?.(res.reputation);
      setPage(1);
      triggerReload();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "No se pudo eliminar tu valoración."
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleAdminDelete = async (reviewId: string) => {
    if (!authToken || moderatingId) return;
    setModeratingId(reviewId);
    try {
      const res = await deleteSellerReviewAsAdmin(reviewId, authToken);
      toast.info("Reseña eliminada por moderación");
      onReputationUpdated?.(res.reputation);
      triggerReload();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "No se pudo eliminar la reseña."
      );
    } finally {
      setModeratingId(null);
    }
  };

  const breakdownRows = [
    { stars: 5, count: breakdown.stars5 },
    { stars: 4, count: breakdown.stars4 },
    { stars: 3, count: breakdown.stars3 },
    { stars: 2, count: breakdown.stars2 },
    { stars: 1, count: breakdown.stars1 },
  ];

  const activeStars = hoverRating || rating;

  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-12">
      {/* Resumen de fidelidad + desglose */}
      <div className="space-y-4 lg:col-span-5">
        {reputation && (
          <AccountFidelityCard
            reputation={reputation}
            title={`Fidelidad de ${sellerName}`}
          />
        )}

        <div className="rounded-3xl border border-border bg-card p-5 shadow-2xs">
          <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Distribución de estrellas
          </p>
          <div className="mt-3 space-y-2">
            {breakdownRows.map((row) => {
              const pct =
                totalReviews > 0
                  ? Math.round((row.count / totalReviews) * 100)
                  : 0;
              return (
                <div
                  key={row.stars}
                  className="flex items-center gap-2.5 text-xs"
                >
                  <span className="inline-flex w-10 shrink-0 items-center gap-1 font-semibold text-foreground tabular-nums">
                    {row.stars}
                    <Star className="h-3 w-3 fill-amber-400 text-amber-500" />
                  </span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-secondary">
                    <div
                      className="h-full rounded-full bg-amber-400 transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="w-8 shrink-0 text-right text-[11px] font-medium text-muted-foreground tabular-nums">
                    {row.count}
                  </span>
                </div>
              );
            })}
          </div>
          {reputation && reputation.verifiedReviewCount > 0 && (
            <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-800">
              <BadgeCheck className="h-3.5 w-3.5" />
              {reputation.verifiedReviewCount}{" "}
              {reputation.verifiedReviewCount === 1
                ? "reseña de compra verificada"
                : "reseñas de compras verificadas"}
            </p>
          )}
        </div>
      </div>

      {/* Formulario de valoración + listado de opiniones */}
      <div className="space-y-5 lg:col-span-7">
        {!isOwnProfile && (
          <div className="rounded-3xl border border-border bg-card p-5 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold text-foreground">
                {data?.myReview
                  ? "Edita tu valoración"
                  : `Califica a ${sellerName}`}
              </h3>
              {data?.hasVerifiedPurchase && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                  <CheckCircle2 className="h-3 w-3" />
                  Compra verificada
                </span>
              )}
            </div>

            {!authToken ? (
              <div className="mt-3 flex flex-col gap-3 rounded-2xl border border-camel/30 bg-secondary/40 p-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Inicia sesión con Google para calificar la atención, entrega y
                  confiabilidad de esta cuenta.
                </p>
                <button
                  type="button"
                  onClick={() => void onRequireLogin()}
                  className="inline-flex h-9 shrink-0 items-center justify-center rounded-full bg-primary px-4 text-xs font-bold text-primary-foreground transition hover:bg-foreground/90"
                >
                  Iniciar sesión para calificar
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="mt-3 space-y-3">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[1, 2, 3, 4, 5].map((starValue) => {
                      const active = starValue <= activeStars;
                      return (
                        <button
                          key={starValue}
                          type="button"
                          onMouseEnter={() => setHoverRating(starValue)}
                          onMouseLeave={() => setHoverRating(0)}
                          onClick={() => setRating(starValue)}
                          aria-label={`${starValue} estrellas`}
                          className="rounded-full p-1 transition hover:scale-110"
                        >
                          <Star
                            className={`h-6 w-6 transition ${
                              active
                                ? "fill-amber-400 text-amber-500"
                                : "text-muted-foreground/40"
                            }`}
                          />
                        </button>
                      );
                    })}
                    <span className="ml-2 text-xs font-semibold text-camel-deep">
                      {RATING_LABELS[activeStars]}
                    </span>
                  </div>
                </div>

                <div>
                  <textarea
                    rows={3}
                    maxLength={500}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Cuenta brevemente cómo fue tu experiencia (atención, rapidez, calidad del producto)…"
                    className="w-full rounded-2xl border border-input bg-background p-3 text-xs text-foreground focus:border-camel focus:outline-none"
                  />
                  <div className="mt-1 flex items-center justify-between text-[10.5px] text-muted-foreground">
                    <span>Opcional · máximo 500 caracteres</span>
                    <span className="tabular-nums">{comment.length}/500</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-5 text-xs font-bold text-primary-foreground transition hover:bg-foreground/90 disabled:opacity-50"
                  >
                    {submitting && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    {data?.myReview
                      ? "Actualizar valoración"
                      : "Publicar valoración"}
                  </button>

                  {data?.myReview && (
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={() => void handleDeleteOwn()}
                      className="inline-flex h-9 items-center gap-1 rounded-full border border-border bg-background px-3.5 text-xs font-semibold text-muted-foreground hover:border-destructive/40 hover:text-destructive disabled:opacity-50"
                    >
                      {deleting ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                      Quitar mi valoración
                    </button>
                  )}
                </div>
              </form>
            )}
          </div>
        )}

        {/* Listado de reseñas */}
        <div className="rounded-3xl border border-border bg-card p-5 shadow-2xs">
          <h3 className="font-display text-base font-bold text-foreground">
            Opiniones de compradores ({totalReviews})
          </h3>

          {loading && !data ? (
            <div className="flex items-center justify-center py-10 text-xs text-muted-foreground">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-camel-deep" />
              Cargando valoraciones…
            </div>
          ) : !data || data.items.length === 0 ? (
            <p className="mt-4 rounded-2xl border border-dashed border-border bg-secondary/30 px-4 py-8 text-center text-xs text-muted-foreground">
              Esta cuenta aún no tiene valoraciones escritas.{" "}
              {!isOwnProfile &&
                "Sé el primero en compartir tu experiencia arriba."}
            </p>
          ) : (
            <ul className="mt-4 space-y-3">
              {data.items.map((item) => (
                <li
                  key={item.id}
                  className="rounded-2xl border border-border/80 bg-secondary/25 p-3.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      {item.reviewerAvatarUrl ? (
                        <img
                          src={item.reviewerAvatarUrl}
                          alt={item.reviewerName}
                          className="h-9 w-9 shrink-0 rounded-full border border-border object-cover"
                        />
                      ) : (
                        <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-secondary text-camel-deep">
                          <User className="h-4 w-4" />
                        </span>
                      )}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {item.reviewerHandle ? (
                            <a
                              href={href(
                                `/vendedor/${encodeURIComponent(item.reviewerHandle)}`
                              )}
                              className="truncate text-xs font-bold text-foreground hover:text-camel-deep"
                            >
                              {item.reviewerName}
                            </a>
                          ) : (
                            <span className="truncate text-xs font-bold text-foreground">
                              {item.reviewerName}
                            </span>
                          )}
                          {item.isVerifiedPurchase && (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                              <BadgeCheck className="h-3 w-3" />
                              Compra verificada
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 text-[11px] text-muted-foreground">
                          <span className="inline-flex items-center gap-0.5">
                            {[1, 2, 3, 4, 5].map((s) => (
                              <Star
                                key={s}
                                className={`h-3 w-3 ${
                                  s <= item.rating
                                    ? "fill-amber-400 text-amber-500"
                                    : "text-muted-foreground/30"
                                }`}
                              />
                            ))}
                          </span>
                          <span>·</span>
                          <span>{formatDate(item.updatedAt)}</span>
                        </div>
                      </div>
                    </div>

                    {isSuperAdminViewer && (
                      <button
                        type="button"
                        disabled={moderatingId === item.id}
                        onClick={() => void handleAdminDelete(item.id)}
                        title="Eliminar reseña (moderación)"
                        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100 disabled:opacity-50"
                      >
                        {moderatingId === item.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Trash2 className="h-3 w-3" />
                        )}
                      </button>
                    )}
                  </div>

                  {item.comment && (
                    <p className="mt-2.5 whitespace-pre-line text-xs leading-relaxed text-foreground/85">
                      {item.comment}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}

          {data && data.totalPages > 1 && (
            <div className="mt-4 flex items-center justify-between border-t border-border pt-3 text-xs">
              <button
                type="button"
                disabled={page <= 1 || loading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-full border border-input bg-background px-3.5 py-1.5 font-semibold disabled:opacity-40"
              >
                Anterior
              </button>
              <span className="text-muted-foreground tabular-nums">
                Página {page} de {data.totalPages}
              </span>
              <button
                type="button"
                disabled={page >= data.totalPages || loading}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-full border border-input bg-background px-3.5 py-1.5 font-semibold disabled:opacity-40"
              >
                Siguiente
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
