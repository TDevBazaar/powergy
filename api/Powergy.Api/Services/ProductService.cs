using System.Buffers.Text;
using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using Powergy.Api.Auth;
using Powergy.Api.Contracts;
using Powergy.Api.Data;
using Powergy.Api.Exceptions;
using Powergy.Api.Models;
using Powergy.Api.Specifications;

namespace Powergy.Api.Services;

public sealed class ProductService(
    PowergyDbContext db,
    IAuditLogService audit,
    ICurrentAdminAccessor actors,
    INotificationService notifications,
    ISellerReviewService reviews) : IProductService
{
    private sealed record ProductCursorToken(
        string Sort,
        string Id,
        int? TopRank,
        string Name,
        decimal EffectivePrice,
        bool IsUnpriced,
        DateTime CreatedAt,
        DateTime? BumpedAt = null);

    public Task<PagedResponse<ProductResponse>> GetPublicPageAsync(
        ProductQueryRequest request,
        CancellationToken cancellationToken)
        => GetPageAsync(request, admin: false, enforcedOwnerId: null, cancellationToken);

    public async Task<CursorPagedResponse<ProductResponse>> GetPublicCursorPageAsync(
        ProductCursorQueryRequest request,
        CancellationToken cancellationToken)
    {
        var store = StoreKeys.Resolve(request.Store);
        var sort = ProductSortModes.Resolve(request.Sort, store);
        var cursor = string.IsNullOrWhiteSpace(request.Cursor)
            ? null
            : DecodeCursor(request.Cursor.Trim(), sort);

        var includeUnowned = await IsOwnerHandleSuperAdminAsync(request.OwnerHandle, store, cancellationToken);
        var specification = new ProductCatalogSpecification(request, store, includeUnowned);
        var filteredQuery = ApplySearchTerms(
            SpecificationEvaluator.GetQuery(db.Products.AsNoTracking(), specification),
            request.Q);

        int? totalItems = cursor is null
            ? await filteredQuery.CountAsync(cancellationToken)
            : null;

        if (cursor is not null)
        {
            filteredQuery = ApplyCursor(filteredQuery, sort, cursor);
        }

        var rows = await ApplyOrdering(filteredQuery, sort)
            .Take(request.Limit + 1)
            .ToListAsync(cancellationToken);

        var hasMore = rows.Count > request.Limit;
        var pageItems = hasMore ? rows.Take(request.Limit).ToArray() : rows.ToArray();
        var nextCursor = hasMore
            ? EncodeCursor(sort, pageItems[^1])
            : null;

        var reputations = await LoadOwnerReputationsAsync(pageItems, store, cancellationToken);

        return new CursorPagedResponse<ProductResponse>(
            pageItems.Select(p => ProductResponse.From(p, reputations)).ToArray(),
            nextCursor,
            hasMore,
            request.Limit,
            totalItems);
    }

    public async Task<ProductCatalogMetaResponse> GetCatalogMetaAsync(
        string? store,
        CancellationToken cancellationToken)
    {
        var tienda = StoreKeys.Resolve(store);
        var activeQuery = db.Products
            .AsNoTracking()
            .Where(product =>
                product.Store == tienda
                && product.IsActive
                && product.Category.IsActive
                && (product.OwnerAdminUserId == null || product.OwnerAdminUser!.IsActive));

        var totalActive = await activeQuery.CountAsync(cancellationToken);
        var maxPriceUsd = await activeQuery.MaxAsync(
            product => product.PriceUsd == null || product.PriceUsd <= 0m
                ? (decimal?)null
                : (decimal?)(product.OnSale && product.DiscountPercent != null && product.DiscountPercent > 0
                    ? (Math.Round(product.PriceUsd.Value * (100m - product.DiscountPercent.Value) / 100m, 2) < 0.01m
                        ? 0.01m
                        : Math.Round(product.PriceUsd.Value * (100m - product.DiscountPercent.Value) / 100m, 2))
                    : product.PriceUsd.Value),
            cancellationToken);

        return new ProductCatalogMetaResponse(totalActive, maxPriceUsd);
    }

    public async Task<PagedResponse<ProductResponse>> GetAdminPageAsync(
        ProductQueryRequest request,
        CancellationToken cancellationToken)
    {
        var store = StoreKeys.Resolve(request.Store);
        var actor = await actors.GetRequiredActorAsync(cancellationToken);
        actor.EnsureStoreAccess(store);

        Guid? enforcedOwnerId = actor.IsSuperAdmin ? null : actor.Id;
        return await GetPageAsync(request, admin: true, enforcedOwnerId, cancellationToken);
    }

    public async Task<ProductResponse?> GetBySlugAsync(
        string slug,
        string? store,
        CancellationToken cancellationToken)
    {
        var resolvedStore = StoreKeys.Resolve(store);
        var specification = new ActiveProductBySlugSpecification(
            slug.Trim(),
            resolvedStore);
        var product = await SpecificationEvaluator
            .GetQuery(db.Products.AsNoTracking(), specification)
            .FirstOrDefaultAsync(cancellationToken);

        if (product is null)
        {
            return null;
        }

        var reputations = await LoadOwnerReputationsAsync([product], resolvedStore, cancellationToken);
        return ProductResponse.From(product, reputations);
    }

    public async Task<ProductResponse?> GetByIdAsync(
        string id,
        string? store,
        CancellationToken cancellationToken)
    {
        var trimmed = id.Trim();
        if (trimmed.Length == 0)
        {
            return null;
        }

        var resolvedStore = StoreKeys.Resolve(store);
        var specification = new ActiveProductByIdSpecification(
            trimmed,
            resolvedStore);
        var product = await SpecificationEvaluator
            .GetQuery(db.Products.AsNoTracking(), specification)
            .FirstOrDefaultAsync(cancellationToken);

        if (product is null)
        {
            return null;
        }

        var reputations = await LoadOwnerReputationsAsync([product], resolvedStore, cancellationToken);
        return ProductResponse.From(product, reputations);
    }

    public async Task<IReadOnlyList<ProductResponse>> GetByIdsAsync(
        IReadOnlyList<string> ids,
        string? store,
        CancellationToken cancellationToken)
    {
        var cleanIds = ids
            .Where(id => !string.IsNullOrWhiteSpace(id))
            .Select(id => id.Trim())
            .Distinct(StringComparer.Ordinal)
            .Take(50)
            .ToArray();

        if (cleanIds.Length == 0)
        {
            return [];
        }

        var resolvedStore = StoreKeys.Resolve(store);
        var specification = new ActiveProductsByIdsSpecification(
            cleanIds,
            resolvedStore);
        var products = await SpecificationEvaluator
            .GetQuery(db.Products.AsNoTracking(), specification)
            .ToListAsync(cancellationToken);

        var reputations = await LoadOwnerReputationsAsync(products, resolvedStore, cancellationToken);
        return products.Select(p => ProductResponse.From(p, reputations)).ToArray();
    }

    public async Task<ProductResponse> CreateAsync(
        CreateProductRequest request,
        CancellationToken cancellationToken)
    {
        var store = StoreKeys.Resolve(request.Store);
        var actor = await actors.GetRequiredActorAsync(cancellationToken);
        actor.EnsureStoreAccess(store);
        actor.EnsureNotSuspended();
        if (StoreKeys.IsMarketplace(store))
        {
            actor.EnsureProfileComplete("publicar productos");
        }

        var name = RequiredText(request.Name, nameof(request.Name));
        var id = string.IsNullOrWhiteSpace(request.Id)
            ? $"PRD-{Guid.NewGuid():N}"
            : RequiredText(request.Id, nameof(request.Id));

        if (!await db.Categories.AnyAsync(
                category => category.Id == request.CategoryId
                    && category.IsActive
                    && category.Store == store,
                cancellationToken))
        {
            throw new ApiValidationException("La categoría no existe o está inactiva.");
        }

        if (await db.Products.AnyAsync(
                product => product.Id == id,
                cancellationToken))
        {
            throw new ApiConflictException("El ID ya está en uso.");
        }

        var slug = await ResolveUniqueSlugAsync(
            store,
            request.Slug,
            name,
            actor.Handle,
            excludeProductId: null,
            cancellationToken);

        var discountPercent = ProductPricing.NormalizeDiscountPercent(
            request.OnSale,
            request.PriceUsd,
            request.DiscountPercent);

        var (allowAffiliates, commissionType, commissionValue) = ValidateAffiliateConfig(
            request.AllowAffiliates,
            request.AffiliateCommissionType,
            request.AffiliateCommissionValue,
            request.PriceUsd,
            request.OnSale,
            discountPercent);

        var now = DateTime.UtcNow;
        var product = new Product
        {
            Id = id,
            Slug = slug,
            Store = store,
            CategoryId = request.CategoryId,
            OwnerAdminUserId = actor.Id,
            Subcategory = RequiredText(request.Subcategory, nameof(request.Subcategory)),
            Brand = RequiredText(request.Brand, nameof(request.Brand)),
            Model = RequiredText(request.Model, nameof(request.Model)),
            Name = name,
            PriceUsd = request.PriceUsd,
            Specifications = RequiredText(request.Specifications, nameof(request.Specifications)),
            PrimaryImage = ValidateImageReference(request.PrimaryImage),
            OnSale = request.OnSale,
            DiscountPercent = discountPercent,
            Warranty = request.Warranty,
            Transport = request.Transport,
            Invoice = request.Invoice,
            TopRank = actor.IsSuperAdmin ? request.TopRank : null,
            BumpedAt = now,
            RenewCount = 0,
            AllowAffiliates = allowAffiliates,
            AffiliateCommissionType = commissionType,
            AffiliateCommissionValue = commissionValue
        };

        db.Products.Add(product);
        await SaveProductWithSlugRetryAsync(
            product,
            store,
            request.Slug,
            name,
            actor.Handle,
            excludeProductId: null,
            cancellationToken);
        await db.Entry(product).Reference(item => item.Category).LoadAsync(cancellationToken);
        await db.Entry(product).Reference(item => item.OwnerAdminUser).LoadAsync(cancellationToken);

        await audit.RecordAsync(
            AuditEntityTypes.Product,
            product.Id,
            AuditActions.Create,
            new AuditChangeSet()
                .Add("slug", null, product.Slug)
                .Add("categoryId", null, product.CategoryId)
                .Add("ownerAdminUserId", null, product.OwnerAdminUserId)
                .Add("name", null, product.Name)
                .Add("brand", null, product.Brand)
                .Add("model", null, product.Model)
                .Add("subcategory", null, product.Subcategory)
                .Add("priceUsd", null, product.PriceUsd)
                .Add("primaryImage", null, product.PrimaryImage)
                .Add("onSale", null, product.OnSale)
                .Add("discountPercent", null, product.DiscountPercent)
                .Add("allowAffiliates", null, product.AllowAffiliates)
                .Add("affiliateCommissionType", null, product.AffiliateCommissionType)
                .Add("affiliateCommissionValue", null, product.AffiliateCommissionValue)
                .Add("warranty", null, product.Warranty)
                .Add("transport", null, product.Transport)
                .Add("invoice", null, product.Invoice)
                .Add("topRank", null, product.TopRank)
                .Build(),
            cancellationToken);

        if (actor.IsSeller)
        {
            var sellerLabel = product.OwnerAdminUser is null
                ? (actor.DisplayName ?? actor.Handle ?? "Vendedor")
                : SellerMappings.DisplayLabel(product.OwnerAdminUser);
            var priceText = product.PriceUsd is > 0m ? $" (${product.PriceUsd.Value:0.##} USD)" : " (A consultar)";
            await notifications.NotifySuperAdminsAsync(
                store,
                NotificationTypes.NewProductPublished,
                $"Nueva publicación de {sellerLabel}",
                $"{sellerLabel} publicó \"{product.Name}\"{priceText} en {product.Category.Name}. Revisa la bandeja de moderación si necesitas retirarlo.",
                AuditEntityTypes.Product,
                product.Id,
                new
                {
                    productId = product.Id,
                    productSlug = product.Slug,
                    productName = product.Name,
                    sellerId = actor.Id,
                    sellerHandle = actor.Handle,
                    sellerName = sellerLabel
                },
                cancellationToken);
        }

        return ProductResponse.From(product);
    }

    public async Task<ProductResponse> UpdateAsync(
        string id,
        UpdateProductRequest request,
        CancellationToken cancellationToken)
    {
        var store = StoreKeys.Resolve(request.Store);
        var actor = await actors.GetRequiredActorAsync(cancellationToken);
        actor.EnsureStoreAccess(store);
        actor.EnsureNotSuspended();
        if (StoreKeys.IsMarketplace(store))
        {
            actor.EnsureProfileComplete("publicar productos");
        }

        var product = await db.Products
            .Include(item => item.Category)
            .Include(item => item.OwnerAdminUser)
            .FirstOrDefaultAsync(
                item => item.Id == id && item.Store == store,
                cancellationToken)
            ?? throw new ApiNotFoundException("No se encontró el producto.");

        if (!actor.IsSuperAdmin && product.OwnerAdminUserId != actor.Id)
        {
            throw new ApiForbiddenException("Solo puedes editar tus propios productos.");
        }

        if (!actor.IsSuperAdmin && product.ModeratedAt is not null && request.IsActive && !product.IsActive)
        {
            throw new ApiForbiddenException(
                "Este anuncio fue retirado por moderación y solo un administrador puede volver a activarlo.");
        }

        var category = await db.Categories.FirstOrDefaultAsync(
            item => item.Id == request.CategoryId
                && item.IsActive
                && item.Store == store,
            cancellationToken);
        if (category is null)
        {
            throw new ApiValidationException("La categoría no existe o está inactiva.");
        }

        var name = RequiredText(request.Name, nameof(request.Name));
        var ownerHandle = product.OwnerAdminUser?.Handle ?? actor.Handle;
        var requestedSlug = NormalizeSlugBase(request.Slug, name);
        var nameUnchanged = string.Equals(
            product.Name.Trim(),
            name,
            StringComparison.OrdinalIgnoreCase);
        var plainOldNameSlug = NormalizeSlugBase(null, product.Name);

        // Si el vendedor edita precio/foto/descripción sin renombrar el producto, conservamos su slug actual
        // para no romper enlaces ya compartidos en WhatsApp o Facebook.
        string slug;
        if (string.Equals(product.Slug, requestedSlug, StringComparison.OrdinalIgnoreCase)
            || (nameUnchanged
                && (string.IsNullOrWhiteSpace(request.Slug)
                    || string.Equals(requestedSlug, plainOldNameSlug, StringComparison.OrdinalIgnoreCase))))
        {
            slug = product.Slug;
        }
        else
        {
            slug = await ResolveUniqueSlugAsync(
                store,
                request.Slug,
                name,
                ownerHandle,
                excludeProductId: id,
                cancellationToken);
        }

        var discountPercent = ProductPricing.NormalizeDiscountPercent(
            request.OnSale,
            request.PriceUsd,
            request.DiscountPercent);

        var (allowAffiliates, commissionType, commissionValue) = ValidateAffiliateConfig(
            request.AllowAffiliates,
            request.AffiliateCommissionType,
            request.AffiliateCommissionValue,
            request.PriceUsd,
            request.OnSale,
            discountPercent);

        var anterior = new
        {
            product.Slug,
            product.CategoryId,
            product.Subcategory,
            product.Brand,
            product.Model,
            product.Name,
            product.PriceUsd,
            product.Specifications,
            product.PrimaryImage,
            product.OnSale,
            product.DiscountPercent,
            product.Warranty,
            product.Transport,
            product.Invoice,
            product.TopRank,
            product.IsActive,
            product.AllowAffiliates,
            product.AffiliateCommissionType,
            product.AffiliateCommissionValue
        };

        product.Slug = slug;
        product.CategoryId = request.CategoryId;
        product.Category = category;
        product.Subcategory = RequiredText(request.Subcategory, nameof(request.Subcategory));
        product.Brand = RequiredText(request.Brand, nameof(request.Brand));
        product.Model = RequiredText(request.Model, nameof(request.Model));
        product.Name = name;
        product.PriceUsd = request.PriceUsd;
        product.Specifications = RequiredText(request.Specifications, nameof(request.Specifications));
        product.PrimaryImage = ValidateImageReference(request.PrimaryImage);
        product.OnSale = request.OnSale;
        product.DiscountPercent = discountPercent;
        product.Warranty = request.Warranty;
        product.Transport = request.Transport;
        product.Invoice = request.Invoice;
        if (actor.IsSuperAdmin)
        {
            product.TopRank = request.TopRank;
            if (request.IsActive && product.ModeratedAt is not null)
            {
                product.ModeratedAt = null;
                product.ModeratedByAdminUserId = null;
                product.ModerationReason = null;
            }
        }
        product.IsActive = request.IsActive;
        product.AllowAffiliates = allowAffiliates;
        product.AffiliateCommissionType = commissionType;
        product.AffiliateCommissionValue = commissionValue;

        await SaveProductWithSlugRetryAsync(
            product,
            store,
            request.Slug,
            name,
            ownerHandle,
            excludeProductId: id,
            cancellationToken);

        await audit.RecordAsync(
            AuditEntityTypes.Product,
            product.Id,
            AuditActions.Update,
            new AuditChangeSet()
                .Add("slug", anterior.Slug, product.Slug)
                .Add("categoryId", anterior.CategoryId, product.CategoryId)
                .Add("subcategory", anterior.Subcategory, product.Subcategory)
                .Add("brand", anterior.Brand, product.Brand)
                .Add("model", anterior.Model, product.Model)
                .Add("name", anterior.Name, product.Name)
                .Add("priceUsd", anterior.PriceUsd, product.PriceUsd)
                .Add("specifications", Recortar(anterior.Specifications),
                    Recortar(product.Specifications))
                .Add("primaryImage", anterior.PrimaryImage, product.PrimaryImage)
                .Add("onSale", anterior.OnSale, product.OnSale)
                .Add("discountPercent", anterior.DiscountPercent, product.DiscountPercent)
                .Add("allowAffiliates", anterior.AllowAffiliates, product.AllowAffiliates)
                .Add("affiliateCommissionType", anterior.AffiliateCommissionType, product.AffiliateCommissionType)
                .Add("affiliateCommissionValue", anterior.AffiliateCommissionValue, product.AffiliateCommissionValue)
                .Add("warranty", anterior.Warranty, product.Warranty)
                .Add("transport", anterior.Transport, product.Transport)
                .Add("invoice", anterior.Invoice, product.Invoice)
                .Add("topRank", anterior.TopRank, product.TopRank)
                .Add("isActive", anterior.IsActive, product.IsActive)
                .Build(),
            cancellationToken);

        return ProductResponse.From(product);
    }

    public async Task DeactivateAsync(
        string id,
        string? store,
        CancellationToken cancellationToken)
    {
        var tienda = StoreKeys.Resolve(store);
        var actor = await actors.GetRequiredActorAsync(cancellationToken);
        actor.EnsureStoreAccess(tienda);
        actor.EnsureNotSuspended();

        var product = await db.Products.FirstOrDefaultAsync(
            item => item.Id == id && item.Store == tienda,
            cancellationToken)
            ?? throw new ApiNotFoundException("No se encontró el producto.");

        if (!actor.IsSuperAdmin && product.OwnerAdminUserId != actor.Id)
        {
            throw new ApiForbiddenException("Solo puedes desactivar tus propios productos.");
        }

        if (product.IsActive)
        {
            product.IsActive = false;
            await db.SaveChangesAsync(cancellationToken);

            await audit.RecordAsync(
                AuditEntityTypes.Product,
                product.Id,
                AuditActions.Deactivate,
                new AuditChangeSet().Add("isActive", true, false).Build(),
                cancellationToken);
        }
    }

    public async Task<RenewProductsResponse> RenewAsync(
        RenewProductsRequest request,
        CancellationToken cancellationToken)
    {
        var store = StoreKeys.Resolve(request.Store ?? StoreKeys.Deve);
        var actor = await actors.GetRequiredActorAsync(cancellationToken);
        actor.EnsureStoreAccess(store);
        actor.EnsureNotSuspended();
        if (StoreKeys.IsMarketplace(store))
        {
            actor.EnsureProfileComplete("renovar anuncios");
        }

        var mode = request.Mode?.Trim().ToLowerInvariant() ?? "selected";
        if (mode is not ("all" or "selected"))
        {
            throw new ApiValidationException("El modo de renovación debe ser 'all' o 'selected'.");
        }

        List<Product> candidates;
        if (mode == "all")
        {
            var query = db.Products.Where(product => product.Store == store && product.IsActive);
            query = actor.IsSuperAdmin
                ? query.Where(product => product.OwnerAdminUserId == actor.Id || product.OwnerAdminUserId == null)
                : query.Where(product => product.OwnerAdminUserId == actor.Id);

            candidates = await query.ToListAsync(cancellationToken);
        }
        else
        {
            var ids = (request.ProductIds ?? [])
                .Where(id => !string.IsNullOrWhiteSpace(id))
                .Select(id => id.Trim())
                .Distinct(StringComparer.Ordinal)
                .Take(100)
                .ToArray();

            if (ids.Length == 0)
            {
                throw new ApiValidationException("Selecciona al menos un producto para renovar.");
            }

            candidates = await db.Products
                .Where(product => product.Store == store && ids.Contains(product.Id))
                .ToListAsync(cancellationToken);

            if (!actor.IsSuperAdmin && candidates.Any(product => product.OwnerAdminUserId != actor.Id))
            {
                throw new ApiForbiddenException("Solo puedes renovar tus propios anuncios.");
            }
        }

        var now = DateTime.UtcNow;
        var cutoff = now.Subtract(ProductResponse.RenewalCooldown);
        var renewed = new List<RenewedProductItemResponse>();
        var skipped = new List<SkippedRenewProductItemResponse>();

        foreach (var product in candidates)
        {
            if (!product.IsActive || product.ModeratedAt is not null)
            {
                skipped.Add(new SkippedRenewProductItemResponse(
                    product.Id,
                    product.Name,
                    product.ModeratedAt is not null
                        ? "Retirado por moderación."
                        : "El producto está oculto.",
                    null));
                continue;
            }

            var currentBumped = product.BumpedAt == default ? product.CreatedAt : product.BumpedAt;
            if (currentBumped > cutoff)
            {
                var nextAt = new DateTimeOffset(DateTime.SpecifyKind(currentBumped, DateTimeKind.Utc))
                    .Add(ProductResponse.RenewalCooldown);
                skipped.Add(new SkippedRenewProductItemResponse(
                    product.Id,
                    product.Name,
                    "Solo puedes renovar cada 24 horas.",
                    nextAt));
                continue;
            }

            product.BumpedAt = now;
            product.RenewCount += 1;

            var bumpedOffset = new DateTimeOffset(DateTime.SpecifyKind(now, DateTimeKind.Utc));
            renewed.Add(new RenewedProductItemResponse(
                product.Id,
                product.Name,
                bumpedOffset,
                bumpedOffset.Add(ProductResponse.RenewalCooldown),
                product.RenewCount));
        }

        if (renewed.Count > 0)
        {
            await db.SaveChangesAsync(cancellationToken);

            await audit.RecordAsync(
                AuditEntityTypes.Product,
                renewed.Count == 1 ? renewed[0].ProductId : $"batch:{renewed.Count}",
                AuditActions.Renew,
                new AuditChangeSet()
                    .Add("mode", null, mode)
                    .Add("renewedIds", null, renewed.Select(item => item.ProductId).ToArray())
                    .Build(),
                cancellationToken);
        }

        return new RenewProductsResponse(
            renewed,
            skipped,
            renewed.Count,
            skipped.Count);
    }

    private static (bool AllowAffiliates, string? CommissionType, decimal? CommissionValue) ValidateAffiliateConfig(
        bool allowAffiliates,
        string? rawType,
        decimal? rawValue,
        decimal? priceUsd,
        bool onSale,
        int? discountPercent)
    {
        if (!allowAffiliates)
        {
            return (false, null, null);
        }

        var commissionType = AffiliateCommissionTypes.Normalize(rawType);
        if (!AffiliateCommissionTypes.IsValid(commissionType))
        {
            throw new ApiValidationException(
                "Elige el tipo de comisión para afiliados: porcentaje ('percent') o monto fijo ('fixed_usd').");
        }

        if (rawValue is null or <= 0m)
        {
            throw new ApiValidationException("Indica una comisión mayor a cero para tus afiliados.");
        }

        var value = Math.Round(rawValue.Value, 2, MidpointRounding.AwayFromZero);

        if (commissionType == AffiliateCommissionTypes.Percent)
        {
            if (value < 1m || value > 90m)
            {
                throw new ApiValidationException(
                    "La comisión porcentual para afiliados debe estar entre 1% y 90%.");
            }
        }
        else
        {
            if (value > 100000m)
            {
                throw new ApiValidationException("La comisión fija excede el límite permitido.");
            }

            if (priceUsd is > 0m)
            {
                var effective = onSale && discountPercent is > 0
                    ? Math.Max(0.01m, Math.Round(priceUsd.Value * (100m - discountPercent.Value) / 100m, 2))
                    : priceUsd.Value;
                if (value >= effective)
                {
                    throw new ApiValidationException(
                        "La comisión fija en USD debe ser menor al precio de venta del producto.");
                }
            }
        }

        return (true, commissionType, value);
    }

    private static string? Recortar(string? value, int maximo = 500) =>
        value is null || value.Length <= maximo ? value : $"{value[..maximo]}…";

    private async Task<bool> IsOwnerHandleSuperAdminAsync(
        string? ownerHandle,
        string store,
        CancellationToken cancellationToken)
    {
        if (!StoreKeys.IsMarketplace(store))
        {
            return false;
        }

        var cleanHandle = SellerMappings.NormalizeHandleOrNull(ownerHandle);
        if (cleanHandle is null)
        {
            return false;
        }

        return await db.AdminUsers
            .AsNoTracking()
            .AnyAsync(
                admin => admin.IsActive
                    && admin.Role == UserRoles.Admin
                    && admin.Handle == cleanHandle,
                cancellationToken);
    }

    private async Task<PagedResponse<ProductResponse>> GetPageAsync(
        ProductQueryRequest request,
        bool admin,
        Guid? enforcedOwnerId,
        CancellationToken cancellationToken)
    {
        var store = StoreKeys.Resolve(request.Store);
        var sort = ProductSortModes.Resolve(request.Sort, store);
        var includeUnowned = !admin
            && await IsOwnerHandleSuperAdminAsync(request.OwnerHandle, store, cancellationToken);
        var specification = new ProductCatalogSpecification(
            request,
            admin,
            store,
            enforcedOwnerId,
            includeUnowned);
        var filteredQuery = ApplySearchTerms(
            SpecificationEvaluator.GetQuery(db.Products.AsNoTracking(), specification),
            request.Q);

        var totalItems = await filteredQuery.CountAsync(cancellationToken);
        var items = await ApplyOrdering(filteredQuery, sort)
            .Skip((request.Page - 1) * request.PageSize)
            .Take(request.PageSize)
            .ToListAsync(cancellationToken);

        var reputations = admin
            ? null
            : await LoadOwnerReputationsAsync(items, store, cancellationToken);

        return new PagedResponse<ProductResponse>(
            items.Select(p => ProductResponse.From(p, reputations)).ToArray(),
            request.Page,
            request.PageSize,
            totalItems,
            (int)Math.Ceiling(totalItems / (double)request.PageSize));
    }

    private async Task<IReadOnlyDictionary<Guid, SellerReputationSummaryResponse>?> LoadOwnerReputationsAsync(
        IReadOnlyCollection<Product> products,
        string store,
        CancellationToken cancellationToken)
    {
        if (!StoreKeys.IsMarketplace(store) || products.Count == 0)
        {
            return null;
        }

        var owners = products
            .Where(p => p.OwnerAdminUser is not null)
            .Select(p => p.OwnerAdminUser!)
            .ToArray();

        if (owners.Length == 0)
        {
            return null;
        }

        return await reviews.GetReputationMapAsync(owners, cancellationToken);
    }

    private static IQueryable<Product> ApplySearchTerms(
        IQueryable<Product> query,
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
            var pattern = $"%{EscapeLike(token)}%";
            query = query.Where(product =>
                EF.Functions.ILike(product.Name, pattern, "\\")
                || EF.Functions.ILike(product.Slug, pattern, "\\")
                || EF.Functions.ILike(product.Brand, pattern, "\\")
                || EF.Functions.ILike(product.Model, pattern, "\\")
                || EF.Functions.ILike(product.Subcategory, pattern, "\\")
                || EF.Functions.ILike(product.Specifications, pattern, "\\")
                || EF.Functions.ILike(product.Category.Name, pattern, "\\")
                || (product.OwnerAdminUser != null
                    && ((product.OwnerAdminUser.DisplayName != null
                            && EF.Functions.ILike(product.OwnerAdminUser.DisplayName, pattern, "\\"))
                        || (product.OwnerAdminUser.Handle != null
                            && EF.Functions.ILike(product.OwnerAdminUser.Handle, pattern, "\\")))));
        }

        return query;
    }

    private static string EscapeLike(string value) =>
        value.Replace("\\", "\\\\", StringComparison.Ordinal)
            .Replace("%", "\\%", StringComparison.Ordinal)
            .Replace("_", "\\_", StringComparison.Ordinal);

    private static IQueryable<Product> ApplyOrdering(
        IQueryable<Product> query,
        string sort) =>
        sort switch
        {
            ProductSortModes.PrecioAsc => query
                .OrderBy(product => product.PriceUsd == null || product.PriceUsd <= 0)
                .ThenBy(product =>
                    product.PriceUsd == null || product.PriceUsd <= 0
                        ? 0m
                        : (product.OnSale && product.DiscountPercent != null && product.DiscountPercent > 0
                            ? (Math.Round(product.PriceUsd.Value * (100m - product.DiscountPercent.Value) / 100m, 2) < 0.01m
                                ? 0.01m
                                : Math.Round(product.PriceUsd.Value * (100m - product.DiscountPercent.Value) / 100m, 2))
                            : product.PriceUsd.Value))
                .ThenBy(product => product.Name)
                .ThenBy(product => product.Id),
            ProductSortModes.PrecioDesc => query
                .OrderBy(product => product.PriceUsd == null || product.PriceUsd <= 0)
                .ThenByDescending(product =>
                    product.PriceUsd == null || product.PriceUsd <= 0
                        ? 0m
                        : (product.OnSale && product.DiscountPercent != null && product.DiscountPercent > 0
                            ? (Math.Round(product.PriceUsd.Value * (100m - product.DiscountPercent.Value) / 100m, 2) < 0.01m
                                ? 0.01m
                                : Math.Round(product.PriceUsd.Value * (100m - product.DiscountPercent.Value) / 100m, 2))
                            : product.PriceUsd.Value))
                .ThenBy(product => product.Name)
                .ThenBy(product => product.Id),
            ProductSortModes.Nuevos => query
                .OrderByDescending(product => product.CreatedAt)
                .ThenBy(product => product.Id),
            ProductSortModes.Recientes => query
                .OrderByDescending(product => product.BumpedAt)
                .ThenByDescending(product => product.Id),
            _ => query
                .OrderBy(product => product.TopRank)
                .ThenBy(product => product.Name)
                .ThenBy(product => product.Id)
        };

    private static IQueryable<Product> ApplyCursor(
        IQueryable<Product> query,
        string sort,
        ProductCursorToken cursor)
    {
        switch (sort)
        {
            case ProductSortModes.PrecioAsc:
                if (!cursor.IsUnpriced)
                {
                    return query.Where(product =>
                        product.PriceUsd == null
                        || product.PriceUsd <= 0
                        || (product.PriceUsd > 0
                            && ((product.OnSale && product.DiscountPercent != null && product.DiscountPercent > 0
                                    ? (Math.Round(product.PriceUsd.Value * (100m - product.DiscountPercent.Value) / 100m, 2) < 0.01m
                                        ? 0.01m
                                        : Math.Round(product.PriceUsd.Value * (100m - product.DiscountPercent.Value) / 100m, 2))
                                    : product.PriceUsd.Value) > cursor.EffectivePrice
                                || ((product.OnSale && product.DiscountPercent != null && product.DiscountPercent > 0
                                        ? (Math.Round(product.PriceUsd.Value * (100m - product.DiscountPercent.Value) / 100m, 2) < 0.01m
                                            ? 0.01m
                                            : Math.Round(product.PriceUsd.Value * (100m - product.DiscountPercent.Value) / 100m, 2))
                                        : product.PriceUsd.Value) == cursor.EffectivePrice
                                    && (string.Compare(product.Name, cursor.Name) > 0
                                        || (product.Name == cursor.Name
                                            && string.Compare(product.Id, cursor.Id) > 0))))));
                }

                return query.Where(product =>
                    (product.PriceUsd == null || product.PriceUsd <= 0)
                    && (string.Compare(product.Name, cursor.Name) > 0
                        || (product.Name == cursor.Name
                            && string.Compare(product.Id, cursor.Id) > 0)));

            case ProductSortModes.PrecioDesc:
                if (!cursor.IsUnpriced)
                {
                    return query.Where(product =>
                        product.PriceUsd == null
                        || product.PriceUsd <= 0
                        || (product.PriceUsd > 0
                            && ((product.OnSale && product.DiscountPercent != null && product.DiscountPercent > 0
                                    ? (Math.Round(product.PriceUsd.Value * (100m - product.DiscountPercent.Value) / 100m, 2) < 0.01m
                                        ? 0.01m
                                        : Math.Round(product.PriceUsd.Value * (100m - product.DiscountPercent.Value) / 100m, 2))
                                    : product.PriceUsd.Value) < cursor.EffectivePrice
                                || ((product.OnSale && product.DiscountPercent != null && product.DiscountPercent > 0
                                        ? (Math.Round(product.PriceUsd.Value * (100m - product.DiscountPercent.Value) / 100m, 2) < 0.01m
                                            ? 0.01m
                                            : Math.Round(product.PriceUsd.Value * (100m - product.DiscountPercent.Value) / 100m, 2))
                                        : product.PriceUsd.Value) == cursor.EffectivePrice
                                    && (string.Compare(product.Name, cursor.Name) > 0
                                        || (product.Name == cursor.Name
                                            && string.Compare(product.Id, cursor.Id) > 0))))));
                }

                return query.Where(product =>
                    (product.PriceUsd == null || product.PriceUsd <= 0)
                    && (string.Compare(product.Name, cursor.Name) > 0
                        || (product.Name == cursor.Name
                            && string.Compare(product.Id, cursor.Id) > 0)));

            case ProductSortModes.Nuevos:
                return query.Where(product =>
                    product.CreatedAt < cursor.CreatedAt
                    || (product.CreatedAt == cursor.CreatedAt
                        && string.Compare(product.Id, cursor.Id) > 0));

            case ProductSortModes.Recientes:
                var cursorBumped = cursor.BumpedAt ?? cursor.CreatedAt;
                return query.Where(product =>
                    product.BumpedAt < cursorBumped
                    || (product.BumpedAt == cursorBumped
                        && string.Compare(product.Id, cursor.Id) < 0));

            default:
                if (cursor.TopRank.HasValue)
                {
                    var rank = cursor.TopRank.Value;
                    return query.Where(product =>
                        product.TopRank == null
                        || product.TopRank > rank
                        || (product.TopRank == rank
                            && (string.Compare(product.Name, cursor.Name) > 0
                                || (product.Name == cursor.Name
                                    && string.Compare(product.Id, cursor.Id) > 0))));
                }

                return query.Where(product =>
                    product.TopRank == null
                    && (string.Compare(product.Name, cursor.Name) > 0
                        || (product.Name == cursor.Name
                            && string.Compare(product.Id, cursor.Id) > 0)));
        }
    }

    private static string EncodeCursor(string sort, Product product)
    {
        var isUnpriced = product.PriceUsd is null or <= 0;
        var effectivePrice = isUnpriced
            ? 0m
            : ProductPricing.GetEffectivePriceUsd(product) ?? 0m;
        var rawBumped = product.BumpedAt == default ? product.CreatedAt : product.BumpedAt;
        var token = new ProductCursorToken(
            sort,
            product.Id,
            product.TopRank,
            product.Name,
            effectivePrice,
            isUnpriced,
            DateTime.SpecifyKind(product.CreatedAt, DateTimeKind.Utc),
            DateTime.SpecifyKind(rawBumped, DateTimeKind.Utc));

        var bytes = JsonSerializer.SerializeToUtf8Bytes(token);
        return Base64Url.EncodeToString(bytes);
    }

    private static ProductCursorToken DecodeCursor(string encoded, string expectedSort)
    {
        try
        {
            var bytes = Base64Url.DecodeFromChars(encoded);
            var token = JsonSerializer.Deserialize<ProductCursorToken>(bytes);
            if (token is null
                || string.IsNullOrWhiteSpace(token.Id)
                || token.Name is null
                || token.Sort != expectedSort)
            {
                throw new ApiValidationException("El cursor de paginación no es válido.");
            }

            return token with
            {
                CreatedAt = DateTime.SpecifyKind(
                    token.CreatedAt.ToUniversalTime(),
                    DateTimeKind.Utc),
                BumpedAt = token.BumpedAt.HasValue
                    ? DateTime.SpecifyKind(token.BumpedAt.Value.ToUniversalTime(), DateTimeKind.Utc)
                    : null
            };
        }
        catch (Exception exception) when (exception is FormatException or JsonException or ArgumentException)
        {
            throw new ApiValidationException("El cursor de paginación no es válido.");
        }
    }

    private async Task<string> ResolveUniqueSlugAsync(
        string store,
        string? requestedSlug,
        string fallbackName,
        string? ownerHandle,
        string? excludeProductId,
        CancellationToken cancellationToken)
    {
        var baseSlug = NormalizeSlugBase(requestedSlug, fallbackName);
        var cleanHandle = NormalizeSlugToken(ownerHandle, maxLength: 40);

        var candidates = new List<string>(capacity: 11) { baseSlug };
        var preferredRoot = baseSlug;

        if (!string.IsNullOrEmpty(cleanHandle))
        {
            var withHandle = AppendSlugSuffix(baseSlug, cleanHandle);
            if (!string.Equals(withHandle, baseSlug, StringComparison.OrdinalIgnoreCase))
            {
                candidates.Add(withHandle);
                preferredRoot = withHandle;
            }
        }

        for (var i = 2; i <= 9; i++)
        {
            candidates.Add(AppendSlugSuffix(preferredRoot, i.ToString(CultureInfo.InvariantCulture)));
        }

        var takenQuery = db.Products
            .AsNoTracking()
            .Where(item => item.Store == store && candidates.Contains(item.Slug));
        if (!string.IsNullOrEmpty(excludeProductId))
        {
            takenQuery = takenQuery.Where(item => item.Id != excludeProductId);
        }

        var taken = new HashSet<string>(
            await takenQuery.Select(item => item.Slug).ToListAsync(cancellationToken),
            StringComparer.OrdinalIgnoreCase);

        foreach (var candidate in candidates)
        {
            if (!taken.Contains(candidate))
            {
                return candidate;
            }
        }

        for (var attempt = 0; attempt < 5; attempt++)
        {
            var suffix = Convert.ToHexString(RandomNumberGenerator.GetBytes(2)).ToLowerInvariant();
            var candidate = AppendSlugSuffix(preferredRoot, suffix);
            var exists = await db.Products.AsNoTracking().AnyAsync(
                item => item.Store == store
                    && item.Slug == candidate
                    && (excludeProductId == null || item.Id != excludeProductId),
                cancellationToken);
            if (!exists)
            {
                return candidate;
            }
        }

        var fallbackSuffix = Convert.ToHexString(RandomNumberGenerator.GetBytes(4)).ToLowerInvariant();
        return AppendSlugSuffix(preferredRoot, fallbackSuffix);
    }

    private async Task SaveProductWithSlugRetryAsync(
        Product product,
        string store,
        string? requestedSlug,
        string fallbackName,
        string? ownerHandle,
        string? excludeProductId,
        CancellationToken cancellationToken)
    {
        for (var attempt = 0; attempt < 3; attempt++)
        {
            try
            {
                await db.SaveChangesAsync(cancellationToken);
                return;
            }
            catch (DbUpdateException ex) when (attempt < 2 && IsSlugUniqueViolation(ex))
            {
                var baseSlug = NormalizeSlugBase(requestedSlug, fallbackName);
                var cleanHandle = NormalizeSlugToken(ownerHandle, maxLength: 40);
                var root = !string.IsNullOrEmpty(cleanHandle)
                    ? AppendSlugSuffix(baseSlug, cleanHandle)
                    : baseSlug;
                var randomSuffix = Convert.ToHexString(RandomNumberGenerator.GetBytes(2)).ToLowerInvariant();
                var candidate = AppendSlugSuffix(root, randomSuffix);

                // Re-verificar en BD si ese sufijo aleatorio está libre (por seguridad).
                var exists = await db.Products.AsNoTracking().AnyAsync(
                    item => item.Store == store
                        && item.Slug == candidate
                        && (excludeProductId == null || item.Id != excludeProductId),
                    cancellationToken);
                product.Slug = exists
                    ? AppendSlugSuffix(root, Convert.ToHexString(RandomNumberGenerator.GetBytes(4)).ToLowerInvariant())
                    : candidate;
            }
        }
    }

    private static bool IsSlugUniqueViolation(DbUpdateException exception)
    {
        if (exception.InnerException is not PostgresException pg
            || pg.SqlState != PostgresErrorCodes.UniqueViolation)
        {
            return false;
        }

        return string.IsNullOrEmpty(pg.ConstraintName)
            || pg.ConstraintName.Contains("slug", StringComparison.OrdinalIgnoreCase);
    }

    private static string NormalizeSlugBase(string? rawSlug, string fallbackName)
    {
        var fromSlug = NormalizeSlugToken(rawSlug, maxLength: 180);
        if (!string.IsNullOrEmpty(fromSlug))
        {
            return fromSlug;
        }

        var fromName = NormalizeSlugToken(fallbackName, maxLength: 180);
        return !string.IsNullOrEmpty(fromName) ? fromName : "producto";
    }

    private static string NormalizeSlugToken(string? input, int maxLength)
    {
        if (string.IsNullOrWhiteSpace(input))
        {
            return string.Empty;
        }

        var decomposed = input.Trim().Normalize(NormalizationForm.FormD);
        var builder = new StringBuilder(Math.Min(decomposed.Length, maxLength));
        var lastWasDash = true;

        foreach (var ch in decomposed)
        {
            if (CharUnicodeInfo.GetUnicodeCategory(ch) == UnicodeCategory.NonSpacingMark)
            {
                continue;
            }

            if (char.IsAsciiLetterOrDigit(ch))
            {
                builder.Append(char.ToLowerInvariant(ch));
                lastWasDash = false;
            }
            else if (!lastWasDash)
            {
                builder.Append('-');
                lastWasDash = true;
            }

            if (builder.Length >= maxLength)
            {
                break;
            }
        }

        return builder.ToString().Trim('-');
    }

    private static string AppendSlugSuffix(string root, string suffix, int maxLength = 180)
    {
        var cleanSuffix = suffix.Trim('-');
        if (string.IsNullOrEmpty(cleanSuffix))
        {
            return root.Length <= maxLength ? root : root[..maxLength].TrimEnd('-');
        }

        var maxRootLength = Math.Max(1, maxLength - cleanSuffix.Length - 1);
        var trimmedRoot = root.Length <= maxRootLength
            ? root
            : root[..maxRootLength].TrimEnd('-');
        if (string.IsNullOrEmpty(trimmedRoot))
        {
            trimmedRoot = "p";
        }

        return $"{trimmedRoot}-{cleanSuffix}";
    }

    private static string RequiredText(string value, string fieldName)
    {
        var trimmed = value.Trim();
        return trimmed.Length > 0
            ? trimmed
            : throw new ApiValidationException($"El campo {fieldName} no puede estar vacío.");
    }

    private static string ValidateImageReference(string value)
    {
        var trimmed = RequiredText(value, nameof(Product.PrimaryImage));
        if (trimmed.Length > 1000)
        {
            throw new ApiValidationException("La URL de la imagen del producto no puede superar los 1000 caracteres.");
        }

        if (trimmed.Any(char.IsWhiteSpace) || trimmed.Any(char.IsControl))
        {
            throw new ApiValidationException("La URL de la imagen no puede contener espacios ni saltos de línea.");
        }

        // Permite rutas relativas seguras del catálogo legacy (ej. /images/...) sin protocol-relative (//) ni traversal (..).
        if (trimmed.StartsWith("/", StringComparison.Ordinal))
        {
            if (trimmed.StartsWith("//", StringComparison.Ordinal) || trimmed.Contains("..", StringComparison.Ordinal))
            {
                throw new ApiValidationException("La ruta de imagen proporcionada no es válida.");
            }

            return trimmed;
        }

        if (!Uri.TryCreate(trimmed, UriKind.Absolute, out var uri)
            || (uri.Scheme != Uri.UriSchemeHttps && uri.Scheme != Uri.UriSchemeHttp)
            || string.IsNullOrWhiteSpace(uri.Host))
        {
            throw new ApiValidationException("La imagen del producto debe ser una URL válida (http:// o https://).");
        }

        return trimmed;
    }
}
