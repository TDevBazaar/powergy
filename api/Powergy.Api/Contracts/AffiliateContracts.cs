using System.ComponentModel.DataAnnotations;

namespace Powergy.Api.Contracts;

public sealed record SubscribeAffiliateRequest
{
    [StringLength(40, MinimumLength = 2)]
    public string? Store { get; init; }

    /// <summary>Optional seller handle to affiliate to ALL their eligible products at once.</summary>
    [StringLength(60)]
    public string? SellerHandle { get; init; }

    /// <summary>Optional explicit list of product IDs to affiliate to.</summary>
    [MaxLength(100)]
    public IReadOnlyList<string>? ProductIds { get; init; }
}

public sealed record SubscribeAffiliateResponse(
    int SubscribedCount,
    int AlreadySubscribedCount,
    int SkippedCount,
    IReadOnlyList<string> SubscribedProductIds);

public sealed record MyAffiliationItemResponse(
    Guid Id,
    string ProductId,
    string ProductSlug,
    string ProductName,
    string PrimaryImage,
    string CategoryName,
    decimal? EffectivePriceUsd,
    bool ProductIsActive,
    bool AllowAffiliates,
    string? CommissionType,
    decimal? CommissionValue,
    decimal? EstimatedCommissionUsd,
    Guid? OwnerId,
    string? OwnerHandle,
    string OwnerDisplayName,
    string? OwnerWhatsAppPhone,
    string OwnerAffiliateOrderRouting,
    DateTimeOffset CreatedAt);

public sealed record PublicAffiliateShowcaseResponse(
    PublicSellerProfileResponse Affiliate,
    IReadOnlyList<ProductResponse> Products);
