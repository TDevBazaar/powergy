using System.ComponentModel.DataAnnotations;
using System.Globalization;
using System.Text;
using Powergy.Api.Models;

namespace Powergy.Api.Contracts;

public sealed record PublicSellerResponse(
    string ReferralCode,
    string DisplayName,
    string WhatsAppPhone);

public sealed record PublicSellerProfileResponse(
    Guid Id,
    string Handle,
    string DisplayName,
    string? AvatarUrl,
    string? Bio,
    string? WhatsAppPhone,
    string AffiliateOrderRouting,
    int ActiveProductCount,
    int AffiliateEligibleCount,
    int AffiliatedShowcaseCount,
    DateTimeOffset JoinedAt,
    SellerReputationSummaryResponse? Reputation = null);

public sealed record PublicSellerDirectoryItemResponse(
    string Handle,
    string DisplayName,
    string? AvatarUrl,
    int ActiveProductCount,
    DateTimeOffset? LastActivityAt);

public sealed record RegisterSellerRequest
{
    [StringLength(100)]
    public string? DisplayName { get; init; }

    [StringLength(1000)]
    public string? AvatarUrl { get; init; }

    [StringLength(40)]
    public string? Store { get; init; }
}

public sealed record AdminSellerProfileResponse(
    Guid Id,
    string? Email,
    string? DisplayName,
    string? ReferralCode,
    string? WhatsAppPhone,
    string Role = UserRoles.Admin,
    string? AllowedStore = null,
    string? Handle = null,
    string? AvatarUrl = null,
    string? Bio = null,
    string AffiliateOrderRouting = AffiliateOrderRoutings.Owner,
    int WarningCount = 0,
    DateTimeOffset? SuspendedUntil = null,
    string? SuspensionReason = null,
    bool IsSuspended = false,
    Guid SupabaseUserId = default,
    SellerReputationSummaryResponse? Reputation = null);

public sealed record UpdateAdminSellerProfileRequest
{
    [StringLength(100)]
    public string? DisplayName { get; init; }

    [StringLength(40)]
    public string? ReferralCode { get; init; }

    [StringLength(60)]
    public string? Handle { get; init; }

    [StringLength(400)]
    public string? Bio { get; init; }

    [StringLength(1000)]
    public string? AvatarUrl { get; init; }

    [StringLength(30)]
    public string? WhatsAppPhone { get; init; }

    /// <summary>"owner" (default) or "affiliate".</summary>
    [StringLength(20)]
    public string? AffiliateOrderRouting { get; init; }
}

public static class SellerMappings
{
    public static string? NormalizeCodeOrNull(string? raw)
    {
        var value = raw?.Trim().ToLowerInvariant();
        return string.IsNullOrEmpty(value) ? null : value;
    }

    public static bool IsValidCode(string code) =>
        code.Length is >= 2 and <= 40
        && char.IsAsciiLetterOrDigit(code[0])
        && code.All(ch => char.IsAsciiLetterOrDigit(ch) || ch is '-' or '_');

    public static string? NormalizeHandleOrNull(string? raw)
    {
        var value = raw?.Trim().TrimStart('@').ToLowerInvariant();
        return string.IsNullOrEmpty(value) ? null : value;
    }

    public static bool IsValidHandle(string handle) =>
        handle.Length is >= 3 and <= 50
        && char.IsAsciiLetterOrDigit(handle[0])
        && char.IsAsciiLetterOrDigit(handle[^1])
        && !handle.Contains("--", StringComparison.Ordinal)
        && handle.All(ch => char.IsAsciiLetterOrDigit(ch) || ch is '-' or '_');

    public static string SlugifyHandle(string? seed)
    {
        if (string.IsNullOrWhiteSpace(seed))
        {
            return "vendedor";
        }

        var normalized = seed.Trim().Normalize(NormalizationForm.FormD);
        var builder = new StringBuilder(normalized.Length);
        var lastWasDash = false;
        foreach (var ch in normalized)
        {
            var category = CharUnicodeInfo.GetUnicodeCategory(ch);
            if (category == UnicodeCategory.NonSpacingMark)
            {
                continue;
            }

            var lower = char.ToLowerInvariant(ch);
            if (char.IsAsciiLetterOrDigit(lower))
            {
                builder.Append(lower);
                lastWasDash = false;
            }
            else if (!lastWasDash && builder.Length > 0)
            {
                builder.Append('-');
                lastWasDash = true;
            }
        }

        var result = builder.ToString().Trim('-');
        if (result.Length > 40)
        {
            result = result[..40].TrimEnd('-');
        }

        return result.Length >= 3 ? result : "vendedor";
    }

    public static string DisplayLabel(AdminUser admin)
    {
        var name = admin.DisplayName?.Trim();
        if (!string.IsNullOrEmpty(name))
        {
            return name;
        }

        var handle = admin.Handle?.Trim();
        if (!string.IsNullOrEmpty(handle))
        {
            return $"@{handle}";
        }

        var email = admin.Email?.Trim();
        if (!string.IsNullOrEmpty(email))
        {
            var at = email.IndexOf('@');
            return at > 0 ? email[..at] : email;
        }

        return "Vendedor";
    }
}
