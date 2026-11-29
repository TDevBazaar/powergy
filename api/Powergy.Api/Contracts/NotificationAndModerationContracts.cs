using System.ComponentModel.DataAnnotations;
using System.Text.Json;

namespace Powergy.Api.Contracts;

public sealed record NotificationQueryRequest
{
    [StringLength(40, MinimumLength = 2)]
    public string? Store { get; init; }

    public bool UnreadOnly { get; init; }

    [Range(1, 1_000_000)]
    public int Page { get; init; } = 1;

    [Range(1, 100)]
    public int PageSize { get; init; } = 25;
}

public sealed record UserNotificationResponse(
    Guid Id,
    string Store,
    string Type,
    string Title,
    string Message,
    string? EntityType,
    string? EntityId,
    JsonElement? Metadata,
    bool IsRead,
    DateTimeOffset? ReadAt,
    DateTimeOffset CreatedAt);

public sealed record NotificationListResponse(
    IReadOnlyList<UserNotificationResponse> Items,
    int UnreadCount,
    int Page,
    int PageSize,
    int TotalItems,
    int TotalPages);

public sealed record UnreadNotificationCountResponse(int UnreadCount);

public sealed record ModerationRecentProductsQueryRequest
{
    [StringLength(40, MinimumLength = 2)]
    public string? Store { get; init; }

    public bool OnlySellers { get; init; } = true;

    public bool? IsActive { get; init; }

    [StringLength(120)]
    public string? Q { get; init; }

    [Range(1, 1_000_000)]
    public int Page { get; init; } = 1;

    [Range(1, 100)]
    public int PageSize { get; init; } = 25;
}

public sealed record ModerationProductItemResponse(
    string Id,
    string Slug,
    string Name,
    string Category,
    string PrimaryImage,
    decimal? PriceUsd,
    bool IsActive,
    bool AllowAffiliates,
    string? AffiliateCommissionType,
    decimal? AffiliateCommissionValue,
    DateTimeOffset CreatedAt,
    DateTimeOffset BumpedAt,
    DateTimeOffset? ModeratedAt,
    string? ModerationReason,
    Guid? OwnerId,
    string? OwnerHandle,
    string OwnerDisplayName,
    string? OwnerEmail,
    string? OwnerRole,
    int OwnerWarningCount,
    bool OwnerIsActive,
    DateTimeOffset? OwnerSuspendedUntil);

public sealed record HideProductModerationRequest
{
    [StringLength(40, MinimumLength = 2)]
    public string? Store { get; init; }

    [Required, StringLength(500, MinimumLength = 3)]
    public required string Reason { get; init; }

    public bool WarnSeller { get; init; }
}

public sealed record ModerationSellersQueryRequest
{
    [StringLength(40, MinimumLength = 2)]
    public string? Store { get; init; }

    [StringLength(120)]
    public string? Q { get; init; }

    /// <summary>"all" | "active" | "suspended" | "banned"</summary>
    [StringLength(20)]
    public string? Status { get; init; }

    [Range(1, 1_000_000)]
    public int Page { get; init; } = 1;

    [Range(1, 100)]
    public int PageSize { get; init; } = 25;
}

public sealed record ModerationSellerItemResponse(
    Guid Id,
    string? Email,
    string DisplayName,
    string? Handle,
    string? AvatarUrl,
    string? WhatsAppPhone,
    string Role,
    string? AllowedStore,
    bool IsActive,
    int WarningCount,
    DateTimeOffset? SuspendedUntil,
    string? SuspensionReason,
    bool IsSuspended,
    int ActiveProductCount,
    int HiddenProductCount,
    DateTimeOffset CreatedAt);

public sealed record SellerModerationActionRequest
{
    [StringLength(40, MinimumLength = 2)]
    public string? Store { get; init; }

    /// <summary>"notify" | "warn" | "suspend" | "ban" | "unsuspend"</summary>
    [Required, RegularExpression("^(notify|warn|suspend|ban|unsuspend)$")]
    public required string Action { get; init; }

    [StringLength(160)]
    public string? Title { get; init; }

    [Required, StringLength(500, MinimumLength = 3)]
    public required string Reason { get; init; }

    /// <summary>Hours for temporary suspension (e.g. 24, 72, 168, 720).</summary>
    [Range(1, 8760)]
    public int? DurationHours { get; init; }

    /// <summary>Optionally hides all active products of the seller in the store.</summary>
    public bool HideActiveProducts { get; init; }
}
