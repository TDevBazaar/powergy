namespace Powergy.Api.Models;

/// <summary>Valoración de un comprador/usuario hacia la cuenta de un vendedor (1-5 estrellas).</summary>
public sealed class SellerReview
{
    public Guid Id { get; set; }
    public Guid SellerAdminUserId { get; set; }
    public AdminUser SellerAdminUser { get; set; } = null!;

    public Guid ReviewerAdminUserId { get; set; }
    public AdminUser ReviewerAdminUser { get; set; } = null!;

    /// <summary>Tienda desde la cual se dejó la valoración (deve o nova-moda).</summary>
    public string Store { get; set; } = StoreKeys.Deve;

    /// <summary>Pedido cerrado asociado automáticamente cuando existe una compra verificada.</summary>
    public Guid? OrderId { get; set; }
    public CustomerOrder? Order { get; set; }

    public bool IsVerifiedPurchase { get; set; }
    public int Rating { get; set; }
    public string? Comment { get; set; }

    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
}
