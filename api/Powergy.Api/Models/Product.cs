namespace Powergy.Api.Models;

public sealed class Product
{
    public required string Id { get; set; }
    public required string Slug { get; set; }

    /// <summary>Tienda a la que pertenece el producto.</summary>
    public string Store { get; set; } = StoreKeys.Default;
    public Guid CategoryId { get; set; }
    public Category Category { get; set; } = null!;
    public Guid? OwnerAdminUserId { get; set; }
    public AdminUser? OwnerAdminUser { get; set; }
    public required string Subcategory { get; set; }
    public required string Brand { get; set; }
    public required string Model { get; set; }
    public required string Name { get; set; }
    public decimal? PriceUsd { get; set; }
    public required string Specifications { get; set; }
    public required string PrimaryImage { get; set; }
    public bool OnSale { get; set; }
    public int? DiscountPercent { get; set; }
    public bool Warranty { get; set; }
    public bool Transport { get; set; }
    public bool Invoice { get; set; }
    public int? TopRank { get; set; }
    public bool IsActive { get; set; } = true;

    /// <summary>Fecha de posicionamiento cronológico; se actualiza únicamente al crear o renovar (cada 24h).</summary>
    public DateTime BumpedAt { get; set; }

    public int RenewCount { get; set; }

    /// <summary>Indica si otros usuarios pueden afiliarse a este producto.</summary>
    public bool AllowAffiliates { get; set; }

    /// <summary>Tipo de comisión para afiliados: "percent" o "fixed_usd".</summary>
    public string? AffiliateCommissionType { get; set; }

    /// <summary>Valor de la comisión (% o monto en USD por unidad).</summary>
    public decimal? AffiliateCommissionValue { get; set; }

    /// <summary>Cuando un administrador retira el anuncio por moderación.</summary>
    public DateTime? ModeratedAt { get; set; }
    public Guid? ModeratedByAdminUserId { get; set; }
    public AdminUser? ModeratedByAdminUser { get; set; }
    public string? ModerationReason { get; set; }

    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
    public ICollection<ProductAffiliation> Affiliations { get; set; } = new List<ProductAffiliation>();
}
