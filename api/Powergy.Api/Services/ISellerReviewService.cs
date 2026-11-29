using Powergy.Api.Contracts;
using Powergy.Api.Models;

namespace Powergy.Api.Services;

public interface ISellerReviewService
{
    Task<SellerReputationSummaryResponse> GetReputationAsync(
        AdminUser seller,
        CancellationToken cancellationToken);

    Task<IReadOnlyDictionary<Guid, SellerReputationSummaryResponse>> GetReputationMapAsync(
        IReadOnlyCollection<AdminUser> sellers,
        CancellationToken cancellationToken);

    Task<SellerReviewsPageResponse?> GetSellerReviewsAsync(
        string handle,
        string? store,
        Guid? viewerAdminUserId,
        int page,
        int pageSize,
        CancellationToken cancellationToken);

    Task<UpsertSellerReviewResponse> UpsertReviewAsync(
        string handle,
        UpsertSellerReviewRequest request,
        CancellationToken cancellationToken);

    Task<DeleteSellerReviewResponse> DeleteMyReviewAsync(
        string handle,
        CancellationToken cancellationToken);

    Task<DeleteSellerReviewResponse> DeleteReviewAsAdminAsync(
        Guid reviewId,
        CancellationToken cancellationToken);
}
