namespace Powergy.Api.Models;

public sealed class AdminUser
{
    public Guid Id { get; set; }
    public Guid SupabaseUserId { get; set; }
    public string? Email { get; set; }
    public string? DisplayName { get; set; }
    public string? ReferralCode { get; set; }
    public string? WhatsAppPhone { get; set; }
    public required string Role { get; set; }

    /// <summary>Tienda permitida para cuentas con rol seller (null para superadmin global).</summary>
    public string? AllowedStore { get; set; }

    /// <summary>Slug público único del vendedor para /tienda/vendedor/[handle] y ?aff=[handle].</summary>
    public string? Handle { get; set; }

    public string? AvatarUrl { get; set; }
    public string? Bio { get; set; }

    /// <summary>Define a quién llega el WhatsApp en pedidos referidos: "owner" o "affiliate".</summary>
    public string AffiliateOrderRouting { get; set; } = AffiliateOrderRoutings.Owner;

    public int WarningCount { get; set; }
    public DateTime? SuspendedUntil { get; set; }
    public string? SuspensionReason { get; set; }

    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; }
    public ICollection<CustomerOrder> ClosedOrders { get; set; } = new List<CustomerOrder>();
    public ICollection<CustomerOrder> ReferredOrders { get; set; } = new List<CustomerOrder>();
    public ICollection<CustomerOrder> OwnedOrders { get; set; } = new List<CustomerOrder>();
    public ICollection<CustomerOrder> PurchasedOrders { get; set; } = new List<CustomerOrder>();
    public ICollection<CustomerOrderLine> RemovedOrderLines { get; set; } =
        new List<CustomerOrderLine>();
    public ICollection<AdminAuditLog> AuditLogs { get; set; } = new List<AdminAuditLog>();
    public ICollection<Product> OwnedProducts { get; set; } = new List<Product>();
    public ICollection<ProductAffiliation> Affiliations { get; set; } = new List<ProductAffiliation>();
    public ICollection<UserNotification> Notifications { get; set; } = new List<UserNotification>();
    public ICollection<SellerReview> ReceivedReviews { get; set; } = new List<SellerReview>();
    public ICollection<SellerReview> WrittenReviews { get; set; } = new List<SellerReview>();
}
