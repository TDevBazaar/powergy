using Microsoft.EntityFrameworkCore;
using Npgsql;
using Powergy.Api.Auth;
using Powergy.Api.Contracts;
using Powergy.Api.Data;
using Powergy.Api.Exceptions;
using Powergy.Api.Models;

namespace Powergy.Api.Services;

public sealed class SellerReviewService(
    PowergyDbContext db,
    ICurrentAdminAccessor actors,
    INotificationService notifications,
    IAuditLogService audit) : ISellerReviewService
{
    public async Task<SellerReputationSummaryResponse> GetReputationAsync(
        AdminUser seller,
        CancellationToken cancellationToken)
    {
        var map = await GetReputationMapAsync([seller], cancellationToken);
        return map[seller.Id];
    }

    public async Task<IReadOnlyDictionary<Guid, SellerReputationSummaryResponse>> GetReputationMapAsync(
        IReadOnlyCollection<AdminUser> sellers,
        CancellationToken cancellationToken)
    {
        var distinctSellers = sellers
            .GroupBy(s => s.Id)
            .Select(g => g.First())
            .ToArray();

        if (distinctSellers.Length == 0)
        {
            return new Dictionary<Guid, SellerReputationSummaryResponse>();
        }

        var sellerIds = distinctSellers.Select(s => s.Id).ToArray();
        var hasAnyAdmin = distinctSellers.Any(s => s.Role == UserRoles.Admin);

        // 1) Estadísticas de reseñas agrupadas en 1 sola consulta SQL
        var reviewStats = new Dictionary<Guid, (double Avg, int Count, int Verified)>();
        try
        {
            var reviewRows = await db.SellerReviews
                .AsNoTracking()
                .Where(r => sellerIds.Contains(r.SellerAdminUserId))
                .GroupBy(r => r.SellerAdminUserId)
                .Select(g => new
                {
                    SellerId = g.Key,
                    Average = g.Average(r => (double)r.Rating),
                    Count = g.Count(),
                    VerifiedCount = g.Count(r => r.IsVerifiedPurchase)
                })
                .ToListAsync(cancellationToken);

            foreach (var row in reviewRows)
            {
                reviewStats[row.SellerId] = (row.Average, row.Count, row.VerifiedCount);
            }
        }
        catch (PostgresException ex) when (IsMissingSellerReviewsTable(ex))
        {
            // Permite operar con 0 reseñas si todavía no se ha aplicado la migración SQL.
        }

        // 2) Pedidos cerrados y cancelados por vendedor (en todas las tiendas marketplace)
        var orderRows = await db.CustomerOrders
            .AsNoTracking()
            .Where(o =>
                (o.Status == CustomerOrderStatuses.Closed || o.Status == CustomerOrderStatuses.Cancelled)
                && o.OwnerAdminUserId != null
                && sellerIds.Contains(o.OwnerAdminUserId.Value))
            .GroupBy(o => o.OwnerAdminUserId!.Value)
            .Select(g => new
            {
                SellerId = g.Key,
                Closed = g.Count(o => o.Status == CustomerOrderStatuses.Closed),
                Cancelled = g.Count(o => o.Status == CustomerOrderStatuses.Cancelled)
            })
            .ToListAsync(cancellationToken);

        var orderStats = orderRows.ToDictionary(
            r => r.SellerId,
            r => (r.Closed, r.Cancelled));

        var unownedClosed = 0;
        var unownedCancelled = 0;
        if (hasAnyAdmin)
        {
            var unownedSummary = await db.CustomerOrders
                .AsNoTracking()
                .Where(o =>
                    o.OwnerAdminUserId == null
                    && (o.Store == StoreKeys.Deve || o.Store == StoreKeys.NovaModa)
                    && (o.Status == CustomerOrderStatuses.Closed || o.Status == CustomerOrderStatuses.Cancelled))
                .GroupBy(o => o.Status)
                .Select(g => new { Status = g.Key, Count = g.Count() })
                .ToListAsync(cancellationToken);

            unownedClosed = unownedSummary.FirstOrDefault(x => x.Status == CustomerOrderStatuses.Closed)?.Count ?? 0;
            unownedCancelled = unownedSummary.FirstOrDefault(x => x.Status == CustomerOrderStatuses.Cancelled)?.Count ?? 0;
        }

        var result = new Dictionary<Guid, SellerReputationSummaryResponse>(distinctSellers.Length);
        foreach (var seller in distinctSellers)
        {
            var rev = reviewStats.TryGetValue(seller.Id, out var r)
                ? r
                : (Avg: 0.0, Count: 0, Verified: 0);
            var ord = orderStats.TryGetValue(seller.Id, out var o)
                ? o
                : (Closed: 0, Cancelled: 0);

            var closedCount = ord.Closed + (seller.Role == UserRoles.Admin ? unownedClosed : 0);
            var cancelledCount = ord.Cancelled + (seller.Role == UserRoles.Admin ? unownedCancelled : 0);

            result[seller.Id] = SellerReputationSummaryResponse.Compute(
                rev.Avg,
                rev.Count,
                rev.Verified,
                closedCount,
                cancelledCount,
                seller.WarningCount,
                hasProfilePhoto: !string.IsNullOrWhiteSpace(seller.AvatarUrl),
                hasWhatsApp: !string.IsNullOrWhiteSpace(seller.WhatsAppPhone),
                joinedAtUtc: DateTime.SpecifyKind(seller.CreatedAt, DateTimeKind.Utc));
        }

        return result;
    }

    public async Task<SellerReviewsPageResponse?> GetSellerReviewsAsync(
        string handle,
        string? store,
        Guid? viewerAdminUserId,
        int page,
        int pageSize,
        CancellationToken cancellationToken)
    {
        var seller = await FindActiveSellerByHandleAsync(handle, store, cancellationToken);
        if (seller is null)
        {
            return null;
        }

        var safePage = Math.Max(1, page);
        var safePageSize = Math.Clamp(pageSize, 1, 50);

        var reputation = await GetReputationAsync(seller, cancellationToken);
        var breakdown = new SellerRatingBreakdownResponse(0, 0, 0, 0, 0);
        IReadOnlyList<SellerReviewItemResponse> items = [];
        SellerReviewItemResponse? myReview = null;
        var totalItems = 0;

        try
        {
            var ratingCounts = await db.SellerReviews
                .AsNoTracking()
                .Where(r => r.SellerAdminUserId == seller.Id)
                .GroupBy(r => r.Rating)
                .Select(g => new { Rating = g.Key, Count = g.Count() })
                .ToListAsync(cancellationToken);

            breakdown = BuildBreakdown(ratingCounts.ToDictionary(x => x.Rating, x => x.Count));

            var baseQuery = db.SellerReviews
                .AsNoTracking()
                .Include(r => r.ReviewerAdminUser)
                .Where(r => r.SellerAdminUserId == seller.Id);

            totalItems = await baseQuery.CountAsync(cancellationToken);

            var rows = await baseQuery
                .OrderByDescending(r => r.IsVerifiedPurchase)
                .ThenByDescending(r => r.UpdatedAt)
                .Skip((safePage - 1) * safePageSize)
                .Take(safePageSize)
                .ToListAsync(cancellationToken);

            items = rows.Select(ToItemResponse).ToArray();

            if (viewerAdminUserId.HasValue && viewerAdminUserId.Value != seller.Id)
            {
                var own = await db.SellerReviews
                    .AsNoTracking()
                    .Include(r => r.ReviewerAdminUser)
                    .FirstOrDefaultAsync(
                        r => r.SellerAdminUserId == seller.Id
                            && r.ReviewerAdminUserId == viewerAdminUserId.Value,
                        cancellationToken);
                if (own is not null)
                {
                    myReview = ToItemResponse(own);
                }
            }
        }
        catch (PostgresException ex) when (IsMissingSellerReviewsTable(ex))
        {
            // Tabla aún no migrada en Supabase: devuelve lista vacía y reputación base.
        }

        var canReview = viewerAdminUserId.HasValue && viewerAdminUserId.Value != seller.Id;
        var hasVerifiedPurchase = canReview
            && (await FindLatestClosedOrderIdAsync(viewerAdminUserId!.Value, seller, cancellationToken)).HasValue;

        var totalPages = totalItems == 0
            ? 0
            : (int)Math.Ceiling(totalItems / (double)safePageSize);

        return new SellerReviewsPageResponse(
            reputation,
            breakdown,
            items,
            myReview,
            canReview,
            hasVerifiedPurchase,
            safePage,
            safePageSize,
            totalItems,
            totalPages);
    }

    public async Task<UpsertSellerReviewResponse> UpsertReviewAsync(
        string handle,
        UpsertSellerReviewRequest request,
        CancellationToken cancellationToken)
    {
        var reviewer = await actors.GetRequiredActorAsync(cancellationToken);
        reviewer.EnsureNotSuspended();

        var resolvedStore = StoreKeys.Resolve(request.Store ?? StoreKeys.Deve);
        if (!StoreKeys.IsMarketplace(resolvedStore))
        {
            resolvedStore = StoreKeys.Deve;
        }

        var seller = await FindActiveSellerByHandleAsync(handle, resolvedStore, cancellationToken)
            ?? throw new ApiNotFoundException("No se encontró la cuenta del vendedor.");

        if (seller.Id == reviewer.Id)
        {
            throw new ApiValidationException("No puedes calificar tu propia cuenta.");
        }

        if (seller.SuspendedUntil.HasValue && seller.SuspendedUntil.Value > DateTime.UtcNow)
        {
            throw new ApiValidationException("Esta cuenta se encuentra restringida temporalmente.");
        }

        var rating = request.Rating;
        if (rating is < 1 or > 5)
        {
            throw new ApiValidationException("La calificación debe estar entre 1 y 5 estrellas.");
        }

        var comment = NormalizeComment(request.Comment);
        var verifiedOrderId = await FindLatestClosedOrderIdAsync(reviewer.Id, seller, cancellationToken);
        var isVerifiedPurchase = verifiedOrderId.HasValue;
        var now = DateTime.UtcNow;

        SellerReview entity;
        bool isUpdate;
        try
        {
            var existing = await db.SellerReviews
                .Include(r => r.ReviewerAdminUser)
                .FirstOrDefaultAsync(
                    r => r.SellerAdminUserId == seller.Id && r.ReviewerAdminUserId == reviewer.Id,
                    cancellationToken);

            if (existing is not null)
            {
                isUpdate = true;
                existing.Rating = rating;
                existing.Comment = comment;
                existing.Store = resolvedStore;
                if (isVerifiedPurchase)
                {
                    existing.IsVerifiedPurchase = true;
                    existing.OrderId = verifiedOrderId;
                }
                existing.UpdatedAt = now;
                entity = existing;
            }
            else
            {
                isUpdate = false;
                entity = new SellerReview
                {
                    Id = Guid.NewGuid(),
                    SellerAdminUserId = seller.Id,
                    ReviewerAdminUserId = reviewer.Id,
                    Store = resolvedStore,
                    OrderId = verifiedOrderId,
                    IsVerifiedPurchase = isVerifiedPurchase,
                    Rating = rating,
                    Comment = comment,
                    CreatedAt = now,
                    UpdatedAt = now
                };
                db.SellerReviews.Add(entity);
            }

            await db.SaveChangesAsync(cancellationToken);
        }
        catch (PostgresException ex) when (IsMissingSellerReviewsTable(ex))
        {
            throw new ApiValidationException(
                "El módulo de valoraciones aún está pendiente de activar en la base de datos (ejecuta el script SQL en Supabase).");
        }

        var reviewerEntity = entity.ReviewerAdminUser
            ?? await db.AdminUsers.AsNoTracking().FirstAsync(a => a.Id == reviewer.Id, cancellationToken);
        entity.ReviewerAdminUser = reviewerEntity;

        if (!isUpdate)
        {
            var reviewerLabel = SellerMappings.DisplayLabel(reviewerEntity);
            var starsText = $"{rating} {(rating == 1 ? "estrella" : "estrellas")}";
            var verifiedSuffix = isVerifiedPurchase ? " (compra verificada)" : string.Empty;
            await notifications.SendAsync(
                seller.Id,
                resolvedStore,
                NotificationTypes.SellerReviewReceived,
                $"Nueva valoración: {starsText}",
                string.IsNullOrWhiteSpace(comment)
                    ? $"{reviewerLabel} calificó tu cuenta con {starsText}{verifiedSuffix}."
                    : $"{reviewerLabel} calificó tu cuenta con {starsText}{verifiedSuffix}: “{comment}”",
                entityType: "seller_review",
                entityId: entity.Id.ToString(),
                metadata: new { rating, isVerifiedPurchase, reviewerHandle = reviewerEntity.Handle },
                cancellationToken: cancellationToken);
        }

        var reputation = await GetReputationAsync(seller, cancellationToken);
        var breakdown = await LoadBreakdownAsync(seller.Id, cancellationToken);

        return new UpsertSellerReviewResponse(
            ToItemResponse(entity),
            reputation,
            breakdown);
    }

    public async Task<DeleteSellerReviewResponse> DeleteMyReviewAsync(
        string handle,
        CancellationToken cancellationToken)
    {
        var reviewer = await actors.GetRequiredActorAsync(cancellationToken);
        var seller = await FindActiveSellerByHandleAsync(handle, null, cancellationToken)
            ?? throw new ApiNotFoundException("No se encontró la cuenta del vendedor.");

        var deleted = false;
        try
        {
            var existing = await db.SellerReviews
                .FirstOrDefaultAsync(
                    r => r.SellerAdminUserId == seller.Id && r.ReviewerAdminUserId == reviewer.Id,
                    cancellationToken);

            if (existing is not null)
            {
                db.SellerReviews.Remove(existing);
                await db.SaveChangesAsync(cancellationToken);
                deleted = true;
            }
        }
        catch (PostgresException ex) when (IsMissingSellerReviewsTable(ex))
        {
            throw new ApiValidationException(
                "El módulo de valoraciones aún no está activado en la base de datos.");
        }

        var reputation = await GetReputationAsync(seller, cancellationToken);
        var breakdown = await LoadBreakdownAsync(seller.Id, cancellationToken);
        return new DeleteSellerReviewResponse(deleted, reputation, breakdown);
    }

    public async Task<DeleteSellerReviewResponse> DeleteReviewAsAdminAsync(
        Guid reviewId,
        CancellationToken cancellationToken)
    {
        var actor = await actors.GetRequiredActorAsync(cancellationToken);
        if (!actor.IsSuperAdmin)
        {
            throw new ApiForbiddenException("Solo un superadministrador puede eliminar reseñas de otros usuarios.");
        }

        SellerReview? review;
        try
        {
            review = await db.SellerReviews
                .Include(r => r.SellerAdminUser)
                .FirstOrDefaultAsync(r => r.Id == reviewId, cancellationToken);
        }
        catch (PostgresException ex) when (IsMissingSellerReviewsTable(ex))
        {
            throw new ApiValidationException("El módulo de valoraciones aún no está activado en la base de datos.");
        }

        if (review is null)
        {
            throw new ApiNotFoundException("No se encontró la valoración indicada.");
        }

        var seller = review.SellerAdminUser;
        db.SellerReviews.Remove(review);
        await db.SaveChangesAsync(cancellationToken);

        await audit.RecordAsync(
            "seller_review",
            reviewId.ToString(),
            "delete",
            new AuditChangeSet()
                .Add("sellerId", seller.Id.ToString(), null)
                .Add("rating", review.Rating, null)
                .Build(),
            cancellationToken);

        var reputation = await GetReputationAsync(seller, cancellationToken);
        var breakdown = await LoadBreakdownAsync(seller.Id, cancellationToken);
        return new DeleteSellerReviewResponse(true, reputation, breakdown);
    }

    private async Task<AdminUser?> FindActiveSellerByHandleAsync(
        string handle,
        string? store,
        CancellationToken cancellationToken)
    {
        var cleanHandle = SellerMappings.NormalizeHandleOrNull(handle);
        if (cleanHandle is null || !SellerMappings.IsValidHandle(cleanHandle))
        {
            return null;
        }

        var resolvedStore = StoreKeys.Resolve(store ?? StoreKeys.Deve);
        var isMarketplace = StoreKeys.IsMarketplace(resolvedStore);

        return await db.AdminUsers
            .AsNoTracking()
            .FirstOrDefaultAsync(
                admin => admin.IsActive
                    && admin.Handle == cleanHandle
                    && (admin.Role == UserRoles.Admin
                        || admin.AllowedStore == resolvedStore
                        || (isMarketplace
                            && (admin.AllowedStore == StoreKeys.Deve
                                || admin.AllowedStore == StoreKeys.NovaModa
                                || admin.AllowedStore == null))),
                cancellationToken);
    }

    private async Task<Guid?> FindLatestClosedOrderIdAsync(
        Guid buyerAdminUserId,
        AdminUser seller,
        CancellationToken cancellationToken)
    {
        var includeUnowned = seller.Role == UserRoles.Admin;
        var orderId = await db.CustomerOrders
            .AsNoTracking()
            .Where(o =>
                o.Status == CustomerOrderStatuses.Closed
                && o.BuyerAdminUserId == buyerAdminUserId
                && (o.OwnerAdminUserId == seller.Id
                    || o.ReferredByAdminUserId == seller.Id
                    || (includeUnowned && o.OwnerAdminUserId == null)))
            .OrderByDescending(o => o.ClosedAt ?? o.CreatedAt)
            .Select(o => (Guid?)o.Id)
            .FirstOrDefaultAsync(cancellationToken);

        return orderId;
    }

    private async Task<SellerRatingBreakdownResponse> LoadBreakdownAsync(
        Guid sellerAdminUserId,
        CancellationToken cancellationToken)
    {
        try
        {
            var counts = await db.SellerReviews
                .AsNoTracking()
                .Where(r => r.SellerAdminUserId == sellerAdminUserId)
                .GroupBy(r => r.Rating)
                .Select(g => new { Rating = g.Key, Count = g.Count() })
                .ToListAsync(cancellationToken);

            return BuildBreakdown(counts.ToDictionary(x => x.Rating, x => x.Count));
        }
        catch (PostgresException ex) when (IsMissingSellerReviewsTable(ex))
        {
            return new SellerRatingBreakdownResponse(0, 0, 0, 0, 0);
        }
    }

    private static SellerRatingBreakdownResponse BuildBreakdown(IReadOnlyDictionary<int, int> counts) =>
        new(
            counts.GetValueOrDefault(5, 0),
            counts.GetValueOrDefault(4, 0),
            counts.GetValueOrDefault(3, 0),
            counts.GetValueOrDefault(2, 0),
            counts.GetValueOrDefault(1, 0));

    private static SellerReviewItemResponse ToItemResponse(SellerReview review)
    {
        var reviewer = review.ReviewerAdminUser;
        return new SellerReviewItemResponse(
            review.Id,
            review.Rating,
            review.Comment,
            review.IsVerifiedPurchase,
            review.Store,
            review.ReviewerAdminUserId,
            SellerMappings.DisplayLabel(reviewer),
            reviewer.Handle,
            reviewer.AvatarUrl,
            new DateTimeOffset(DateTime.SpecifyKind(review.CreatedAt, DateTimeKind.Utc)),
            new DateTimeOffset(DateTime.SpecifyKind(review.UpdatedAt, DateTimeKind.Utc)));
    }

    private static string? NormalizeComment(string? raw)
    {
        var clean = raw?.Trim();
        if (string.IsNullOrEmpty(clean))
        {
            return null;
        }

        if (clean.Length > 500)
        {
            throw new ApiValidationException("El comentario no puede superar los 500 caracteres.");
        }

        return clean;
    }

    private static bool IsMissingSellerReviewsTable(PostgresException exception) =>
        exception.SqlState == PostgresErrorCodes.UndefinedTable;
}
