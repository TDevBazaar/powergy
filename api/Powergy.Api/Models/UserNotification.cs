namespace Powergy.Api.Models;

/// <summary>Notificación interna para administradores, vendedores y afiliados.</summary>
public sealed class UserNotification
{
    public Guid Id { get; set; }
    public Guid RecipientAdminUserId { get; set; }
    public AdminUser RecipientAdminUser { get; set; } = null!;
    public string Store { get; set; } = StoreKeys.Deve;
    public string Type { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string Message { get; set; } = string.Empty;
    public string? EntityType { get; set; }
    public string? EntityId { get; set; }
    public string? MetadataJson { get; set; }
    public bool IsRead { get; set; }
    public DateTime? ReadAt { get; set; }
    public DateTime CreatedAt { get; set; }
}
