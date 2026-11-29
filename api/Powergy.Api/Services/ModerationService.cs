using Microsoft.EntityFrameworkCore;
using Powergy.Api.Contracts;
using Powergy.Api.Data;
using Powergy.Api.Exceptions;
using Powergy.Api.Models;

namespace Powergy.Api.Services;

public interface IModerationService
{
    Task<PagedResponse<ModerationProductItemResponse>> GetRecentProductsAsync(
        ModerationRecentProductsQueryRequest request,
        CancellationToken cancellationToken);

    Task HideProductAsync(
        string productId,
        HideProductModerationRequest request,
        Guid moderatorAdminUserId,
        CancellationToken cancellationToken);

    Task RestoreProductAsync(
        string productId,
        string? store,
        Guid moderatorAdminUserId,
        CancellationToken cancellationToken);

    Task<PagedResponse<ModerationSellerItemResponse>> GetSellersAsync(
        ModerationSellersQueryRequest request,
        CancellationToken cancellationToken);

    Task<ModerationSellerItemResponse> ApplySellerActionAsync(
        Guid sellerId,
        SellerModerationActionRequest request,
        Guid moderatorAdminUserId,
        CancellationToken cancellationToken);
}

public sealed class ModerationService(
    PowergyDbContext db,
    IAuditLogService audit,
    INotificationService notifications) : IModerationService
{
    public async Task<PagedResponse<ModerationProductItemResponse>> GetRecentProductsAsync(
        ModerationRecentProductsQueryRequest request,
        CancellationToken cancellationToken)
    {
        var store = StoreKeys.Resolve(request.Store ?? StoreKeys.Deve);
        var query = db.Products
            .AsNoTracking()
            .Include(product => product.Category)
            .Include(product => product.OwnerAdminUser)
            .Where(product => product.Store == store);

        if (request.OnlySellers)
        {
            query = query.Where(product =>
                product.OwnerAdminUser != null && product.OwnerAdminUser.Role == UserRoles.Seller);
        }

        if (request.IsActive is { } isActive)
        {
            query = query.Where(product => product.IsActive == isActive);
        }

        var trimmedQ = request.Q?.Trim();
        if (!string.IsNullOrEmpty(trimmedQ))
        {
            var pattern = $"%{trimmedQ.Replace("\\", "\\\\").Replace("%", "\\%").Replace("_", "\\_")}%";
            query = query.Where(product =>
                EF.Functions.ILike(product.Name, pattern, "\\")
                || EF.Functions.ILike(product.Brand, pattern, "\\")
                || (product.OwnerAdminUser != null
                    && ((product.OwnerAdminUser.DisplayName != null
                            && EF.Functions.ILike(product.OwnerAdminUser.DisplayName, pattern, "\\"))
                        || (product.OwnerAdminUser.Email != null
                            && EF.Functions.ILike(product.OwnerAdminUser.Email, pattern, "\\"))
                        || (product.OwnerAdminUser.Handle != null
                            && EF.Functions.ILike(product.OwnerAdminUser.Handle, pattern, "\\")))));
        }

        var totalItems = await query.CountAsync(cancellationToken);
        var rows = await query
            .OrderByDescending(product => product.CreatedAt)
            .ThenByDescending(product => product.Id)
            .Skip((request.Page - 1) * request.PageSize)
            .Take(request.PageSize)
            .ToListAsync(cancellationToken);

        var items = rows.Select(product => new ModerationProductItemResponse(
            product.Id,
            product.Slug,
            product.Name,
            product.Category.Name,
            product.PrimaryImage,
            ProductPricing.GetEffectivePriceUsd(product),
            product.IsActive,
            product.AllowAffiliates,
            product.AllowAffiliates ? product.AffiliateCommissionType : null,
            product.AllowAffiliates ? product.AffiliateCommissionValue : null,
            Utc(product.CreatedAt),
            Utc(product.BumpedAt == default ? product.CreatedAt : product.BumpedAt),
            product.ModeratedAt is null ? null : Utc(product.ModeratedAt.Value),
            product.ModerationReason,
            product.OwnerAdminUserId,
            product.OwnerAdminUser?.Handle,
            product.OwnerAdminUser is null ? "Sin asignar" : SellerMappings.DisplayLabel(product.OwnerAdminUser),
            product.OwnerAdminUser?.Email,
            product.OwnerAdminUser?.Role,
            product.OwnerAdminUser?.WarningCount ?? 0,
            product.OwnerAdminUser?.IsActive ?? true,
            product.OwnerAdminUser?.SuspendedUntil is null
                ? null
                : Utc(product.OwnerAdminUser.SuspendedUntil.Value)))
            .ToArray();

        return new PagedResponse<ModerationProductItemResponse>(
            items,
            request.Page,
            request.PageSize,
            totalItems,
            (int)Math.Ceiling(totalItems / (double)request.PageSize));
    }

    public async Task HideProductAsync(
        string productId,
        HideProductModerationRequest request,
        Guid moderatorAdminUserId,
        CancellationToken cancellationToken)
    {
        var store = StoreKeys.Resolve(request.Store ?? StoreKeys.Deve);
        var reason = request.Reason.Trim();
        if (reason.Length < 3)
        {
            throw new ApiValidationException("Indica un motivo claro para retirar el anuncio.");
        }

        var product = await db.Products
            .Include(item => item.OwnerAdminUser)
            .FirstOrDefaultAsync(
                item => item.Id == productId && item.Store == store,
                cancellationToken)
            ?? throw new ApiNotFoundException("No se encontró el producto.");

        var now = DateTime.UtcNow;
        var prevActive = product.IsActive;
        product.IsActive = false;
        product.ModeratedAt = now;
        product.ModeratedByAdminUserId = moderatorAdminUserId;
        product.ModerationReason = reason;

        if (request.WarnSeller && product.OwnerAdminUser is not null)
        {
            product.OwnerAdminUser.WarningCount += 1;
        }

        await db.SaveChangesAsync(cancellationToken);

        await audit.RecordAsync(
            AuditEntityTypes.Product,
            product.Id,
            AuditActions.Moderate,
            new AuditChangeSet()
                .Add("isActive", prevActive, false)
                .Add("moderationReason", null, reason)
                .Add("warnSeller", false, request.WarnSeller)
                .Build(),
            cancellationToken);

        if (product.OwnerAdminUserId.HasValue)
        {
            var warningNote = request.WarnSeller
                ? " Se ha sumado una advertencia a tu cuenta."
                : string.Empty;
            await notifications.SendAsync(
                product.OwnerAdminUserId.Value,
                store,
                NotificationTypes.ProductModerated,
                $"Tu anuncio \"{product.Name}\" fue retirado",
                $"Un administrador ocultó tu publicación. Motivo: {reason}.{warningNote}",
                AuditEntityTypes.Product,
                product.Id,
                new { productId = product.Id, productName = product.Name, reason, warned = request.WarnSeller },
                cancellationToken);
        }
    }

    public async Task RestoreProductAsync(
        string productId,
        string? store,
        Guid moderatorAdminUserId,
        CancellationToken cancellationToken)
    {
        var resolvedStore = StoreKeys.Resolve(store ?? StoreKeys.Deve);
        var product = await db.Products
            .FirstOrDefaultAsync(
                item => item.Id == productId && item.Store == resolvedStore,
                cancellationToken)
            ?? throw new ApiNotFoundException("No se encontró el producto.");

        product.IsActive = true;
        product.ModeratedAt = null;
        product.ModeratedByAdminUserId = null;
        product.ModerationReason = null;

        await db.SaveChangesAsync(cancellationToken);

        await audit.RecordAsync(
            AuditEntityTypes.Product,
            product.Id,
            AuditActions.Moderate,
            new AuditChangeSet()
                .Add("isActive", false, true)
                .Add("restoredBy", null, moderatorAdminUserId)
                .Build(),
            cancellationToken);

        if (product.OwnerAdminUserId.HasValue)
        {
            await notifications.SendAsync(
                product.OwnerAdminUserId.Value,
                resolvedStore,
                NotificationTypes.ProductRestored,
                $"Tu anuncio \"{product.Name}\" fue restaurado",
                "Un administrador ha vuelto a activar tu publicación y ya es visible en la tienda.",
                AuditEntityTypes.Product,
                product.Id,
                new { productId = product.Id, productName = product.Name },
                cancellationToken);
        }
    }

    public async Task<PagedResponse<ModerationSellerItemResponse>> GetSellersAsync(
        ModerationSellersQueryRequest request,
        CancellationToken cancellationToken)
    {
        var store = StoreKeys.Resolve(request.Store ?? StoreKeys.Deve);
        var isMarketplace = StoreKeys.IsMarketplace(store);
        var now = DateTime.UtcNow;

        var query = db.AdminUsers
            .AsNoTracking()
            .Where(user => user.Role == UserRoles.Seller
                && (user.AllowedStore == store
                    || user.AllowedStore == null
                    || (isMarketplace
                        && (user.AllowedStore == StoreKeys.Deve
                            || user.AllowedStore == StoreKeys.NovaModa))));

        var status = request.Status?.Trim().ToLowerInvariant();
        query = status switch
        {
            "active" => query.Where(user =>
                user.IsActive && (user.SuspendedUntil == null || user.SuspendedUntil <= now)),
            "suspended" => query.Where(user =>
                user.IsActive && user.SuspendedUntil != null && user.SuspendedUntil > now),
            "banned" => query.Where(user => !user.IsActive),
            _ => query
        };

        var trimmedQ = request.Q?.Trim();
        if (!string.IsNullOrEmpty(trimmedQ))
        {
            var pattern = $"%{trimmedQ.Replace("\\", "\\\\").Replace("%", "\\%").Replace("_", "\\_")}%";
            query = query.Where(user =>
                (user.DisplayName != null && EF.Functions.ILike(user.DisplayName, pattern, "\\"))
                || (user.Email != null && EF.Functions.ILike(user.Email, pattern, "\\"))
                || (user.Handle != null && EF.Functions.ILike(user.Handle, pattern, "\\"))
                || (user.WhatsAppPhone != null && EF.Functions.ILike(user.WhatsAppPhone, pattern, "\\")));
        }

        var totalItems = await query.CountAsync(cancellationToken);
        var rows = await query
            .OrderByDescending(user => user.CreatedAt)
            .Skip((request.Page - 1) * request.PageSize)
            .Take(request.PageSize)
            .Select(user => new
            {
                User = user,
                ActiveProductCount = user.OwnedProducts.Count(product =>
                    product.Store == store && product.IsActive),
                HiddenProductCount = user.OwnedProducts.Count(product =>
                    product.Store == store && !product.IsActive)
            })
            .ToListAsync(cancellationToken);

        var items = rows
            .Select(row => ToSellerItem(row.User, row.ActiveProductCount, row.HiddenProductCount, now))
            .ToArray();

        return new PagedResponse<ModerationSellerItemResponse>(
            items,
            request.Page,
            request.PageSize,
            totalItems,
            (int)Math.Ceiling(totalItems / (double)request.PageSize));
    }

    public async Task<ModerationSellerItemResponse> ApplySellerActionAsync(
        Guid sellerId,
        SellerModerationActionRequest request,
        Guid moderatorAdminUserId,
        CancellationToken cancellationToken)
    {
        var action = request.Action.Trim().ToLowerInvariant();
        if (!SellerModerationActions.All.Contains(action))
        {
            throw new ApiValidationException("La acción de moderación no es válida.");
        }

        var seller = await db.AdminUsers
            .FirstOrDefaultAsync(user => user.Id == sellerId, cancellationToken)
            ?? throw new ApiNotFoundException("No se encontró el vendedor.");

        if (seller.Role == UserRoles.Admin)
        {
            throw new ApiForbiddenException("No se pueden aplicar sanciones sobre cuentas de superadministrador.");
        }

        var now = DateTime.UtcNow;
        var reason = request.Reason.Trim();
        var store = !string.IsNullOrWhiteSpace(request.Store)
            ? StoreKeys.Resolve(request.Store)
            : (seller.AllowedStore ?? StoreKeys.Deve);
        var hiddenCount = 0;

        string notifType;
        string notifTitle;
        string notifMessage;

        switch (action)
        {
            case SellerModerationActions.Notify:
                notifType = NotificationTypes.AdminNotice;
                notifTitle = string.IsNullOrWhiteSpace(request.Title)
                    ? "Mensaje del equipo de moderación"
                    : request.Title.Trim();
                notifMessage = reason;
                break;

            case SellerModerationActions.Warn:
                seller.WarningCount += 1;
                notifType = NotificationTypes.SellerWarning;
                notifTitle = string.IsNullOrWhiteSpace(request.Title)
                    ? $"Advertencia de moderación (#{seller.WarningCount})"
                    : request.Title.Trim();
                notifMessage = $"Has recibido una advertencia: {reason}. Acumular advertencias puede conllevar suspensión temporal o bloqueo.";
                break;

            case SellerModerationActions.Suspend:
                var hours = request.DurationHours ?? 72;
                seller.WarningCount += 1;
                seller.SuspendedUntil = now.AddHours(hours);
                seller.SuspensionReason = reason;
                seller.IsActive = true;
                if (request.HideActiveProducts)
                {
                    hiddenCount = await HideSellerProductsAsync(seller.Id, store, moderatorAdminUserId, reason, now, cancellationToken);
                }

                notifType = NotificationTypes.SellerSuspended;
                notifTitle = $"Cuenta suspendida temporalmente ({hours}h)";
                notifMessage = $"No podrás publicar, editar ni renovar anuncios hasta el {seller.SuspendedUntil.Value:dd/MM/yyyy HH:mm} UTC. Motivo: {reason}."
                    + (hiddenCount > 0 ? $" Se ocultaron {hiddenCount} anuncio(s) activos." : string.Empty);
                break;

            case SellerModerationActions.Ban:
                seller.IsActive = false;
                seller.SuspendedUntil = null;
                seller.SuspensionReason = reason;
                hiddenCount = await HideSellerProductsAsync(seller.Id, store, moderatorAdminUserId, reason, now, cancellationToken);

                notifType = NotificationTypes.SellerSuspended;
                notifTitle = "Cuenta bloqueada permanentemente";
                notifMessage = $"Tu cuenta de vendedor ha sido bloqueada. Motivo: {reason}.";
                break;

            case SellerModerationActions.Unsuspend:
                seller.IsActive = true;
                seller.SuspendedUntil = null;
                seller.SuspensionReason = null;

                notifType = NotificationTypes.SellerReinstated;
                notifTitle = "Suspensión levantada";
                notifMessage = $"Tu cuenta vuelve a estar habilitada para publicar y renovar anuncios. Nota: {reason}.";
                break;

            default:
                throw new ApiValidationException("Acción de moderación no reconocida.");
        }

        await db.SaveChangesAsync(cancellationToken);

        await audit.RecordAsync(
            AuditEntityTypes.Seller,
            seller.Id.ToString(),
            AuditActions.Moderate,
            new AuditChangeSet()
                .Add("action", null, action)
                .Add("reason", null, reason)
                .Add("warningCount", null, seller.WarningCount)
                .Add("isActive", null, seller.IsActive)
                .Add("suspendedUntil", null, seller.SuspendedUntil)
                .Add("hiddenProducts", 0, hiddenCount)
                .Build(),
            cancellationToken);

        await notifications.SendAsync(
            seller.Id,
            store,
            notifType,
            notifTitle,
            notifMessage,
            AuditEntityTypes.Seller,
            seller.Id.ToString(),
            new
            {
                action,
                reason,
                warningCount = seller.WarningCount,
                suspendedUntil = seller.SuspendedUntil,
                hiddenProducts = hiddenCount
            },
            cancellationToken);

        var activeProducts = await db.Products.AsNoTracking()
            .CountAsync(p => p.OwnerAdminUserId == seller.Id && p.Store == store && p.IsActive, cancellationToken);
        var hiddenProducts = await db.Products.AsNoTracking()
            .CountAsync(p => p.OwnerAdminUserId == seller.Id && p.Store == store && !p.IsActive, cancellationToken);

        return ToSellerItem(seller, activeProducts, hiddenProducts, now);
    }

    private async Task<int> HideSellerProductsAsync(
        Guid sellerId,
        string store,
        Guid moderatorAdminUserId,
        string reason,
        DateTime now,
        CancellationToken cancellationToken)
    {
        var activeProducts = await db.Products
            .Where(product => product.OwnerAdminUserId == sellerId
                && product.Store == store
                && product.IsActive)
            .ToListAsync(cancellationToken);

        foreach (var product in activeProducts)
        {
            product.IsActive = false;
            product.ModeratedAt = now;
            product.ModeratedByAdminUserId = moderatorAdminUserId;
            product.ModerationReason = reason;
        }

        return activeProducts.Count;
    }

    private static ModerationSellerItemResponse ToSellerItem(
        AdminUser user,
        int activeProducts,
        int hiddenProducts,
        DateTime now) => new(
            user.Id,
            user.Email,
            SellerMappings.DisplayLabel(user),
            user.Handle,
            user.AvatarUrl,
            user.WhatsAppPhone,
            user.Role,
            user.AllowedStore,
            user.IsActive,
            user.WarningCount,
            user.SuspendedUntil is null ? null : Utc(user.SuspendedUntil.Value),
            user.SuspensionReason,
            !user.IsActive || (user.SuspendedUntil.HasValue && user.SuspendedUntil.Value > now),
            activeProducts,
            hiddenProducts,
            Utc(user.CreatedAt));

    private static DateTimeOffset Utc(DateTime value) =>
        new(DateTime.SpecifyKind(value, DateTimeKind.Utc));
}
