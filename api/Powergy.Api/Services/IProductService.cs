using Powergy.Api.Contracts;

namespace Powergy.Api.Services;

public interface IProductService
{
    Task<PagedResponse<ProductResponse>> GetPublicPageAsync(
        ProductQueryRequest request,
        CancellationToken cancellationToken);

    Task<CursorPagedResponse<ProductResponse>> GetPublicCursorPageAsync(
        ProductCursorQueryRequest request,
        CancellationToken cancellationToken);

    Task<ProductCatalogMetaResponse> GetCatalogMetaAsync(
        string? store,
        CancellationToken cancellationToken);

    Task<ProductResponse?> GetBySlugAsync(
        string slug,
        string? store,
        CancellationToken cancellationToken);

    Task<ProductResponse?> GetByIdAsync(
        string id,
        string? store,
        CancellationToken cancellationToken);

    Task<IReadOnlyList<ProductResponse>> GetByIdsAsync(
        IReadOnlyList<string> ids,
        string? store,
        CancellationToken cancellationToken);

    Task<PagedResponse<ProductResponse>> GetAdminPageAsync(
        ProductQueryRequest request,
        CancellationToken cancellationToken);

    Task<ProductResponse> CreateAsync(
        CreateProductRequest request,
        CancellationToken cancellationToken);

    Task<ProductResponse> UpdateAsync(
        string id,
        UpdateProductRequest request,
        CancellationToken cancellationToken);

    Task DeactivateAsync(string id, string? store, CancellationToken cancellationToken);

    Task<RenewProductsResponse> RenewAsync(
        RenewProductsRequest request,
        CancellationToken cancellationToken);
}
