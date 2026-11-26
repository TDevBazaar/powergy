using Powergy.Api.Contracts;

namespace Powergy.Api.Services;

public interface ISellerService
{
    Task<PublicSellerResponse?> GetPublicByCodeAsync(
        string code,
        CancellationToken cancellationToken);

    Task<PublicSellerProfileResponse?> GetPublicProfileByHandleAsync(
        string handle,
        string? store,
        CancellationToken cancellationToken);

    Task<IReadOnlyList<PublicSellerDirectoryItemResponse>> GetPublicDirectoryAsync(
        string? store,
        CancellationToken cancellationToken);

    Task<AdminSellerProfileResponse> RegisterCurrentUserAsync(
        Guid supabaseUserId,
        string? email,
        string? displayName,
        string? avatarUrl,
        RegisterSellerRequest? request,
        CancellationToken cancellationToken);

    Task<AdminSellerProfileResponse> GetAdminProfileAsync(
        Guid adminUserId,
        CancellationToken cancellationToken);

    Task<AdminSellerProfileResponse> UpdateAdminProfileAsync(
        Guid adminUserId,
        UpdateAdminSellerProfileRequest request,
        CancellationToken cancellationToken);
}
