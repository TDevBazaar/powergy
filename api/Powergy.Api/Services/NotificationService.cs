using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Powergy.Api.Contracts;
using Powergy.Api.Data;
using Powergy.Api.Models;

namespace Powergy.Api.Services;

public interface INotificationService
{
    Task SendAsync(
        Guid recipientAdminUserId,
        string store,
        string type,
        string title,
        string message,
        string? entityType = null,
        string? entityId = null,
        object? metadata = null,
        CancellationToken cancellationToken = default);

    Task NotifySuperAdminsAsync(
        string store,
        string type,
        string title,
        string message,
        string? entityType = null,
        string? entityId = null,
        object? metadata = null,
        CancellationToken cancellationToken = default);

    Task<NotificationListResponse> GetForUserAsync(
        Guid recipientAdminUserId,
        NotificationQueryRequest request,
        CancellationToken cancellationToken);

    Task<int> GetUnreadCountAsync(
        Guid recipientAdminUserId,
        string? store,
        CancellationToken cancellationToken);

    Task MarkReadAsync(
        Guid recipientAdminUserId,
        Guid notificationId,
        CancellationToken cancellationToken);

    Task MarkAllReadAsync(
        Guid recipientAdminUserId,
        string? store,
        CancellationToken cancellationToken);
}

public sealed class NotificationService(
    PowergyDbContext db,
    ILogger<NotificationService> logger) : INotificationService
{
    private static readonly JsonSerializerOptions SerializerOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping
    };

    public async Task SendAsync(
        Guid recipientAdminUserId,
        string store,
        string type,
        string title,
        string message,
        string? entityType = null,
        string? entityId = null,
        object? metadata = null,
        CancellationToken cancellationToken = default)
    {
        var row = new UserNotification
        {
            Id = Guid.NewGuid(),
            RecipientAdminUserId = recipientAdminUserId,
            Store = StoreKeys.Resolve(store),
            Type = type,
            Title = TrimTo(title, 180),
            Message = TrimTo(message, 1000),
            EntityType = entityType,
            EntityId = entityId,
            MetadataJson = metadata is null ? null : JsonSerializer.Serialize(metadata, SerializerOptions),
            IsRead = false,
            CreatedAt = DateTime.UtcNow
        };

        db.UserNotifications.Add(row);
        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (Exception exception)
        {
            logger.LogError(
                exception,
                "No se pudo guardar notificación {Type} para usuario {RecipientId}.",
                type,
                recipientAdminUserId);
        }
    }

    public async Task NotifySuperAdminsAsync(
        string store,
        string type,
        string title,
        string message,
        string? entityType = null,
        string? entityId = null,
        object? metadata = null,
        CancellationToken cancellationToken = default)
    {
        var adminIds = await db.AdminUsers
            .AsNoTracking()
            .Where(admin => admin.IsActive && admin.Role == UserRoles.Admin)
            .Select(admin => admin.Id)
            .ToListAsync(cancellationToken);

        if (adminIds.Count == 0)
        {
            return;
        }

        var now = DateTime.UtcNow;
        var cleanStore = StoreKeys.Resolve(store);
        var metadataJson = metadata is null ? null : JsonSerializer.Serialize(metadata, SerializerOptions);
        var cleanTitle = TrimTo(title, 180);
        var cleanMessage = TrimTo(message, 1000);

        foreach (var adminId in adminIds)
        {
            db.UserNotifications.Add(new UserNotification
            {
                Id = Guid.NewGuid(),
                RecipientAdminUserId = adminId,
                Store = cleanStore,
                Type = type,
                Title = cleanTitle,
                Message = cleanMessage,
                EntityType = entityType,
                EntityId = entityId,
                MetadataJson = metadataJson,
                IsRead = false,
                CreatedAt = now
            });
        }

        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (Exception exception)
        {
            logger.LogError(
                exception,
                "No se pudieron guardar notificaciones {Type} para superadministradores.",
                type);
        }
    }

    public async Task<NotificationListResponse> GetForUserAsync(
        Guid recipientAdminUserId,
        NotificationQueryRequest request,
        CancellationToken cancellationToken)
    {
        var baseQuery = db.UserNotifications
            .AsNoTracking()
            .Where(item => item.RecipientAdminUserId == recipientAdminUserId);

        if (!string.IsNullOrWhiteSpace(request.Store))
        {
            var resolvedStore = StoreKeys.Resolve(request.Store);
            baseQuery = baseQuery.Where(item => item.Store == resolvedStore);
        }

        var unreadCount = await baseQuery.CountAsync(item => !item.IsRead, cancellationToken);
        var filtered = request.UnreadOnly ? baseQuery.Where(item => !item.IsRead) : baseQuery;

        var totalItems = await filtered.CountAsync(cancellationToken);
        var rows = await filtered
            .OrderByDescending(item => item.CreatedAt)
            .ThenByDescending(item => item.Id)
            .Skip((request.Page - 1) * request.PageSize)
            .Take(request.PageSize)
            .ToListAsync(cancellationToken);

        return new NotificationListResponse(
            rows.Select(ToResponse).ToArray(),
            unreadCount,
            request.Page,
            request.PageSize,
            totalItems,
            (int)Math.Ceiling(totalItems / (double)request.PageSize));
    }

    public Task<int> GetUnreadCountAsync(
        Guid recipientAdminUserId,
        string? store,
        CancellationToken cancellationToken)
    {
        var query = db.UserNotifications
            .AsNoTracking()
            .Where(item => item.RecipientAdminUserId == recipientAdminUserId && !item.IsRead);

        if (!string.IsNullOrWhiteSpace(store))
        {
            var resolvedStore = StoreKeys.Resolve(store);
            query = query.Where(item => item.Store == resolvedStore);
        }

        return query.CountAsync(cancellationToken);
    }

    public async Task MarkReadAsync(
        Guid recipientAdminUserId,
        Guid notificationId,
        CancellationToken cancellationToken)
    {
        var notification = await db.UserNotifications
            .FirstOrDefaultAsync(
                item => item.Id == notificationId && item.RecipientAdminUserId == recipientAdminUserId,
                cancellationToken);

        if (notification is null || notification.IsRead)
        {
            return;
        }

        notification.IsRead = true;
        notification.ReadAt = DateTime.UtcNow;
        await db.SaveChangesAsync(cancellationToken);
    }

    public async Task MarkAllReadAsync(
        Guid recipientAdminUserId,
        string? store,
        CancellationToken cancellationToken)
    {
        var now = DateTime.UtcNow;
        var query = db.UserNotifications
            .Where(item => item.RecipientAdminUserId == recipientAdminUserId && !item.IsRead);

        if (!string.IsNullOrWhiteSpace(store))
        {
            var resolvedStore = StoreKeys.Resolve(store);
            query = query.Where(item => item.Store == resolvedStore);
        }

        var unread = await query.ToListAsync(cancellationToken);

        if (unread.Count == 0)
        {
            return;
        }

        foreach (var item in unread)
        {
            item.IsRead = true;
            item.ReadAt = now;
        }

        await db.SaveChangesAsync(cancellationToken);
    }

    private static UserNotificationResponse ToResponse(UserNotification item) => new(
        item.Id,
        item.Store,
        item.Type,
        item.Title,
        item.Message,
        item.EntityType,
        item.EntityId,
        ParseMetadata(item.MetadataJson),
        item.IsRead,
        item.ReadAt is null ? null : new DateTimeOffset(DateTime.SpecifyKind(item.ReadAt.Value, DateTimeKind.Utc)),
        new DateTimeOffset(DateTime.SpecifyKind(item.CreatedAt, DateTimeKind.Utc)));

    private static JsonElement? ParseMetadata(string? json)
    {
        if (string.IsNullOrWhiteSpace(json))
        {
            return null;
        }

        try
        {
            return JsonSerializer.Deserialize<JsonElement>(json);
        }
        catch (JsonException)
        {
            return null;
        }
    }

    private static string TrimTo(string value, int maxLength)
    {
        var clean = value.Trim();
        return clean.Length <= maxLength ? clean : clean[..maxLength];
    }
}
