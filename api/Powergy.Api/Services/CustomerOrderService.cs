using Microsoft.EntityFrameworkCore;
using Npgsql;
using Powergy.Api.Auth;
using Powergy.Api.Contracts;
using Powergy.Api.Data;
using Powergy.Api.Exceptions;
using Powergy.Api.Models;

namespace Powergy.Api.Services;

public sealed class CustomerOrderService(
    PowergyDbContext db,
    ICurrentAdminAccessor actors,
    IAuditLogService audit,
    INotificationService notifications,
    ILogger<CustomerOrderService> logger) : ICustomerOrderService
{
    private const int MaxDistinctItems = 20;
    private const int MaxQuantityPerProduct = 99;

    public async Task<CustomerOrderResponse> CreateAsync(
        CreateCustomerOrderRequest request,
        CancellationToken cancellationToken)
    {
        if (request.IdempotencyKey == Guid.Empty)
        {
            throw new ApiValidationException("La clave de solicitud no es válida.");
        }

        var store = StoreKeys.Resolve(request.Store);

        AuthenticatedActor? buyerActor = null;
        if (StoreKeys.IsMarketplace(store))
        {
            buyerActor = await actors.GetActorAsync(cancellationToken)
                ?? throw new ApiForbiddenException(
                    "Inicia sesión con tu cuenta de Google para confirmar tu compra en la tienda.");
            buyerActor.EnsureStoreAccess(store);
            buyerActor.EnsureNotSuspended();
            buyerActor.EnsureProfileComplete("realizar compras");
        }

        var existing = await FindByIdempotencyKey(request.IdempotencyKey, cancellationToken);
        if (existing is not null)
        {
            return CustomerOrderMappings.ToResponse(existing);
        }

        if (request.Items is null || request.Items.Count is 0 or > MaxDistinctItems)
        {
            throw new ApiValidationException(
                $"El pedido debe contener entre 1 y {MaxDistinctItems} productos.");
        }

        var items = request.Items
            .Where(item => !string.IsNullOrWhiteSpace(item.ProductId))
            .GroupBy(item => item.ProductId.Trim(), StringComparer.Ordinal)
            .Select(group => new
            {
                ProductId = group.Key,
                Quantity = group.Sum(item => item.Quantity)
            })
            .ToArray();

        if (items.Length is 0 or > MaxDistinctItems
            || items.Any(item => item.Quantity is < 1 or > MaxQuantityPerProduct))
        {
            throw new ApiValidationException("Las cantidades del pedido no son válidas.");
        }

        var productIds = items.Select(item => item.ProductId).ToArray();
        var products = await db.Products
            .AsNoTracking()
            .Include(product => product.Category)
            .Include(product => product.OwnerAdminUser)
            .Where(product => productIds.Contains(product.Id)
                && product.Store == store
                && product.IsActive
                && product.Category.IsActive
                && (product.OwnerAdminUserId == null || product.OwnerAdminUser!.IsActive))
            .ToDictionaryAsync(product => product.Id, cancellationToken);

        if (products.Count != items.Length)
        {
            throw new ApiValidationException(
                "Uno o más productos ya no están disponibles. Actualiza el catálogo e inténtalo de nuevo.");
        }

        // 1. Resolver afiliado por producto (?aff=handle)
        var cleanAffiliateHandle = SellerMappings.NormalizeHandleOrNull(request.AffiliateHandle);
        AdminUser? affiliateUser = null;
        HashSet<string> affiliatedProductIds = [];
        if (cleanAffiliateHandle is not null && SellerMappings.IsValidHandle(cleanAffiliateHandle))
        {
            affiliateUser = await db.AdminUsers
                .AsNoTracking()
                .FirstOrDefaultAsync(
                    user => user.IsActive && user.Handle == cleanAffiliateHandle,
                    cancellationToken);

            if (affiliateUser is not null)
            {
                var subscribedIds = await db.ProductAffiliations
                    .AsNoTracking()
                    .Where(aff => aff.Store == store
                        && aff.AffiliateUserId == affiliateUser.Id
                        && aff.Status == AffiliationStatuses.Active
                        && productIds.Contains(aff.ProductId))
                    .Select(aff => aff.ProductId)
                    .ToListAsync(cancellationToken);
                affiliatedProductIds = new HashSet<string>(subscribedIds, StringComparer.Ordinal);
            }
        }

        // 2. Resolver referido legacy (?v=code) para powergy / nova-moda o enlaces antiguos
        var normalizedReferral = SellerMappings.NormalizeCodeOrNull(request.ReferralCode);
        AdminUser? referredSeller = null;
        if (affiliateUser is null
            && normalizedReferral is not null
            && SellerMappings.IsValidCode(normalizedReferral))
        {
            referredSeller = await db.AdminUsers
                .AsNoTracking()
                .FirstOrDefaultAsync(
                    admin => admin.IsActive
                        && admin.Role == UserRoles.Admin
                        && admin.ReferralCode == normalizedReferral
                        && admin.WhatsAppPhone != null
                        && admin.WhatsAppPhone != "",
                    cancellationToken);
        }

        var now = DateTime.UtcNow;
        var builtLines = items.Select(item =>
        {
            var product = products[item.ProductId];
            var unitPrice = ProductPricing.GetEffectivePriceUsd(product);
            var qualifiesAffiliate = affiliateUser is not null
                && product.AllowAffiliates
                && product.OwnerAdminUserId != affiliateUser.Id
                && affiliatedProductIds.Contains(product.Id);

            var commissionType = qualifiesAffiliate ? product.AffiliateCommissionType : null;
            var commissionValue = qualifiesAffiliate ? product.AffiliateCommissionValue : null;
            var commissionUsd = qualifiesAffiliate
                ? CustomerOrderMappings.ComputeLineCommissionUsd(
                    commissionType,
                    commissionValue,
                    unitPrice,
                    item.Quantity)
                : null;

            return new CustomerOrderLine
            {
                Id = Guid.NewGuid(),
                ProductId = product.Id,
                ProductName = product.Name,
                ProductSlug = product.Slug,
                CategoryName = product.Category.Name,
                Quantity = item.Quantity,
                OriginalQuantity = item.Quantity,
                UnitPriceUsd = unitPrice,
                OwnerAdminUserId = product.OwnerAdminUserId,
                AffiliateUserId = qualifiesAffiliate ? affiliateUser!.Id : null,
                AffiliateCommissionType = commissionType,
                AffiliateCommissionValue = commissionValue,
                AffiliateCommissionUsd = commissionUsd
            };
        }).ToList();

        var distinctOwners = products.Values
            .Where(product => product.OwnerAdminUser is not null)
            .Select(product => product.OwnerAdminUser!)
            .GroupBy(owner => owner.Id)
            .Select(group => group.First())
            .ToArray();
        var singleOwner = distinctOwners.Length == 1 ? distinctOwners[0] : null;
        var hasAffiliateLines = builtLines.Any(line => line.AffiliateUserId.HasValue);

        string? whatsappRouting = null;
        string? whatsappRecipientPhone = null;
        string? whatsappRecipientName = null;

        if (hasAffiliateLines && affiliateUser is not null)
        {
            var ownerPrefersAffiliate = singleOwner is not null
                && AffiliateOrderRoutings.NormalizeOrDefault(singleOwner.AffiliateOrderRouting)
                    == AffiliateOrderRoutings.Affiliate;

            if (ownerPrefersAffiliate && !string.IsNullOrWhiteSpace(affiliateUser.WhatsAppPhone))
            {
                whatsappRouting = AffiliateOrderRoutings.Affiliate;
                whatsappRecipientPhone = affiliateUser.WhatsAppPhone;
                whatsappRecipientName = SellerMappings.DisplayLabel(affiliateUser);
            }
            else
            {
                whatsappRouting = AffiliateOrderRoutings.Owner;
                whatsappRecipientPhone = singleOwner?.WhatsAppPhone;
                whatsappRecipientName = singleOwner is null ? null : SellerMappings.DisplayLabel(singleOwner);
            }
        }
        else if (referredSeller is not null)
        {
            whatsappRouting = "legacy_referral";
            whatsappRecipientPhone = referredSeller.WhatsAppPhone;
            whatsappRecipientName = SellerMappings.DisplayLabel(referredSeller);
        }
        else if (singleOwner is not null)
        {
            whatsappRouting = AffiliateOrderRoutings.Owner;
            whatsappRecipientPhone = singleOwner.WhatsAppPhone;
            whatsappRecipientName = SellerMappings.DisplayLabel(singleOwner);
        }

        var order = new CustomerOrder
        {
            Id = Guid.NewGuid(),
            IdempotencyKey = request.IdempotencyKey,
            Store = store,
            Status = CustomerOrderStatuses.Requested,
            ReferralCode = referredSeller?.ReferralCode,
            ReferredByAdminUserId = hasAffiliateLines ? affiliateUser?.Id : referredSeller?.Id,
            OwnerAdminUserId = singleOwner?.Id,
            BuyerAdminUserId = buyerActor?.Id,
            BuyerDisplayName = buyerActor?.DisplayName?.Trim(),
            BuyerWhatsAppPhone = buyerActor?.WhatsAppPhone?.Trim(),
            AffiliateHandle = hasAffiliateLines ? affiliateUser?.Handle : null,
            WhatsAppRouting = whatsappRouting,
            WhatsAppRecipientPhone = whatsappRecipientPhone,
            WhatsAppRecipientName = whatsappRecipientName,
            TotalAffiliateCommissionUsd = hasAffiliateLines
                ? CustomerOrderMappings.ComputeOrderTotalCommissionUsd(builtLines)
                : null,
            CreatedAt = now,
            Lines = builtLines
        };

        order.EstimatedTotalUsd = TotalEstimado(order.Lines);
        order.OriginalEstimatedTotalUsd = order.EstimatedTotalUsd;
        order.StatusHistory.Add(new CustomerOrderStatusHistory
        {
            Id = Guid.NewGuid(),
            PreviousStatus = null,
            Status = CustomerOrderStatuses.Requested,
            ChangedAt = now
        });

        db.CustomerOrders.Add(order);
        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException exception)
            when (IsIdempotencyConflict(exception))
        {
            db.ChangeTracker.Clear();
            var duplicate = await FindByIdempotencyKey(
                request.IdempotencyKey,
                cancellationToken);
            if (duplicate is not null)
            {
                return CustomerOrderMappings.ToResponse(duplicate);
            }

            throw;
        }

        var reference = CustomerOrderMappings.Reference(order);
        logger.LogInformation(
            "Solicitud {Reference} de la tienda {Store} registrada con {ItemCount} producto(s) por {Total} (afiliado: {Affiliate}, routing: {Routing}).",
            reference,
            order.Store,
            order.Lines.Count,
            order.EstimatedTotalUsd,
            order.AffiliateHandle ?? order.ReferralCode ?? "-",
            order.WhatsAppRouting ?? "-");

        // Notificaciones automáticas (regla confirmada A2):
        // Si hubo afiliado atribuido, siempre notificamos al afiliado (especialmente cuando el WhatsApp fue al dueño).
        var buyerSummary = !string.IsNullOrWhiteSpace(order.BuyerDisplayName)
            ? $" Comprador: {order.BuyerDisplayName}" + (!string.IsNullOrWhiteSpace(order.BuyerWhatsAppPhone) ? $" ({order.BuyerWhatsAppPhone})." : ".")
            : string.Empty;

        if (hasAffiliateLines && affiliateUser is not null)
        {
            var totalQty = builtLines.Sum(line => line.Quantity);
            var commissionSummary = order.TotalAffiliateCommissionUsd.HasValue
                ? $"${order.TotalAffiliateCommissionUsd.Value:0.00} USD"
                : "a confirmar con el precio final";
            var ownerLabel = singleOwner is null ? "el vendedor" : SellerMappings.DisplayLabel(singleOwner);
            var routingDetail = order.WhatsAppRouting == AffiliateOrderRoutings.Affiliate
                ? "El cliente fue dirigido a tu WhatsApp para cerrar la venta."
                : $"El cliente fue dirigido al WhatsApp del dueño ({ownerLabel}) con tu atribución de afiliado.";

            await notifications.SendAsync(
                affiliateUser.Id,
                store,
                NotificationTypes.AffiliateOrderReceived,
                $"¡Nuevo pedido referido! ({reference})",
                $"Se registró un pedido de {totalQty} unidad(es) desde tu enlace de afiliado.{buyerSummary} {routingDetail} Comisión estimada: {commissionSummary}.",
                "order",
                order.Id.ToString(),
                new
                {
                    orderId = order.Id,
                    reference,
                    routing = order.WhatsAppRouting,
                    ownerName = ownerLabel,
                    buyerName = order.BuyerDisplayName,
                    buyerPhone = order.BuyerWhatsAppPhone,
                    estimatedTotalUsd = order.EstimatedTotalUsd,
                    commissionUsd = order.TotalAffiliateCommissionUsd
                },
                cancellationToken);
        }

        if (singleOwner is not null && singleOwner.Id != affiliateUser?.Id)
        {
            var totalQty = builtLines.Sum(line => line.Quantity);
            var affiliateDetail = hasAffiliateLines && affiliateUser is not null
                ? (order.WhatsAppRouting == AffiliateOrderRoutings.Affiliate
                    ? $" Referido por @{affiliateUser.Handle} (WhatsApp dirigido al afiliado)."
                    : $" Referido por @{affiliateUser.Handle} (WhatsApp dirigido a ti).")
                : string.Empty;

            await notifications.SendAsync(
                singleOwner.Id,
                store,
                NotificationTypes.SellerOrderReceived,
                $"Nueva solicitud de pedido ({reference})",
                $"Un cliente solicitó {totalQty} unidad(es) de tus productos.{buyerSummary}{affiliateDetail}",
                "order",
                order.Id.ToString(),
                new
                {
                    orderId = order.Id,
                    reference,
                    affiliateHandle = order.AffiliateHandle,
                    routing = order.WhatsAppRouting,
                    buyerName = order.BuyerDisplayName,
                    buyerPhone = order.BuyerWhatsAppPhone,
                    estimatedTotalUsd = order.EstimatedTotalUsd,
                    commissionUsd = order.TotalAffiliateCommissionUsd
                },
                cancellationToken);
        }

        // Hidratar referencias en memoria solo para la respuesta JSON (después de guardar).
        order.ReferredByAdminUser = hasAffiliateLines ? affiliateUser : referredSeller;
        order.OwnerAdminUser = singleOwner;
        foreach (var line in order.Lines)
        {
            if (products.TryGetValue(line.ProductId, out var product))
            {
                line.OwnerAdminUser = product.OwnerAdminUser;
            }

            if (line.AffiliateUserId == affiliateUser?.Id)
            {
                line.AffiliateUser = affiliateUser;
            }
        }

        return CustomerOrderMappings.ToResponse(order);
    }

    public async Task<PagedResponse<CustomerOrderListItemResponse>> GetPageAsync(
        CustomerOrderQueryRequest request,
        CancellationToken cancellationToken)
    {
        ValidateDateRange(request.From, request.To);
        var status = request.Status?.Trim().ToLowerInvariant();
        if (!string.IsNullOrEmpty(status) && !CustomerOrderStatuses.All.Contains(status))
        {
            throw new ApiValidationException("El estado del pedido no es válido.");
        }

        var store = StoreKeys.Resolve(request.Store);
        var actor = await actors.GetRequiredActorAsync(cancellationToken);
        actor.EnsureStoreAccess(store);

        var query = db.CustomerOrders
            .AsNoTracking()
            .Where(order => order.Store == store);

        query = ApplyActorScope(query, actor, request.Scope);

        if (!string.IsNullOrEmpty(status))
        {
            query = query.Where(order => order.Status == status);
        }

        var commissionStatus = AffiliateCommissionPayoutStatuses.Normalize(request.CommissionStatus);
        if (commissionStatus is not null)
        {
            if (!AffiliateCommissionPayoutStatuses.IsValid(commissionStatus))
            {
                throw new ApiValidationException("El filtro de estado de comisión no es válido.");
            }

            if (commissionStatus == AffiliateCommissionPayoutStatuses.Pending)
            {
                query = query.Where(order =>
                    order.Status == CustomerOrderStatuses.Closed
                    && (order.CommissionStatus == AffiliateCommissionPayoutStatuses.Pending
                        || (order.CommissionStatus == null
                            && order.TotalAffiliateCommissionUsd != null
                            && order.TotalAffiliateCommissionUsd > 0m)));
            }
            else
            {
                query = query.Where(order => order.CommissionStatus == commissionStatus);
            }
        }

        var referral = request.Referral?.Trim().ToLowerInvariant();
        if (!string.IsNullOrEmpty(referral))
        {
            if (referral == "any")
            {
                query = query.Where(order =>
                    (order.ReferralCode != null && order.ReferralCode != "")
                    || (order.AffiliateHandle != null && order.AffiliateHandle != ""));
            }
            else if (referral == "none")
            {
                query = query.Where(order =>
                    (order.ReferralCode == null || order.ReferralCode == "")
                    && (order.AffiliateHandle == null || order.AffiliateHandle == ""));
            }
            else
            {
                query = query.Where(order =>
                    order.ReferralCode == referral || order.AffiliateHandle == referral);
            }
        }

        if (request.HasUnpriced is { } hasUnpriced)
        {
            query = hasUnpriced
                ? query.Where(order => order.Lines.Any(line =>
                    line.RemovedAt == null && (line.UnitPriceUsd == null || line.UnitPriceUsd <= 0m)))
                : query.Where(order => !order.Lines.Any(line =>
                    line.RemovedAt == null && (line.UnitPriceUsd == null || line.UnitPriceUsd <= 0m)));
        }

        query = ApplyOrderSearchTerms(query, request.Q);

        if (request.From is { } from)
        {
            var fromUtc = from.UtcDateTime;
            query = query.Where(order => order.CreatedAt >= fromUtc);
        }

        if (request.To is { } to)
        {
            var toUtc = to.UtcDateTime;
            query = query.Where(order => order.CreatedAt < toUtc);
        }

        var totalItems = await query.CountAsync(cancellationToken);
        var page = await query
            .Include(order => order.Lines)
                .ThenInclude(line => line.OwnerAdminUser)
            .Include(order => order.Lines)
                .ThenInclude(line => line.AffiliateUser)
            .Include(order => order.ReferredByAdminUser)
            .Include(order => order.OwnerAdminUser)
            .Include(order => order.BuyerAdminUser)
            .OrderByDescending(order => order.CreatedAt)
            .ThenByDescending(order => order.Id)
            .Skip((request.Page - 1) * request.PageSize)
            .Take(request.PageSize)
            .ToListAsync(cancellationToken);

        return new PagedResponse<CustomerOrderListItemResponse>(
            page.Select(CustomerOrderMappings.ToListItem).ToArray(),
            request.Page,
            request.PageSize,
            totalItems,
            (int)Math.Ceiling(totalItems / (double)request.PageSize));
    }

    public async Task<CustomerOrderResponse?> GetByIdAsync(
        Guid id,
        string? store,
        CancellationToken cancellationToken)
    {
        var tienda = StoreKeys.Resolve(store);
        var actor = await actors.GetRequiredActorAsync(cancellationToken);
        actor.EnsureStoreAccess(tienda);

        var query = db.CustomerOrders
            .AsNoTracking()
            .Where(item => item.Id == id && item.Store == tienda);

        query = ApplyActorScope(query, actor, scope: "all");

        var order = await query
            .Include(item => item.Lines)
                .ThenInclude(line => line.OwnerAdminUser)
            .Include(item => item.Lines)
                .ThenInclude(line => line.AffiliateUser)
            .Include(item => item.StatusHistory)
            .Include(item => item.ReferredByAdminUser)
            .Include(item => item.OwnerAdminUser)
            .Include(item => item.BuyerAdminUser)
            .FirstOrDefaultAsync(cancellationToken);

        return order is null ? null : CustomerOrderMappings.ToResponse(order);
    }

    public async Task<CustomerOrderResponse> CloseAsync(
        Guid id,
        string? store,
        Guid adminUserId,
        CloseCustomerOrderRequest request,
        CancellationToken cancellationToken)
    {
        var tienda = StoreKeys.Resolve(store);
        var actor = await actors.GetRequiredActorAsync(cancellationToken);
        actor.EnsureStoreAccess(tienda);

        var outcome = request.Outcome?.Trim().ToLowerInvariant();
        if (outcome is not CustomerOrderStatuses.Closed and not CustomerOrderStatuses.Cancelled)
        {
            throw new ApiValidationException("El resultado de la solicitud no es válido.");
        }

        var cancellationReason = CustomerOrderCancellationReasons.Normalize(
            request.CancellationReason);
        if (outcome == CustomerOrderStatuses.Cancelled
            && !CustomerOrderCancellationReasons.IsValid(cancellationReason))
        {
            throw new ApiValidationException("Indica un motivo de cancelación válido.");
        }

        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);

        await db.Database.ExecuteSqlRawAsync(
            "SELECT 1 FROM customer_orders WHERE id = {0} FOR UPDATE",
            [id],
            cancellationToken);

        var order = await db.CustomerOrders
            .Include(item => item.Lines)
                .ThenInclude(line => line.OwnerAdminUser)
            .Include(item => item.Lines)
                .ThenInclude(line => line.AffiliateUser)
            .Include(item => item.StatusHistory)
            .Include(item => item.ReferredByAdminUser)
            .Include(item => item.OwnerAdminUser)
            .Include(item => item.BuyerAdminUser)
            .FirstOrDefaultAsync(
                item => item.Id == id && item.Store == tienda,
                cancellationToken)
            ?? throw new ApiNotFoundException("No se encontró la solicitud.");

        if (!actor.IsSuperAdmin)
        {
            var isOwner = order.OwnerAdminUserId == actor.Id
                || order.Lines.Any(line => line.OwnerAdminUserId == actor.Id);
            if (!isOwner)
            {
                throw new ApiForbiddenException(
                    "Solo el dueño del producto o un administrador puede cerrar o cancelar esta solicitud.");
            }
        }

        if (CustomerOrderStatuses.IsFinal(order.Status))
        {
            await transaction.RollbackAsync(cancellationToken);
            return CustomerOrderMappings.ToResponse(order);
        }

        if (order.Status != CustomerOrderStatuses.Requested)
        {
            throw new ApiConflictException("La solicitud no se puede finalizar desde su estado actual.");
        }

        var now = DateTime.UtcNow;
        if (request.Items is not null)
        {
            ApplyFinalLines(order, request.Items, adminUserId, now);
        }

        order.Status = outcome;
        order.ClosedAt = now;
        order.ClosedByAdminUserId = adminUserId;
        order.CancellationReason = outcome == CustomerOrderStatuses.Cancelled
            ? cancellationReason
            : null;
        order.CancellationNote = outcome == CustomerOrderStatuses.Cancelled
            ? NormalizeNote(request.CancellationNote)
            : null;
        var hasAffiliateCommission = outcome == CustomerOrderStatuses.Closed
            && order.ReferredByAdminUserId.HasValue
            && !string.IsNullOrWhiteSpace(order.AffiliateHandle)
            && (order.TotalAffiliateCommissionUsd ?? 0m) > 0m;
        order.CommissionStatus = hasAffiliateCommission
            ? AffiliateCommissionPayoutStatuses.Pending
            : null;

        db.CustomerOrderStatusHistory.Add(new CustomerOrderStatusHistory
        {
            Id = Guid.NewGuid(),
            OrderId = order.Id,
            PreviousStatus = CustomerOrderStatuses.Requested,
            Status = outcome,
            ChangedByAdminUserId = adminUserId,
            ChangedAt = now
        });

        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        var reference = CustomerOrderMappings.Reference(order);
        logger.LogInformation(
            "Solicitud {Reference} de la tienda {Store} finalizada como {Outcome} por {AdminUserId}; motivo {Reason}; total {Total}.",
            reference,
            order.Store,
            outcome,
            adminUserId,
            cancellationReason ?? "-",
            order.EstimatedTotalUsd);

        if (order.ReferredByAdminUserId.HasValue
            && order.ReferredByAdminUserId.Value != actor.Id
            && !string.IsNullOrWhiteSpace(order.AffiliateHandle))
        {
            var statusLabel = outcome == CustomerOrderStatuses.Closed
                ? "vendida y cerrada"
                : "cancelada";
            var commissionInfo = outcome == CustomerOrderStatuses.Closed && order.TotalAffiliateCommissionUsd.HasValue
                ? $" Comisión final registrada: ${order.TotalAffiliateCommissionUsd.Value:0.00} USD."
                : string.Empty;

            await notifications.SendAsync(
                order.ReferredByAdminUserId.Value,
                order.Store,
                NotificationTypes.AffiliateOrderClosed,
                $"Actualización de tu referido ({reference})",
                $"La solicitud {reference} fue marcada como {statusLabel}.{commissionInfo}",
                "order",
                order.Id.ToString(),
                new
                {
                    orderId = order.Id,
                    reference,
                    outcome,
                    commissionUsd = order.TotalAffiliateCommissionUsd
                },
                cancellationToken);
        }

        return CustomerOrderMappings.ToResponse(order);
    }

    public async Task<CustomerOrderResponse> MarkCommissionPaidAsync(
        Guid id,
        string? store,
        MarkCommissionPaidRequest request,
        CancellationToken cancellationToken)
    {
        var tienda = StoreKeys.Resolve(store);
        var actor = await actors.GetRequiredActorAsync(cancellationToken);
        actor.EnsureStoreAccess(tienda);

        var order = await LoadOrderForUpdateAsync(id, tienda, cancellationToken)
            ?? throw new ApiNotFoundException("No se encontró la solicitud.");

        if (!actor.IsSuperAdmin && !IsOrderOwner(order, actor.Id))
        {
            throw new ApiForbiddenException(
                "Solo el dueño del producto o un administrador puede marcar la comisión como pagada.");
        }

        if (order.Status != CustomerOrderStatuses.Closed)
        {
            throw new ApiValidationException(
                "Solo puedes marcar como pagada la comisión de una venta ya cerrada.");
        }

        if (!order.ReferredByAdminUserId.HasValue || string.IsNullOrWhiteSpace(order.AffiliateHandle))
        {
            throw new ApiValidationException("Esta solicitud no tiene un afiliado acreditado.");
        }

        if (order.CommissionStatus == AffiliateCommissionPayoutStatuses.Confirmed)
        {
            throw new ApiConflictException("Esta comisión ya fue confirmada como recibida por el afiliado.");
        }

        var previous = order.CommissionStatus;
        var now = DateTime.UtcNow;
        order.CommissionStatus = AffiliateCommissionPayoutStatuses.Paid;
        order.CommissionPaidAt = now;
        order.CommissionPaidByAdminUserId = actor.Id;
        order.CommissionPaymentNote = NormalizeNote(request.Note);
        order.CommissionDisputeNote = null;

        await db.SaveChangesAsync(cancellationToken);

        await audit.RecordAsync(
            AuditEntityTypes.Order,
            order.Id.ToString(),
            AuditActions.Update,
            new AuditChangeSet()
                .Add("commissionStatus", previous, order.CommissionStatus)
                .Add("commissionPaymentNote", null, order.CommissionPaymentNote)
                .Build(),
            cancellationToken);

        var reference = CustomerOrderMappings.Reference(order);
        var amountText = order.TotalAffiliateCommissionUsd.HasValue
            ? $"${order.TotalAffiliateCommissionUsd.Value:0.00} USD"
            : "la comisión acordada";
        var noteText = !string.IsNullOrWhiteSpace(order.CommissionPaymentNote)
            ? $" Nota del vendedor: {order.CommissionPaymentNote}."
            : string.Empty;

        if (order.ReferredByAdminUserId.Value != actor.Id)
        {
            await notifications.SendAsync(
                order.ReferredByAdminUserId.Value,
                order.Store,
                NotificationTypes.AffiliateCommissionPaid,
                $"Comisión marcada como pagada ({reference})",
                $"El vendedor registró el pago de {amountText} por tu referido {reference}.{noteText} Entra a Solicitudes para confirmar que ya lo recibiste.",
                "order",
                order.Id.ToString(),
                new
                {
                    orderId = order.Id,
                    reference,
                    commissionUsd = order.TotalAffiliateCommissionUsd,
                    note = order.CommissionPaymentNote
                },
                cancellationToken);
        }

        return CustomerOrderMappings.ToResponse(order);
    }

    public async Task<CustomerOrderResponse> ConfirmCommissionPaidAsync(
        Guid id,
        string? store,
        CancellationToken cancellationToken)
    {
        var tienda = StoreKeys.Resolve(store);
        var actor = await actors.GetRequiredActorAsync(cancellationToken);
        actor.EnsureStoreAccess(tienda);

        var order = await LoadOrderForUpdateAsync(id, tienda, cancellationToken)
            ?? throw new ApiNotFoundException("No se encontró la solicitud.");

        var isAffiliate = order.ReferredByAdminUserId == actor.Id
            || order.Lines.Any(line => line.AffiliateUserId == actor.Id);
        if (!actor.IsSuperAdmin && !isAffiliate)
        {
            throw new ApiForbiddenException(
                "Solo el afiliado acreditado o un administrador puede confirmar la recepción de esta comisión.");
        }

        if (order.Status != CustomerOrderStatuses.Closed)
        {
            throw new ApiValidationException("La solicitud debe estar cerrada para confirmar la comisión.");
        }

        if (order.CommissionStatus == AffiliateCommissionPayoutStatuses.Confirmed)
        {
            return CustomerOrderMappings.ToResponse(order);
        }

        if (order.CommissionStatus is not (AffiliateCommissionPayoutStatuses.Paid
            or AffiliateCommissionPayoutStatuses.Disputed))
        {
            throw new ApiValidationException(
                "Primero el vendedor debe marcar la comisión como pagada antes de poder confirmarla.");
        }

        var previous = order.CommissionStatus;
        order.CommissionStatus = AffiliateCommissionPayoutStatuses.Confirmed;
        order.CommissionConfirmedAt = DateTime.UtcNow;
        order.CommissionDisputeNote = null;

        await db.SaveChangesAsync(cancellationToken);

        await audit.RecordAsync(
            AuditEntityTypes.Order,
            order.Id.ToString(),
            AuditActions.Update,
            new AuditChangeSet()
                .Add("commissionStatus", previous, order.CommissionStatus)
                .Build(),
            cancellationToken);

        var reference = CustomerOrderMappings.Reference(order);
        var affiliateLabel = !string.IsNullOrWhiteSpace(order.AffiliateHandle)
            ? $"@{order.AffiliateHandle}"
            : "El afiliado";

        if (order.OwnerAdminUserId.HasValue && order.OwnerAdminUserId.Value != actor.Id)
        {
            await notifications.SendAsync(
                order.OwnerAdminUserId.Value,
                order.Store,
                NotificationTypes.AffiliateCommissionConfirmed,
                $"Comisión confirmada por {affiliateLabel} ({reference})",
                $"{affiliateLabel} confirmó haber recibido el pago de la comisión correspondiente al pedido {reference}.",
                "order",
                order.Id.ToString(),
                new
                {
                    orderId = order.Id,
                    reference,
                    affiliateHandle = order.AffiliateHandle,
                    commissionUsd = order.TotalAffiliateCommissionUsd
                },
                cancellationToken);
        }

        return CustomerOrderMappings.ToResponse(order);
    }

    public async Task<CustomerOrderResponse> DisputeCommissionAsync(
        Guid id,
        string? store,
        DisputeCommissionRequest request,
        CancellationToken cancellationToken)
    {
        var tienda = StoreKeys.Resolve(store);
        var actor = await actors.GetRequiredActorAsync(cancellationToken);
        actor.EnsureStoreAccess(tienda);

        var reason = NormalizeNote(request.Reason);
        if (string.IsNullOrWhiteSpace(reason) || reason.Length < 3)
        {
            throw new ApiValidationException("Explica brevemente el motivo del reporte (mínimo 3 caracteres).");
        }

        var order = await LoadOrderForUpdateAsync(id, tienda, cancellationToken)
            ?? throw new ApiNotFoundException("No se encontró la solicitud.");

        var isAffiliate = order.ReferredByAdminUserId == actor.Id
            || order.Lines.Any(line => line.AffiliateUserId == actor.Id);
        if (!isAffiliate)
        {
            throw new ApiForbiddenException(
                "Solo el afiliado acreditado en esta solicitud puede reportar un problema con la comisión.");
        }

        if (order.Status != CustomerOrderStatuses.Closed)
        {
            throw new ApiValidationException("Solo se puede reportar la comisión de un pedido cerrado.");
        }

        if (order.CommissionStatus == AffiliateCommissionPayoutStatuses.Confirmed)
        {
            throw new ApiConflictException("Esta comisión ya fue confirmada como recibida.");
        }

        var previous = order.CommissionStatus;
        order.CommissionStatus = AffiliateCommissionPayoutStatuses.Disputed;
        order.CommissionDisputeNote = reason;

        await db.SaveChangesAsync(cancellationToken);

        await audit.RecordAsync(
            AuditEntityTypes.Order,
            order.Id.ToString(),
            AuditActions.Update,
            new AuditChangeSet()
                .Add("commissionStatus", previous, order.CommissionStatus)
                .Add("commissionDisputeNote", null, reason)
                .Build(),
            cancellationToken);

        var reference = CustomerOrderMappings.Reference(order);
        var affiliateLabel = !string.IsNullOrWhiteSpace(order.AffiliateHandle)
            ? $"@{order.AffiliateHandle}"
            : "Un afiliado";

        if (order.OwnerAdminUserId.HasValue && order.OwnerAdminUserId.Value != actor.Id)
        {
            await notifications.SendAsync(
                order.OwnerAdminUserId.Value,
                order.Store,
                NotificationTypes.AffiliateCommissionDisputed,
                $"Reporte de comisión en {reference}",
                $"{affiliateLabel} reportó un problema con el pago de su comisión en {reference}: \"{reason}\".",
                "order",
                order.Id.ToString(),
                new { orderId = order.Id, reference, reason },
                cancellationToken);
        }

        await notifications.NotifySuperAdminsAsync(
            order.Store,
            NotificationTypes.AffiliateCommissionDisputed,
            $"Disputa de comisión ({reference})",
            $"{affiliateLabel} reportó un problema de pago en la solicitud {reference}: \"{reason}\".",
            "order",
            order.Id.ToString(),
            new { orderId = order.Id, reference, affiliateHandle = order.AffiliateHandle, reason },
            cancellationToken);

        return CustomerOrderMappings.ToResponse(order);
    }

    private Task<CustomerOrder?> LoadOrderForUpdateAsync(
        Guid id,
        string store,
        CancellationToken cancellationToken) =>
        db.CustomerOrders
            .Include(item => item.Lines)
                .ThenInclude(line => line.OwnerAdminUser)
            .Include(item => item.Lines)
                .ThenInclude(line => line.AffiliateUser)
            .Include(item => item.StatusHistory)
            .Include(item => item.ReferredByAdminUser)
            .Include(item => item.OwnerAdminUser)
            .Include(item => item.BuyerAdminUser)
            .FirstOrDefaultAsync(
                item => item.Id == id && item.Store == store,
                cancellationToken);

    private static bool IsOrderOwner(CustomerOrder order, Guid actorId) =>
        order.OwnerAdminUserId == actorId
        || order.Lines.Any(line => line.OwnerAdminUserId == actorId);

    private static void ApplyFinalLines(
        CustomerOrder order,
        IReadOnlyList<CloseCustomerOrderLineRequest> items,
        Guid adminUserId,
        DateTime now)
    {
        var finales = items
            .Where(item => !string.IsNullOrWhiteSpace(item.ProductId))
            .GroupBy(item => item.ProductId.Trim(), StringComparer.Ordinal)
            .Select(group => new
            {
                ProductId = group.Key,
                Quantity = group.Sum(item => item.Quantity),
                UnitPriceUsd = group
                    .Select(item => item.UnitPriceUsd)
                    .FirstOrDefault(price => price.HasValue)
            })
            .ToArray();

        if (finales.Length is 0 or > MaxDistinctItems
            || finales.Any(item => item.Quantity is < 1 or > MaxQuantityPerProduct))
        {
            throw new ApiValidationException("Las cantidades de la solicitud no son válidas.");
        }

        var activas = order.Lines
            .Where(line => line.RemovedAt is null)
            .ToDictionary(line => line.ProductId, StringComparer.Ordinal);
        if (finales.Any(item => !activas.ContainsKey(item.ProductId)))
        {
            throw new ApiValidationException(
                "Solo se pueden quitar o ajustar productos ya presentes en la solicitud.");
        }

        var cantidades = finales.ToDictionary(
            item => item.ProductId,
            item => item,
            StringComparer.Ordinal);

        foreach (var line in activas.Values)
        {
            if (cantidades.TryGetValue(line.ProductId, out var final))
            {
                line.Quantity = final.Quantity;
                if (final.UnitPriceUsd is { } price)
                {
                    line.UnitPriceUsd = price;
                }

                if (line.AffiliateUserId.HasValue)
                {
                    line.AffiliateCommissionUsd = CustomerOrderMappings.ComputeLineCommissionUsd(
                        line.AffiliateCommissionType,
                        line.AffiliateCommissionValue,
                        line.UnitPriceUsd,
                        line.Quantity);
                }
            }
            else
            {
                line.RemovedAt = now;
                line.RemovedByAdminUserId = adminUserId;
                line.AffiliateCommissionUsd = null;
            }
        }

        var remaining = order.Lines.Where(line => line.RemovedAt is null).ToArray();
        order.EstimatedTotalUsd = TotalEstimado(remaining);
        order.TotalAffiliateCommissionUsd = CustomerOrderMappings.ComputeOrderTotalCommissionUsd(remaining);
    }

    private static decimal? TotalEstimado(IEnumerable<CustomerOrderLine> lines)
    {
        var lista = lines.ToArray();
        if (lista.Length == 0 || lista.Any(line => line.UnitPriceUsd is null))
        {
            return null;
        }

        return lista.Sum(line => line.UnitPriceUsd!.Value * line.Quantity);
    }

    private static string? NormalizeNote(string? note)
    {
        var value = note?.Trim();
        return string.IsNullOrEmpty(value) ? null : value;
    }

    public async Task<CustomerOrderMetricsResponse> GetMetricsAsync(
        CustomerOrderMetricsRequest request,
        CancellationToken cancellationToken)
    {
        var now = DateTimeOffset.UtcNow;
        var from = request.From?.ToUniversalTime() ?? now.AddDays(-30);
        var to = request.To?.ToUniversalTime() ?? now;
        ValidateDateRange(from, to);
        if (to - from > TimeSpan.FromDays(3660))
        {
            throw new ApiValidationException("El período máximo para estadísticas es de 10 años.");
        }

        var fromUtc = from.UtcDateTime;
        var toUtc = to.UtcDateTime;
        var store = StoreKeys.Resolve(request.Store);
        var actor = await actors.GetRequiredActorAsync(cancellationToken);
        actor.EnsureStoreAccess(store);

        var scoped = ApplyActorScope(
            db.CustomerOrders.AsNoTracking().Where(order => order.Store == store),
            actor,
            request.Scope);

        var inPeriod = scoped.Where(order => order.CreatedAt >= fromUtc && order.CreatedAt < toUtc);

        var totals = await inPeriod
            .GroupBy(_ => 1)
            .Select(group => new
            {
                Requests = group.Count(),
                ClosedRequests = group.Sum(order =>
                    order.Status == CustomerOrderStatuses.Closed ? 1 : 0),
                CancelledRequests = group.Sum(order =>
                    order.Status == CustomerOrderStatuses.Cancelled ? 1 : 0),
                EstimatedValueUsd = group.Sum(order => order.EstimatedTotalUsd),
                OriginalEstimatedValueUsd = group.Sum(order => order.OriginalEstimatedTotalUsd),
                ClosedEstimatedValueUsd = group
                    .Where(order => order.Status == CustomerOrderStatuses.Closed)
                    .Sum(order => order.EstimatedTotalUsd),
                CancelledEstimatedValueUsd = group
                    .Where(order => order.Status == CustomerOrderStatuses.Cancelled)
                    .Sum(order => order.EstimatedTotalUsd),
                ClosedWithoutPriceRequests = group.Sum(order =>
                    order.Status == CustomerOrderStatuses.Closed
                        && order.EstimatedTotalUsd == null ? 1 : 0),
                TotalAffiliateCommissionUsd = group.Sum(order => order.TotalAffiliateCommissionUsd),
                ClosedAffiliateCommissionUsd = group
                    .Where(order => order.Status == CustomerOrderStatuses.Closed)
                    .Sum(order => order.TotalAffiliateCommissionUsd),
                PendingAffiliateCommissionUsd = group
                    .Where(order => order.Status == CustomerOrderStatuses.Closed
                        && order.TotalAffiliateCommissionUsd != null
                        && order.TotalAffiliateCommissionUsd > 0m
                        && (order.CommissionStatus == null
                            || order.CommissionStatus == AffiliateCommissionPayoutStatuses.Pending
                            || order.CommissionStatus == AffiliateCommissionPayoutStatuses.Disputed))
                    .Sum(order => order.TotalAffiliateCommissionUsd),
                PaidAffiliateCommissionUsd = group
                    .Where(order => order.Status == CustomerOrderStatuses.Closed
                        && order.TotalAffiliateCommissionUsd != null
                        && order.TotalAffiliateCommissionUsd > 0m
                        && (order.CommissionStatus == AffiliateCommissionPayoutStatuses.Paid
                            || order.CommissionStatus == AffiliateCommissionPayoutStatuses.Confirmed))
                    .Sum(order => order.TotalAffiliateCommissionUsd),
                PendingCommissionOrders = group.Sum(order =>
                    order.Status == CustomerOrderStatuses.Closed
                        && order.TotalAffiliateCommissionUsd != null
                        && order.TotalAffiliateCommissionUsd > 0m
                        && (order.CommissionStatus == null
                            || order.CommissionStatus == AffiliateCommissionPayoutStatuses.Pending
                            || order.CommissionStatus == AffiliateCommissionPayoutStatuses.Disputed)
                        ? 1
                        : 0)
            })
            .FirstOrDefaultAsync(cancellationToken);

        var closedDuringPeriod = await scoped
            .CountAsync(order => order.Status == CustomerOrderStatuses.Closed
                && order.ClosedAt >= fromUtc
                && order.ClosedAt < toUtc,
                cancellationToken);
        var requests = totals?.Requests ?? 0;
        var closedRequests = totals?.ClosedRequests ?? 0;
        var cancelledRequests = totals?.CancelledRequests ?? 0;

        return new CustomerOrderMetricsResponse(
            from,
            to,
            requests,
            closedRequests,
            cancelledRequests,
            requests - closedRequests - cancelledRequests,
            totals?.EstimatedValueUsd,
            totals?.OriginalEstimatedValueUsd,
            totals?.ClosedEstimatedValueUsd,
            totals?.CancelledEstimatedValueUsd,
            totals?.ClosedWithoutPriceRequests ?? 0,
            requests == 0 ? null : (decimal)closedRequests / requests,
            closedDuringPeriod,
            totals?.TotalAffiliateCommissionUsd,
            totals?.ClosedAffiliateCommissionUsd,
            totals?.PendingAffiliateCommissionUsd,
            totals?.PaidAffiliateCommissionUsd,
            totals?.PendingCommissionOrders ?? 0);
    }

    private static IQueryable<CustomerOrder> ApplyActorScope(
        IQueryable<CustomerOrder> query,
        AuthenticatedActor actor,
        string? scope)
    {
        var cleanScope = scope?.Trim().ToLowerInvariant();
        if (cleanScope == "owner")
        {
            return query.Where(order =>
                order.OwnerAdminUserId == actor.Id
                || order.Lines.Any(line => line.OwnerAdminUserId == actor.Id));
        }

        if (cleanScope == "affiliate")
        {
            return query.Where(order =>
                order.ReferredByAdminUserId == actor.Id
                || order.Lines.Any(line => line.AffiliateUserId == actor.Id));
        }

        if (cleanScope == "buyer")
        {
            return query.Where(order => order.BuyerAdminUserId == actor.Id);
        }

        if (actor.IsSuperAdmin)
        {
            return query;
        }

        return query.Where(order =>
            order.OwnerAdminUserId == actor.Id
            || order.ReferredByAdminUserId == actor.Id
            || order.BuyerAdminUserId == actor.Id
            || order.Lines.Any(line =>
                line.OwnerAdminUserId == actor.Id || line.AffiliateUserId == actor.Id));
    }

    private Task<CustomerOrder?> FindByIdempotencyKey(
        Guid idempotencyKey,
        CancellationToken cancellationToken) =>
        db.CustomerOrders
            .AsNoTracking()
            .Include(order => order.Lines)
                .ThenInclude(line => line.OwnerAdminUser)
            .Include(order => order.Lines)
                .ThenInclude(line => line.AffiliateUser)
            .Include(order => order.StatusHistory)
            .Include(order => order.ReferredByAdminUser)
            .Include(order => order.OwnerAdminUser)
            .Include(order => order.BuyerAdminUser)
            .FirstOrDefaultAsync(
                order => order.IdempotencyKey == idempotencyKey,
                cancellationToken);

    private static bool IsIdempotencyConflict(DbUpdateException exception) =>
        exception.InnerException is PostgresException
        {
            SqlState: PostgresErrorCodes.UniqueViolation,
            ConstraintName: "IX_customer_orders_idempotency_key"
        };

    private static IQueryable<CustomerOrder> ApplyOrderSearchTerms(
        IQueryable<CustomerOrder> query,
        string? rawQuery)
    {
        var trimmed = rawQuery?.Trim();
        if (string.IsNullOrEmpty(trimmed))
        {
            return query;
        }

        var tokens = trimmed
            .Split(' ', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Take(6);

        foreach (var token in tokens)
        {
            var cleanToken = token.TrimStart('#');
            if (cleanToken.Length == 0)
            {
                continue;
            }

            var pattern = $"%{EscapeLike(cleanToken)}%";
            var uuidCandidate = ExtractOrderIdPrefix(cleanToken);
            if (uuidCandidate is not null)
            {
                var uuidPattern = $"{EscapeLike(uuidCandidate)}%";
                query = query.Where(order =>
                    EF.Functions.ILike(order.Id.ToString(), uuidPattern, "\\")
                    || (order.ReferralCode != null
                        && EF.Functions.ILike(order.ReferralCode, pattern, "\\"))
                    || (order.AffiliateHandle != null
                        && EF.Functions.ILike(order.AffiliateHandle, pattern, "\\"))
                    || (order.ReferredByAdminUser != null
                        && order.ReferredByAdminUser.DisplayName != null
                        && EF.Functions.ILike(order.ReferredByAdminUser.DisplayName, pattern, "\\"))
                    || (order.OwnerAdminUser != null
                        && order.OwnerAdminUser.DisplayName != null
                        && EF.Functions.ILike(order.OwnerAdminUser.DisplayName, pattern, "\\"))
                    || (order.BuyerDisplayName != null
                        && EF.Functions.ILike(order.BuyerDisplayName, pattern, "\\"))
                    || (order.BuyerWhatsAppPhone != null
                        && EF.Functions.ILike(order.BuyerWhatsAppPhone, pattern, "\\"))
                    || order.Lines.Any(line =>
                        line.RemovedAt == null
                        && (EF.Functions.ILike(line.ProductName, pattern, "\\")
                            || EF.Functions.ILike(line.ProductSlug, pattern, "\\")
                            || EF.Functions.ILike(line.CategoryName, pattern, "\\")
                            || EF.Functions.ILike(line.ProductId, pattern, "\\"))));
            }
            else
            {
                query = query.Where(order =>
                    (order.ReferralCode != null
                        && EF.Functions.ILike(order.ReferralCode, pattern, "\\"))
                    || (order.AffiliateHandle != null
                        && EF.Functions.ILike(order.AffiliateHandle, pattern, "\\"))
                    || (order.ReferredByAdminUser != null
                        && order.ReferredByAdminUser.DisplayName != null
                        && EF.Functions.ILike(order.ReferredByAdminUser.DisplayName, pattern, "\\"))
                    || (order.OwnerAdminUser != null
                        && order.OwnerAdminUser.DisplayName != null
                        && EF.Functions.ILike(order.OwnerAdminUser.DisplayName, pattern, "\\"))
                    || (order.BuyerDisplayName != null
                        && EF.Functions.ILike(order.BuyerDisplayName, pattern, "\\"))
                    || (order.BuyerWhatsAppPhone != null
                        && EF.Functions.ILike(order.BuyerWhatsAppPhone, pattern, "\\"))
                    || order.Lines.Any(line =>
                        line.RemovedAt == null
                        && (EF.Functions.ILike(line.ProductName, pattern, "\\")
                            || EF.Functions.ILike(line.ProductSlug, pattern, "\\")
                            || EF.Functions.ILike(line.CategoryName, pattern, "\\")
                            || EF.Functions.ILike(line.ProductId, pattern, "\\"))));
            }
        }

        return query;
    }

    private static string? ExtractOrderIdPrefix(string token)
    {
        var dashIdx = token.IndexOf('-');
        var candidate = token;
        if (dashIdx is >= 2 and <= 4 && dashIdx < token.Length - 1)
        {
            var prefix = token[..dashIdx];
            if (prefix.All(char.IsAsciiLetterOrDigit))
            {
                candidate = token[(dashIdx + 1)..];
            }
        }

        if (candidate.Length is < 2 or > 36)
        {
            return null;
        }

        if (!candidate.Contains('-'))
        {
            return candidate.Length <= 8 && candidate.All(char.IsAsciiHexDigit)
                ? candidate
                : null;
        }

        return candidate.All(ch => ch == '-' || char.IsAsciiHexDigit(ch))
            ? candidate
            : null;
    }

    private static string EscapeLike(string value) =>
        value.Replace("\\", "\\\\", StringComparison.Ordinal)
            .Replace("%", "\\%", StringComparison.Ordinal)
            .Replace("_", "\\_", StringComparison.Ordinal);

    private static void ValidateDateRange(DateTimeOffset? from, DateTimeOffset? to)
    {
        if (from.HasValue && to.HasValue && from.Value >= to.Value)
        {
            throw new ApiValidationException("La fecha inicial debe ser anterior a la fecha final.");
        }
    }
}
