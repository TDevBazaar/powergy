using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using Powergy.Api.Data;
using Powergy.Api.Exceptions;
using Powergy.Api.Models;

namespace Powergy.Api.Auth;

public sealed record AuthenticatedActor(
    Guid Id,
    Guid SupabaseUserId,
    string Role,
    string? AllowedStore,
    string? Handle,
    string? DisplayName,
    string? WhatsAppPhone,
    bool IsActive,
    DateTime? SuspendedUntil,
    string? SuspensionReason)
{
    public bool IsSuperAdmin => Role == UserRoles.Admin;
    public bool IsSeller => Role == UserRoles.Seller;

    public bool HasCompleteProfile =>
        !string.IsNullOrWhiteSpace(DisplayName) && !string.IsNullOrWhiteSpace(WhatsAppPhone);

    public bool IsSuspendedNow =>
        !IsActive || (SuspendedUntil.HasValue && SuspendedUntil.Value > DateTime.UtcNow);

    public bool CanAccessStore(string store) =>
        IsSuperAdmin
        || string.Equals(AllowedStore, store, StringComparison.OrdinalIgnoreCase)
        || (IsSeller
            && StoreKeys.IsMarketplace(store)
            && (AllowedStore is null || StoreKeys.IsMarketplace(AllowedStore)));

    public void EnsureStoreAccess(string store)
    {
        if (!CanAccessStore(store))
        {
            throw new ApiForbiddenException(
                "Tu cuenta no tiene permisos para operar en esta tienda.");
        }
    }

    public void EnsureProfileComplete(string action = "realizar esta acción")
    {
        if (!HasCompleteProfile)
        {
            throw new ApiValidationException(
                $"Debes completar tu nombre y tu número de WhatsApp en tu perfil antes de {action}.");
        }
    }

    public void EnsureNotSuspended()
    {
        if (IsSuperAdmin || !IsSuspendedNow)
        {
            return;
        }

        if (!IsActive)
        {
            throw new ApiForbiddenException(
                string.IsNullOrWhiteSpace(SuspensionReason)
                    ? "Tu cuenta fue desactivada por un administrador."
                    : $"Tu cuenta fue desactivada por un administrador: {SuspensionReason}");
        }

        var untilText = SuspendedUntil!.Value.ToString("dd/MM/yyyy HH:mm 'UTC'");
        var detail = string.IsNullOrWhiteSpace(SuspensionReason)
            ? $"Tu cuenta está suspendida hasta el {untilText}."
            : $"Tu cuenta está suspendida hasta el {untilText}. Motivo: {SuspensionReason}";
        throw new ApiForbiddenException(detail);
    }
}

/// <summary>
/// Resuelve, una sola vez por petición, el actor autenticado (admin o seller)
/// a partir del identificador de Supabase del token.
/// </summary>
public interface ICurrentAdminAccessor
{
    Task<Guid?> GetAdminUserIdAsync(CancellationToken cancellationToken);
    Task<AuthenticatedActor?> GetActorAsync(CancellationToken cancellationToken);
    Task<AuthenticatedActor> GetRequiredActorAsync(CancellationToken cancellationToken);
}

public sealed class CurrentAdminAccessor(
    IHttpContextAccessor httpContextAccessor,
    PowergyDbContext db) : ICurrentAdminAccessor
{
    private bool _resolved;
    private AuthenticatedActor? _actor;

    public async Task<Guid?> GetAdminUserIdAsync(CancellationToken cancellationToken)
    {
        var actor = await GetActorAsync(cancellationToken);
        return actor?.Id;
    }

    public async Task<AuthenticatedActor?> GetActorAsync(CancellationToken cancellationToken)
    {
        if (_resolved)
        {
            return _actor;
        }

        var subject = httpContextAccessor.HttpContext?.User.FindFirstValue("sub");
        if (Guid.TryParse(subject, out var supabaseUserId))
        {
            _actor = await db.AdminUsers
                .AsNoTracking()
                .Where(admin => admin.SupabaseUserId == supabaseUserId
                    && admin.IsActive
                    && (admin.Role == UserRoles.Admin || admin.Role == UserRoles.Seller))
                .Select(admin => new AuthenticatedActor(
                    admin.Id,
                    admin.SupabaseUserId,
                    admin.Role,
                    admin.AllowedStore,
                    admin.Handle,
                    admin.DisplayName,
                    admin.WhatsAppPhone,
                    admin.IsActive,
                    admin.SuspendedUntil,
                    admin.SuspensionReason))
                .FirstOrDefaultAsync(cancellationToken);
        }

        _resolved = true;
        return _actor;
    }

    public async Task<AuthenticatedActor> GetRequiredActorAsync(CancellationToken cancellationToken)
    {
        var actor = await GetActorAsync(cancellationToken);
        if (actor is null)
        {
            throw new ApiForbiddenException("No tienes permisos activos para realizar esta acción.");
        }

        return actor;
    }
}
