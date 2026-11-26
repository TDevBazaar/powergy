namespace Powergy.Api.Models;

/// <summary>Suscripción de un afiliado a un producto específico habilitado por su dueño.</summary>
public sealed class ProductAffiliation
{
    public Guid Id { get; set; }
    public string Store { get; set; } = StoreKeys.Deve;
    public Guid AffiliateUserId { get; set; }
    public AdminUser AffiliateUser { get; set; } = null!;
    public string ProductId { get; set; } = string.Empty;
    public Product Product { get; set; } = null!;
    public Guid? OwnerUserId { get; set; }
    public AdminUser? OwnerUser { get; set; }
    public string Status { get; set; } = AffiliationStatuses.Active;
    public DateTime CreatedAt { get; set; }
}
