using System.ComponentModel.DataAnnotations;
using Powergy.Api.Models;

namespace Powergy.Api.Contracts;

public static class FidelityLevels
{
    public const string Destacada = "destacada";
    public const string Confiable = "confiable";
    public const string Nueva = "nueva";
    public const string EnObservacion = "en_observacion";
}

/// <summary>Resumen compacto de reputación y fidelidad de una cuenta.</summary>
public sealed record SellerReputationSummaryResponse(
    double AverageRating,
    int ReviewCount,
    int VerifiedReviewCount,
    int CompletedSalesCount,
    int CancelledOrdersCount,
    int? CompletionRate,
    int FidelityScore,
    string FidelityLevel,
    string FidelityLabel,
    int WarningCount)
{
    public static SellerReputationSummaryResponse Compute(
        double averageRating,
        int reviewCount,
        int verifiedReviewCount,
        int completedSalesCount,
        int cancelledOrdersCount,
        int warningCount,
        bool hasProfilePhoto,
        bool hasWhatsApp,
        DateTime joinedAtUtc,
        bool isSuperAdmin = false)
    {
        var cleanReviews = Math.Max(0, reviewCount);
        var cleanVerified = Math.Clamp(verifiedReviewCount, 0, cleanReviews);
        var cleanSales = Math.Max(0, completedSalesCount);
        var cleanCancelled = Math.Max(0, cancelledOrdersCount);
        var cleanWarnings = Math.Max(0, warningCount);
        var cleanAvg = cleanReviews > 0
            ? Math.Round(Math.Clamp(averageRating, 1.0, 5.0), 1, MidpointRounding.AwayFromZero)
            : 0.0;

        var totalFinishedOrders = cleanSales + cleanCancelled;
        int? completionRate = totalFinishedOrders > 0
            ? (int)Math.Round(cleanSales * 100.0 / totalFinishedOrders, MidpointRounding.AwayFromZero)
            : null;

        if (isSuperAdmin)
        {
            return new SellerReputationSummaryResponse(
                cleanAvg,
                cleanReviews,
                cleanVerified,
                cleanSales,
                cleanCancelled,
                completionRate,
                100,
                FidelityLevels.Destacada,
                "Alta fidelidad",
                0);
        }

        // Cálculo transparente de fidelidad (0-100):
        // - Cancelar solicitudes NO penaliza al vendedor (muchas consultas no se concretan).
        // - Base bayesiana de valoraciones (cuando hay reseñas) ponderada con 2 votos neutros de 4.0
        // - Progresión positiva por ventas cerradas confirmadas y compras verificadas
        // - Bonificaciones leves por perfil completo (foto + WhatsApp) y antigüedad
        // - Penalización clara únicamente por advertencias de moderación o malas valoraciones
        double score;
        if (cleanReviews > 0)
        {
            var bayesianAvg = ((cleanAvg * cleanReviews) + (4.0 * 2.0)) / (cleanReviews + 2.0);
            var ratingScore = (bayesianAvg / 5.0) * 100.0;
            score = ratingScore * 0.88;
        }
        else if (cleanSales > 0)
        {
            score = 68.0 + Math.Min(16.0, cleanSales * 2.5);
        }
        else
        {
            // Cuenta nueva sin historial aún: base neutra + perfil completo
            score = 65.0;
        }

        if (cleanVerified > 0)
        {
            score += Math.Min(6.0, cleanVerified * 2.0);
        }

        if (cleanReviews > 0 && cleanSales > 0)
        {
            score += Math.Min(8.0, cleanSales * 1.25);
        }

        if (hasProfilePhoto)
        {
            score += 3.0;
        }

        if (hasWhatsApp)
        {
            score += 3.0;
        }

        var accountAgeDays = Math.Max(0, (DateTime.UtcNow - joinedAtUtc).TotalDays);
        if (accountAgeDays >= 30)
        {
            score += 2.0;
        }

        score -= cleanWarnings * 18.0;

        var fidelityScore = (int)Math.Clamp(Math.Round(score, MidpointRounding.AwayFromZero), 0, 100);

        string level;
        string label;
        if (cleanWarnings > 0
            || (cleanReviews >= 2 && cleanAvg < 3.0)
            || fidelityScore < 50)
        {
            level = FidelityLevels.EnObservacion;
            label = "En observación";
        }
        else if (cleanReviews == 0 && cleanSales == 0)
        {
            level = FidelityLevels.Nueva;
            label = "Cuenta nueva";
        }
        else if (fidelityScore >= 85
            && (cleanReviews >= 3 || cleanSales >= 3)
            && (cleanReviews == 0 || cleanAvg >= 4.4))
        {
            level = FidelityLevels.Destacada;
            label = "Alta fidelidad";
        }
        else
        {
            level = FidelityLevels.Confiable;
            label = "Cuenta confiable";
        }

        return new SellerReputationSummaryResponse(
            cleanAvg,
            cleanReviews,
            cleanVerified,
            cleanSales,
            cleanCancelled,
            completionRate,
            fidelityScore,
            level,
            label,
            cleanWarnings);
    }
}

public sealed record SellerRatingBreakdownResponse(
    int Stars5,
    int Stars4,
    int Stars3,
    int Stars2,
    int Stars1);

public sealed record SellerReviewItemResponse(
    Guid Id,
    int Rating,
    string? Comment,
    bool IsVerifiedPurchase,
    string Store,
    Guid ReviewerId,
    string ReviewerName,
    string? ReviewerHandle,
    string? ReviewerAvatarUrl,
    DateTimeOffset CreatedAt,
    DateTimeOffset UpdatedAt);

public sealed record SellerReviewsPageResponse(
    SellerReputationSummaryResponse Reputation,
    SellerRatingBreakdownResponse Breakdown,
    IReadOnlyList<SellerReviewItemResponse> Items,
    SellerReviewItemResponse? MyReview,
    bool CanReview,
    bool HasVerifiedPurchase,
    int Page,
    int PageSize,
    int TotalItems,
    int TotalPages);

public sealed record UpsertSellerReviewRequest
{
    [Range(1, 5, ErrorMessage = "La calificación debe estar entre 1 y 5 estrellas.")]
    public int Rating { get; init; }

    [StringLength(500, ErrorMessage = "El comentario no puede superar los 500 caracteres.")]
    public string? Comment { get; init; }

    [StringLength(40)]
    public string? Store { get; init; }
}

public sealed record UpsertSellerReviewResponse(
    SellerReviewItemResponse Review,
    SellerReputationSummaryResponse Reputation,
    SellerRatingBreakdownResponse Breakdown);

public sealed record DeleteSellerReviewResponse(
    bool Deleted,
    SellerReputationSummaryResponse Reputation,
    SellerRatingBreakdownResponse Breakdown);
