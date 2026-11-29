using Microsoft.EntityFrameworkCore;
using Powergy.Api.Auth;
using Powergy.Api.Contracts;
using Powergy.Api.Data;
using Powergy.Api.Exceptions;
using Powergy.Api.Models;

namespace Powergy.Api.Services;

public interface IAffiliateService
{
    Task<SubscribeAffiliateResponse> SubscribeAsync(
        AuthenticatedActor actor,
        SubscribeAffiliateRequest request,
        CancellationToken cancellationToken);

    Task UnsubscribeAsync(
        AuthenticatedActor actor,
        string productId,
        string? store,
        CancellationToken cancellationToken);

    Task<IReadOnlyList<MyAffiliationItemResponse>> GetMineAsync(
        AuthenticatedActor actor,
        string? store,
        CancellationToken cancellationToken);

    Task<IReadOnlyList<string>> GetMyProductIdsAsync(
        AuthenticatedActor actor,
        string? store,
        CancellationToken cancellationToken);

    Task<PublicAffiliateShowcaseResponse?> GetPublicShowcaseByHandleAsync(
        string handle,
        string? store,
        CancellationToken cancellationToken);
}

public sealed class AffiliateService(
    PowergyDbContext db,
    ISellerService sellers) : IAffiliateService
{
    public async Task<SubscribeAffiliateResponse> SubscribeAsync(
        AuthenticatedActor actor,
        SubscribeAffiliateRequest request,
        CancellationToken cancellationToken)
    {
        var store = StoreKeys.Resolve(request.Store ?? StoreKeys.Deve);
        actor.EnsureStoreAccess(store);
        actor.EnsureNotSuspended();
        if (StoreKeys.IsMarketplace(store))
        {
            actor.EnsureProfileComplete("afiliarte a productos");
        }

        var sellerHandle = SellerMappings.NormalizeHandleOrNull(request.SellerHandle);
        var explicitIds = (request.ProductIds ?? [])
            .Where(id => !string.IsNullOrWhiteSpace(id))
            .Select(id => id.Trim())
            .Distinct(StringComparer.Ordinal)
            .Take(100)
            .ToArray();

        if (sellerHandle is null && explicitIds.Length == 0)
        {
            throw new ApiValidationException(
                "Indica el vendedor o los productos a los que deseas afiliarte.");
        }

        List<Product> targetProducts;
        var skipped = 0;

        if (explicitIds.Length > 0)
        {
            var found = await db.Products
                .AsNoTracking()
                .Include(product => product.Category)
                .Include(product => product.OwnerAdminUser)
                .Where(product => product.Store == store && explicitIds.Contains(product.Id))
                .ToListAsync(cancellationToken);

            skipped += explicitIds.Length - found.Count;
            targetProducts = [];
            foreach (var product in found)
            {
                if (!product.IsActive
                    || !product.Category.IsActive
                    || !product.AllowAffiliates
                    || product.OwnerAdminUserId == actor.Id
                    || (product.OwnerAdminUser != null && !product.OwnerAdminUser.IsActive))
                {
                    skipped++;
                    continue;
                }

                targetProducts.Add(product);
            }
        }
        else
        {
            var owner = await db.AdminUsers
                .AsNoTracking()
                .FirstOrDefaultAsync(
                    user => user.IsActive && user.Handle == sellerHandle,
                    cancellationToken)
                ?? throw new ApiNotFoundException("No se encontró el vendedor indicado.");

            if (owner.Id == actor.Id)
            {
                throw new ApiValidationException("No puedes afiliarte a tus propios productos.");
            }

            targetProducts = await db.Products
                .AsNoTracking()
                .Include(product => product.Category)
                .Where(product => product.Store == store
                    && product.OwnerAdminUserId == owner.Id
                    && product.IsActive
                    && product.Category.IsActive
                    && product.AllowAffiliates)
                .ToListAsync(cancellationToken);
        }

        if (targetProducts.Count == 0)
        {
            return new SubscribeAffiliateResponse(0, 0, skipped, []);
        }

        var targetIds = targetProducts.Select(product => product.Id).ToArray();
        var existingByProductId = await db.ProductAffiliations
            .Where(aff => aff.AffiliateUserId == actor.Id && targetIds.Contains(aff.ProductId))
            .ToDictionaryAsync(aff => aff.ProductId, cancellationToken);

        var now = DateTime.UtcNow;
        var subscribedIds = new List<string>();
        var alreadyCount = 0;

        foreach (var product in targetProducts)
        {
            if (existingByProductId.TryGetValue(product.Id, out var existing))
            {
                if (existing.Status == AffiliationStatuses.Active)
                {
                    alreadyCount++;
                }
                else
                {
                    existing.Status = AffiliationStatuses.Active;
                    existing.OwnerUserId = product.OwnerAdminUserId;
                    existing.CreatedAt = now;
                    subscribedIds.Add(product.Id);
                }
            }
            else
            {
                db.ProductAffiliations.Add(new ProductAffiliation
                {
                    Id = Guid.NewGuid(),
                    Store = store,
                    AffiliateUserId = actor.Id,
                    ProductId = product.Id,
                    OwnerUserId = product.OwnerAdminUserId,
                    Status = AffiliationStatuses.Active,
                    CreatedAt = now
                });
                subscribedIds.Add(product.Id);
            }
        }

        if (subscribedIds.Count > 0)
        {
            await db.SaveChangesAsync(cancellationToken);
        }

        return new SubscribeAffiliateResponse(
            subscribedIds.Count,
            alreadyCount,
            skipped,
            subscribedIds);
    }

    public async Task UnsubscribeAsync(
        AuthenticatedActor actor,
        string productId,
        string? store,
        CancellationToken cancellationToken)
    {
        var resolvedStore = StoreKeys.Resolve(store ?? StoreKeys.Deve);
        actor.EnsureStoreAccess(resolvedStore);

        var cleanId = productId.Trim();
        var existing = await db.ProductAffiliations
            .FirstOrDefaultAsync(
                aff => aff.AffiliateUserId == actor.Id
                    && aff.ProductId == cleanId
                    && aff.Store == resolvedStore,
                cancellationToken);

        if (existing is null)
        {
            return;
        }

        db.ProductAffiliations.Remove(existing);
        await db.SaveChangesAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<MyAffiliationItemResponse>> GetMineAsync(
        AuthenticatedActor actor,
        string? store,
        CancellationToken cancellationToken)
    {
        var resolvedStore = StoreKeys.Resolve(store ?? StoreKeys.Deve);
        actor.EnsureStoreAccess(resolvedStore);

        var rows = await db.ProductAffiliations
            .AsNoTracking()
            .Include(aff => aff.Product)
                .ThenInclude(product => product.Category)
            .Include(aff => aff.Product)
                .ThenInclude(product => product.OwnerAdminUser)
            .Where(aff => aff.AffiliateUserId == actor.Id
                && aff.Store == resolvedStore
                && aff.Status == AffiliationStatuses.Active)
            .OrderByDescending(aff => aff.CreatedAt)
            .ToListAsync(cancellationToken);

        return rows.Select(aff =>
        {
            var product = aff.Product;
            var effectivePrice = ProductPricing.GetEffectivePriceUsd(product);
            var estimatedCommission = product.AllowAffiliates
                ? CustomerOrderMappings.ComputeLineCommissionUsd(
                    product.AffiliateCommissionType,
                    product.AffiliateCommissionValue,
                    effectivePrice,
                    1)
                : null;

            return new MyAffiliationItemResponse(
                aff.Id,
                product.Id,
                product.Slug,
                product.Name,
                product.PrimaryImage,
                product.Category.Name,
                effectivePrice,
                product.IsActive && product.Category.IsActive,
                product.AllowAffiliates,
                product.AllowAffiliates ? product.AffiliateCommissionType : null,
                product.AllowAffiliates ? product.AffiliateCommissionValue : null,
                estimatedCommission,
                product.OwnerAdminUserId,
                product.OwnerAdminUser?.Handle,
                product.OwnerAdminUser is null ? "Vendedor" : SellerMappings.DisplayLabel(product.OwnerAdminUser),
                product.OwnerAdminUser?.WhatsAppPhone,
                product.OwnerAdminUser is null
                    ? AffiliateOrderRoutings.Owner
                    : AffiliateOrderRoutings.NormalizeOrDefault(product.OwnerAdminUser.AffiliateOrderRouting),
                new DateTimeOffset(DateTime.SpecifyKind(aff.CreatedAt, DateTimeKind.Utc)));
        }).ToArray();
    }

    public async Task<IReadOnlyList<string>> GetMyProductIdsAsync(
        AuthenticatedActor actor,
        string? store,
        CancellationToken cancellationToken)
    {
        var resolvedStore = StoreKeys.Resolve(store ?? StoreKeys.Deve);
        actor.EnsureStoreAccess(resolvedStore);

        return await db.ProductAffiliations
            .AsNoTracking()
            .Where(aff => aff.AffiliateUserId == actor.Id
                && aff.Store == resolvedStore
                && aff.Status == AffiliationStatuses.Active)
            .Select(aff => aff.ProductId)
            .ToListAsync(cancellationToken);
    }

    public async Task<PublicAffiliateShowcaseResponse?> GetPublicShowcaseByHandleAsync(
        string handle,
        string? store,
        CancellationToken cancellationToken)
    {
        var resolvedStore = StoreKeys.Resolve(store ?? StoreKeys.Deve);
        var profile = await sellers.GetPublicProfileByHandleAsync(handle, resolvedStore, cancellationToken);
        if (profile is null)
        {
            return null;
        }

        var products = await db.ProductAffiliations
            .AsNoTracking()
            .Include(aff => aff.Product)
                .ThenInclude(product => product.Category)
            .Include(aff => aff.Product)
                .ThenInclude(product => product.OwnerAdminUser)
            .Where(aff => aff.Store == resolvedStore
                && aff.AffiliateUserId == profile.Id
                && aff.Status == AffiliationStatuses.Active
                && aff.Product.IsActive
                && aff.Product.Category.IsActive
                && aff.Product.AllowAffiliates
                && (aff.Product.OwnerAdminUserId == null || aff.Product.OwnerAdminUser!.IsActive))
            .OrderByDescending(aff => aff.Product.BumpedAt)
            .ThenByDescending(aff => aff.CreatedAt)
            .Select(aff => aff.Product)
            .ToListAsync(cancellationToken);

        return new PublicAffiliateShowcaseResponse(
            profile,
            products.Select(product => ProductResponse.From(product)).ToArray());
    }
}
