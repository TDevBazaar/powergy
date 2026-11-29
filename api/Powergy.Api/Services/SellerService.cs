using Microsoft.EntityFrameworkCore;
using Npgsql;
using Powergy.Api.Contracts;
using Powergy.Api.Data;
using Powergy.Api.Exceptions;
using Powergy.Api.Models;

namespace Powergy.Api.Services;

public sealed class SellerService(
    PowergyDbContext db,
    IAuditLogService audit,
    ISellerReviewService reviews) : ISellerService
{
    public async Task<PublicSellerResponse?> GetPublicByCodeAsync(
        string code,
        CancellationToken cancellationToken)
    {
        var cleanCode = SellerMappings.NormalizeCodeOrNull(code);
        if (cleanCode is null || !SellerMappings.IsValidCode(cleanCode))
        {
            return null;
        }

        var seller = await db.AdminUsers
            .AsNoTracking()
            .FirstOrDefaultAsync(
                admin => admin.IsActive
                    && admin.Role == UserRoles.Admin
                    && admin.ReferralCode == cleanCode
                    && admin.WhatsAppPhone != null
                    && admin.WhatsAppPhone != "",
                cancellationToken);

        if (seller is null)
        {
            return null;
        }

        return new PublicSellerResponse(
            seller.ReferralCode!,
            SellerMappings.DisplayLabel(seller),
            seller.WhatsAppPhone!);
    }

    public async Task<PublicSellerProfileResponse?> GetPublicProfileByHandleAsync(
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
        var seller = await db.AdminUsers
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

        if (seller is null)
        {
            return null;
        }

        var includeUnowned = isMarketplace && seller.Role == UserRoles.Admin;

        var activeProductCount = await db.Products
            .AsNoTracking()
            .CountAsync(
                product => product.Store == resolvedStore
                    && (product.OwnerAdminUserId == seller.Id
                        || (includeUnowned && product.OwnerAdminUserId == null))
                    && product.IsActive
                    && product.Category.IsActive,
                cancellationToken);

        var affiliateEligibleCount = await db.Products
            .AsNoTracking()
            .CountAsync(
                product => product.Store == resolvedStore
                    && (product.OwnerAdminUserId == seller.Id
                        || (includeUnowned && product.OwnerAdminUserId == null))
                    && product.IsActive
                    && product.Category.IsActive
                    && product.AllowAffiliates,
                cancellationToken);

        var affiliatedShowcaseCount = await db.ProductAffiliations
            .AsNoTracking()
            .CountAsync(
                aff => aff.Store == resolvedStore
                    && aff.AffiliateUserId == seller.Id
                    && aff.Status == AffiliationStatuses.Active
                    && aff.Product.IsActive
                    && aff.Product.Category.IsActive
                    && aff.Product.AllowAffiliates
                    && (aff.Product.OwnerAdminUserId == null || aff.Product.OwnerAdminUser!.IsActive),
                cancellationToken);

        var reputation = await reviews.GetReputationAsync(seller, cancellationToken);

        return new PublicSellerProfileResponse(
            seller.Id,
            seller.Handle!,
            SellerMappings.DisplayLabel(seller),
            seller.AvatarUrl,
            seller.Bio,
            seller.WhatsAppPhone,
            AffiliateOrderRoutings.NormalizeOrDefault(seller.AffiliateOrderRouting),
            activeProductCount,
            affiliateEligibleCount,
            affiliatedShowcaseCount,
            new DateTimeOffset(DateTime.SpecifyKind(seller.CreatedAt, DateTimeKind.Utc)),
            reputation);
    }

    public async Task<IReadOnlyList<PublicSellerDirectoryItemResponse>> GetPublicDirectoryAsync(
        string? store,
        CancellationToken cancellationToken)
    {
        var resolvedStore = StoreKeys.Resolve(store ?? StoreKeys.Deve);
        var isMarketplace = StoreKeys.IsMarketplace(resolvedStore);
        var unownedActiveCount = isMarketplace
            ? await db.Products
                .AsNoTracking()
                .CountAsync(
                    product => product.Store == resolvedStore
                        && product.OwnerAdminUserId == null
                        && product.IsActive
                        && product.Category.IsActive,
                    cancellationToken)
            : 0;

        var unownedLastBumpedAt = unownedActiveCount > 0
            ? await db.Products
                .AsNoTracking()
                .Where(product => product.Store == resolvedStore
                    && product.OwnerAdminUserId == null
                    && product.IsActive
                    && product.Category.IsActive)
                .MaxAsync(product => (DateTime?)product.BumpedAt, cancellationToken)
            : null;

        var rows = await db.AdminUsers
            .AsNoTracking()
            .Where(admin => admin.IsActive
                && admin.Handle != null
                && (admin.Role == UserRoles.Admin
                    || admin.AllowedStore == resolvedStore
                    || (isMarketplace
                        && (admin.AllowedStore == StoreKeys.Deve
                            || admin.AllowedStore == StoreKeys.NovaModa
                            || admin.AllowedStore == null))))
            .Select(admin => new
            {
                Handle = admin.Handle!,
                admin.DisplayName,
                admin.Email,
                admin.AvatarUrl,
                IsAdmin = admin.Role == UserRoles.Admin,
                OwnedActiveCount = admin.OwnedProducts.Count(product =>
                    product.Store == resolvedStore
                    && product.IsActive
                    && product.Category.IsActive),
                LastBumpedAt = admin.OwnedProducts
                    .Where(product => product.Store == resolvedStore && product.IsActive && product.Category.IsActive)
                    .Max(product => (DateTime?)product.BumpedAt)
            })
            .ToListAsync(cancellationToken);

        return rows
            .Select(item =>
            {
                var totalActive = item.OwnedActiveCount + (item.IsAdmin ? unownedActiveCount : 0);
                var latestBump = item.IsAdmin && unownedLastBumpedAt.HasValue
                    && (!item.LastBumpedAt.HasValue || unownedLastBumpedAt.Value > item.LastBumpedAt.Value)
                    ? unownedLastBumpedAt
                    : item.LastBumpedAt;
                return new
                {
                    item.Handle,
                    item.DisplayName,
                    item.AvatarUrl,
                    ActiveProductCount = totalActive,
                    LastBumpedAt = latestBump
                };
            })
            .Where(item => item.ActiveProductCount > 0)
            .OrderByDescending(item => item.LastBumpedAt)
            .Take(200)
            .Select(item => new PublicSellerDirectoryItemResponse(
                item.Handle,
                !string.IsNullOrWhiteSpace(item.DisplayName)
                    ? item.DisplayName.Trim()
                    : $"@{item.Handle}",
                item.AvatarUrl,
                item.ActiveProductCount,
                item.LastBumpedAt is null
                    ? null
                    : new DateTimeOffset(DateTime.SpecifyKind(item.LastBumpedAt.Value, DateTimeKind.Utc))))
            .ToArray();
    }

    public async Task<AdminSellerProfileResponse> RegisterCurrentUserAsync(
        Guid supabaseUserId,
        string? email,
        string? displayName,
        string? avatarUrl,
        RegisterSellerRequest? request,
        CancellationToken cancellationToken)
    {
        var existing = await db.AdminUsers
            .FirstOrDefaultAsync(
                item => item.SupabaseUserId == supabaseUserId,
                cancellationToken);

        var requestedName = NormalizeDisplayName(request?.DisplayName) ?? NormalizeDisplayName(displayName);
        var requestedAvatar = NormalizeUrlOrNull(request?.AvatarUrl) ?? NormalizeUrlOrNull(avatarUrl);

        if (existing is not null)
        {
            if (!existing.IsActive)
            {
                throw new ApiForbiddenException(
                    string.IsNullOrWhiteSpace(existing.SuspensionReason)
                        ? "Tu cuenta fue desactivada por un administrador."
                        : $"Tu cuenta fue desactivada por un administrador: {existing.SuspensionReason}");
            }

            var updated = false;
            if (string.IsNullOrWhiteSpace(existing.Handle))
            {
                existing.Handle = await GenerateUniqueHandleAsync(
                    existing.ReferralCode ?? existing.DisplayName ?? requestedName ?? existing.Email ?? email,
                    cancellationToken);
                updated = true;
            }

            if (string.IsNullOrWhiteSpace(existing.DisplayName) && !string.IsNullOrWhiteSpace(requestedName))
            {
                existing.DisplayName = requestedName;
                updated = true;
            }

            if (string.IsNullOrWhiteSpace(existing.AvatarUrl) && !string.IsNullOrWhiteSpace(requestedAvatar))
            {
                existing.AvatarUrl = requestedAvatar;
                updated = true;
            }

            if (string.IsNullOrWhiteSpace(existing.Email) && !string.IsNullOrWhiteSpace(email))
            {
                existing.Email = email.Trim();
                updated = true;
            }

            if (updated)
            {
                await db.SaveChangesAsync(cancellationToken);
            }

            return ToAdminProfile(existing, await reviews.GetReputationAsync(existing, cancellationToken));
        }

        // Las cuentas auto-registradas vía Google operan únicamente en tiendas marketplace (deve / nova-moda).
        var requestedStore = StoreKeys.Resolve(request?.Store ?? StoreKeys.Deve);
        var allowedStore = StoreKeys.IsMarketplace(requestedStore)
            ? requestedStore
            : StoreKeys.Deve;
        var handle = await GenerateUniqueHandleAsync(requestedName ?? email, cancellationToken);
        var seller = new AdminUser
        {
            Id = Guid.NewGuid(),
            SupabaseUserId = supabaseUserId,
            Email = email?.Trim(),
            DisplayName = requestedName,
            Handle = handle,
            AvatarUrl = requestedAvatar,
            Role = UserRoles.Seller,
            AllowedStore = allowedStore,
            AffiliateOrderRouting = AffiliateOrderRoutings.Owner,
            IsActive = true,
            CreatedAt = DateTime.UtcNow
        };

        db.AdminUsers.Add(seller);
        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException exception) when (IsSupabaseUserConflict(exception))
        {
            db.ChangeTracker.Clear();
            var concurrent = await db.AdminUsers
                .AsNoTracking()
                .FirstOrDefaultAsync(
                    item => item.SupabaseUserId == supabaseUserId,
                    cancellationToken);
            if (concurrent is not null)
            {
                return ToAdminProfile(concurrent, await reviews.GetReputationAsync(concurrent, cancellationToken));
            }

            throw;
        }

        return ToAdminProfile(seller, await reviews.GetReputationAsync(seller, cancellationToken));
    }

    public async Task<AdminSellerProfileResponse> GetAdminProfileAsync(
        Guid adminUserId,
        CancellationToken cancellationToken)
    {
        var admin = await db.AdminUsers
            .FirstOrDefaultAsync(
                item => item.Id == adminUserId && item.IsActive,
                cancellationToken)
            ?? throw new ApiNotFoundException("No se encontró el perfil del usuario.");

        if (string.IsNullOrWhiteSpace(admin.Handle))
        {
            admin.Handle = await GenerateUniqueHandleAsync(
                admin.ReferralCode ?? admin.DisplayName ?? admin.Email,
                cancellationToken);
            await db.SaveChangesAsync(cancellationToken);
        }

        return ToAdminProfile(admin, await reviews.GetReputationAsync(admin, cancellationToken));
    }

    public async Task<AdminSellerProfileResponse> UpdateAdminProfileAsync(
        Guid adminUserId,
        UpdateAdminSellerProfileRequest request,
        CancellationToken cancellationToken)
    {
        var admin = await db.AdminUsers
            .FirstOrDefaultAsync(
                item => item.Id == adminUserId && item.IsActive,
                cancellationToken)
            ?? throw new ApiNotFoundException("No se encontró el perfil del usuario.");

        var displayName = NormalizeDisplayName(request.DisplayName);
        var referralCode = SellerMappings.NormalizeCodeOrNull(request.ReferralCode);
        var whatsAppPhone = NormalizeWhatsAppPhone(request.WhatsAppPhone);
        var bio = NormalizeBio(request.Bio);
        var avatarUrl = request.AvatarUrl is null
            ? admin.AvatarUrl
            : NormalizeUrlOrNull(request.AvatarUrl, throwOnInvalid: true);

        if (displayName is not null && displayName.Length < 2)
        {
            throw new ApiValidationException("El nombre visible debe tener al menos 2 caracteres.");
        }

        if (admin.Role != UserRoles.Admin)
        {
            if (string.IsNullOrWhiteSpace(displayName))
            {
                throw new ApiValidationException("Ingresa tu nombre visible o nombre de tienda (mínimo 2 caracteres).");
            }

            if (string.IsNullOrWhiteSpace(whatsAppPhone))
            {
                throw new ApiValidationException("Tu número de WhatsApp es obligatorio para comprar y vender.");
            }
        }

        var handle = request.Handle is not null
            ? SellerMappings.NormalizeHandleOrNull(request.Handle)
            : admin.Handle;

        if (string.IsNullOrWhiteSpace(handle))
        {
            handle = await GenerateUniqueHandleAsync(
                referralCode ?? displayName ?? admin.Email,
                cancellationToken);
        }
        else if (!SellerMappings.IsValidHandle(handle))
        {
            throw new ApiValidationException(
                "El @usuario debe tener entre 3 y 50 caracteres (letras minúsculas, números, guion o guion bajo, sin doble guion).");
        }

        var routing = string.IsNullOrWhiteSpace(request.AffiliateOrderRouting)
            ? AffiliateOrderRoutings.NormalizeOrDefault(admin.AffiliateOrderRouting)
            : request.AffiliateOrderRouting.Trim().ToLowerInvariant();
        if (!AffiliateOrderRoutings.IsValid(routing))
        {
            throw new ApiValidationException(
                "El enrutamiento de WhatsApp para afiliados debe ser 'owner' o 'affiliate'.");
        }

        if (admin.Role != UserRoles.Admin)
        {
            // Los sellers no usan el código legacy global de administrador; usan su @handle público.
            referralCode = admin.ReferralCode;
        }
        else
        {
            if (referralCode is not null && !SellerMappings.IsValidCode(referralCode))
            {
                throw new ApiValidationException(
                    "El código de enlace debe tener entre 2 y 40 caracteres (letras minúsculas, números, guion o guion bajo, empezando por letra o número).");
            }

            if (referralCode is not null && whatsAppPhone is null)
            {
                throw new ApiValidationException(
                    "Ingresa tu número de WhatsApp para activar tu enlace personalizado.");
            }
        }

        if (referralCode is not null
            && await db.AdminUsers.AnyAsync(
                other => other.Id != adminUserId && other.ReferralCode == referralCode,
                cancellationToken))
        {
            throw new ApiConflictException(
                "Ese código de enlace ya está en uso por otro administrador.");
        }

        if (await db.AdminUsers.AnyAsync(
                other => other.Id != adminUserId && other.Handle == handle,
                cancellationToken))
        {
            throw new ApiConflictException(
                "Ese @usuario ya está ocupado. Prueba con otro.");
        }

        var anterior = new
        {
            admin.DisplayName,
            admin.ReferralCode,
            admin.Handle,
            admin.Bio,
            admin.AvatarUrl,
            admin.WhatsAppPhone,
            admin.AffiliateOrderRouting
        };

        admin.DisplayName = displayName;
        admin.ReferralCode = referralCode;
        admin.Handle = handle;
        admin.Bio = bio;
        admin.AvatarUrl = avatarUrl;
        admin.WhatsAppPhone = whatsAppPhone;
        admin.AffiliateOrderRouting = routing;

        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException exception)
            when (IsReferralCodeConflict(exception))
        {
            throw new ApiConflictException(
                "Ese código de enlace ya está en uso por otro administrador.");
        }
        catch (DbUpdateException exception)
            when (IsHandleConflict(exception))
        {
            throw new ApiConflictException(
                "Ese @usuario ya está ocupado. Prueba con otro.");
        }

        var cambios = new AuditChangeSet()
            .Add("displayName", anterior.DisplayName, admin.DisplayName)
            .Add("referralCode", anterior.ReferralCode, admin.ReferralCode)
            .Add("handle", anterior.Handle, admin.Handle)
            .Add("bio", anterior.Bio, admin.Bio)
            .Add("whatsappPhone", anterior.WhatsAppPhone, admin.WhatsAppPhone)
            .Add("affiliateOrderRouting", anterior.AffiliateOrderRouting, admin.AffiliateOrderRouting)
            .Build();

        if (cambios.Count > 0)
        {
            await audit.RecordAsync(
                AuditEntityTypes.AdminProfile,
                admin.Id.ToString(),
                AuditActions.Update,
                cambios,
                cancellationToken);
        }

        return ToAdminProfile(admin, await reviews.GetReputationAsync(admin, cancellationToken));
    }

    private async Task<string> GenerateUniqueHandleAsync(
        string? seed,
        CancellationToken cancellationToken)
    {
        var raw = seed;
        if (!string.IsNullOrWhiteSpace(raw) && raw.Contains('@'))
        {
            raw = raw[..raw.IndexOf('@')];
        }

        var baseSlug = SellerMappings.SlugifyHandle(raw);
        var candidate = baseSlug;
        for (var attempt = 1; attempt <= 20; attempt++)
        {
            var exists = await db.AdminUsers
                .AsNoTracking()
                .AnyAsync(user => user.Handle == candidate, cancellationToken);
            if (!exists)
            {
                return candidate;
            }

            var suffix = attempt <= 5
                ? (attempt + 1).ToString()
                : Guid.NewGuid().ToString("N")[..4];
            var maxBase = Math.Min(baseSlug.Length, 44);
            candidate = $"{baseSlug[..maxBase].TrimEnd('-')}-{suffix}";
        }

        return $"vendedor-{Guid.NewGuid().ToString("N")[..8]}";
    }

    private static string? NormalizeDisplayName(string? raw)
    {
        var clean = raw?.Trim();
        if (string.IsNullOrEmpty(clean))
        {
            return null;
        }

        if (clean.Length > 100)
        {
            throw new ApiValidationException("El nombre visible no puede superar los 100 caracteres.");
        }

        return clean;
    }

    private static string? NormalizeBio(string? raw)
    {
        var clean = raw?.Trim();
        if (string.IsNullOrEmpty(clean))
        {
            return null;
        }

        if (clean.Length > 400)
        {
            throw new ApiValidationException("La descripción del perfil no puede superar los 400 caracteres.");
        }

        return clean;
    }

    private static string? NormalizeUrlOrNull(string? raw, bool throwOnInvalid = false)
    {
        var clean = raw?.Trim();
        if (string.IsNullOrEmpty(clean))
        {
            return null;
        }

        if (clean.Length > 1000)
        {
            throw new ApiValidationException("La URL de la imagen de perfil es demasiado larga.");
        }

        if (clean.Any(char.IsWhiteSpace) || clean.Any(char.IsControl))
        {
            if (throwOnInvalid)
            {
                throw new ApiValidationException("La URL de la foto de perfil no es válida.");
            }

            return null;
        }

        if (Uri.TryCreate(clean, UriKind.Absolute, out var uri)
            && (uri.Scheme == Uri.UriSchemeHttps || uri.Scheme == Uri.UriSchemeHttp)
            && !string.IsNullOrWhiteSpace(uri.Host))
        {
            return clean;
        }

        if (throwOnInvalid)
        {
            throw new ApiValidationException("La foto de perfil debe ser una URL válida (http:// o https://).");
        }

        return null;
    }

    private static string? NormalizeWhatsAppPhone(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw))
        {
            return null;
        }

        var digits = new string(raw.Where(char.IsAsciiDigit).ToArray());
        var hasInvalidChars = raw.Any(ch =>
            !char.IsAsciiDigit(ch)
            && !char.IsWhiteSpace(ch)
            && ch is not ('+' or '-' or '(' or ')' or '.'));

        if (hasInvalidChars || digits.Length is < 7 or > 15)
        {
            throw new ApiValidationException(
                "Ingresa un número de WhatsApp válido (7 a 15 dígitos incluyendo código de país, p. ej. 5359749037).");
        }

        return digits;
    }

    private static AdminSellerProfileResponse ToAdminProfile(
        AdminUser admin,
        SellerReputationSummaryResponse? reputation = null)
    {
        var suspendedUntil = admin.SuspendedUntil is null
            ? (DateTimeOffset?)null
            : new DateTimeOffset(DateTime.SpecifyKind(admin.SuspendedUntil.Value, DateTimeKind.Utc));
        var isSuspended = !admin.IsActive
            || (admin.SuspendedUntil.HasValue && admin.SuspendedUntil.Value > DateTime.UtcNow);

        return new AdminSellerProfileResponse(
            admin.Id,
            admin.Email,
            admin.DisplayName,
            admin.ReferralCode,
            admin.WhatsAppPhone,
            admin.Role,
            admin.AllowedStore,
            admin.Handle,
            admin.AvatarUrl,
            admin.Bio,
            AffiliateOrderRoutings.NormalizeOrDefault(admin.AffiliateOrderRouting),
            admin.WarningCount,
            suspendedUntil,
            admin.SuspensionReason,
            isSuspended,
            admin.SupabaseUserId,
            reputation);
    }

    private static bool IsReferralCodeConflict(DbUpdateException exception) =>
        exception.InnerException is PostgresException
        {
            SqlState: PostgresErrorCodes.UniqueViolation,
            ConstraintName: "IX_admin_users_referral_code"
        };

    private static bool IsHandleConflict(DbUpdateException exception) =>
        exception.InnerException is PostgresException
        {
            SqlState: PostgresErrorCodes.UniqueViolation,
            ConstraintName: "IX_admin_users_handle"
        };

    private static bool IsSupabaseUserConflict(DbUpdateException exception) =>
        exception.InnerException is PostgresException
        {
            SqlState: PostgresErrorCodes.UniqueViolation,
            ConstraintName: "IX_admin_users_supabase_user_id"
        };
}
