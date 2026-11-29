namespace Powergy.Api.Models;

public static class UserRoles
{
    public const string Admin = "admin";
    public const string Seller = "seller";
}

public static class AffiliateCommissionTypes
{
    public const string Percent = "percent";
    public const string FixedUsd = "fixed_usd";

    public static string? Normalize(string? raw)
    {
        var value = raw?.Trim().ToLowerInvariant();
        return string.IsNullOrEmpty(value) ? null : value;
    }

    public static bool IsValid(string? value) =>
        value is Percent or FixedUsd;
}

public static class AffiliateOrderRoutings
{
    public const string Owner = "owner";
    public const string Affiliate = "affiliate";

    public static string NormalizeOrDefault(string? raw)
    {
        var value = raw?.Trim().ToLowerInvariant();
        return value is Affiliate ? Affiliate : Owner;
    }

    public static bool IsValid(string? raw)
    {
        var value = raw?.Trim().ToLowerInvariant();
        return value is Owner or Affiliate;
    }
}

public static class AffiliationStatuses
{
    public const string Active = "active";
    public const string Revoked = "revoked";
}

public static class AffiliateCommissionPayoutStatuses
{
    public const string Pending = "pending";
    public const string Paid = "paid";
    public const string Confirmed = "confirmed";
    public const string Disputed = "disputed";

    public static readonly IReadOnlyList<string> All =
        [Pending, Paid, Confirmed, Disputed];

    public static string? Normalize(string? raw)
    {
        var value = raw?.Trim().ToLowerInvariant();
        return string.IsNullOrEmpty(value) ? null : value;
    }

    public static bool IsValid(string? value) =>
        value is not null && All.Contains(value);
}

public static class NotificationTypes
{
    public const string AffiliateOrderReceived = "affiliate_order_received";
    public const string AffiliateOrderClosed = "affiliate_order_closed";
    public const string AffiliateCommissionPaid = "affiliate_commission_paid";
    public const string AffiliateCommissionConfirmed = "affiliate_commission_confirmed";
    public const string AffiliateCommissionDisputed = "affiliate_commission_disputed";
    public const string SellerOrderReceived = "seller_order_received";
    public const string NewProductPublished = "new_product_published";
    public const string ProductModerated = "product_moderated";
    public const string ProductRestored = "product_restored";
    public const string AdminNotice = "admin_notice";
    public const string SellerWarning = "seller_warning";
    public const string SellerSuspended = "seller_suspended";
    public const string SellerReinstated = "seller_reinstated";
    public const string SellerReviewReceived = "seller_review_received";
}

public static class SellerModerationActions
{
    public const string Notify = "notify";
    public const string Warn = "warn";
    public const string Suspend = "suspend";
    public const string Ban = "ban";
    public const string Unsuspend = "unsuspend";

    public static readonly IReadOnlyList<string> All =
        [Notify, Warn, Suspend, Ban, Unsuspend];
}
