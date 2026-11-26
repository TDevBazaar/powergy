using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Powergy.Api.Contracts;
using Powergy.Api.Extensions;
using Powergy.Api.Services;

namespace Powergy.Api.Controllers;

/// <summary>Reads and administers catalog products.</summary>
[ApiController]
[Route("api/products")]
[Produces("application/json")]
public sealed class ProductsController(IProductService products) : ControllerBase
{
    /// <summary>Returns a filtered page of active catalog products.</summary>
    [HttpGet]
    [ProducesResponseType(typeof(PagedResponse<ProductResponse>), StatusCodes.Status200OK)]
    public async Task<ActionResult<PagedResponse<ProductResponse>>> GetProducts(
        [FromQuery] ProductQueryRequest request,
        CancellationToken cancellationToken)
    {
        Response.SetPublicCatalogCache();
        var page = await products.GetPublicPageAsync(request, cancellationToken);
        return Ok(page);
    }

    /// <summary>Returns a cursor-paged batch of active catalog products for infinite scroll.</summary>
    [HttpGet("cursor")]
    [ProducesResponseType(typeof(CursorPagedResponse<ProductResponse>), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<CursorPagedResponse<ProductResponse>>> GetProductsByCursor(
        [FromQuery] ProductCursorQueryRequest request,
        CancellationToken cancellationToken)
    {
        Response.SetPublicCatalogCache();
        var batch = await products.GetPublicCursorPageAsync(request, cancellationToken);
        return Ok(batch);
    }

    /// <summary>Returns summary metadata (count and max price) for the active store catalog.</summary>
    [HttpGet("meta")]
    [ProducesResponseType(typeof(ProductCatalogMetaResponse), StatusCodes.Status200OK)]
    public async Task<ActionResult<ProductCatalogMetaResponse>> GetCatalogMeta(
        [FromQuery] string? store,
        CancellationToken cancellationToken)
    {
        Response.SetPublicCatalogCache();
        var meta = await products.GetCatalogMetaAsync(store, cancellationToken);
        return Ok(meta);
    }

    /// <summary>Returns active catalog products matching a comma-separated list of IDs.</summary>
    [HttpGet("batch")]
    [ProducesResponseType(typeof(IReadOnlyList<ProductResponse>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<ProductResponse>>> GetProductsByIds(
        [FromQuery] string? ids,
        [FromQuery] string? store,
        CancellationToken cancellationToken)
    {
        var list = string.IsNullOrWhiteSpace(ids)
            ? Array.Empty<string>()
            : ids.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);

        Response.SetPublicCatalogCache();
        var items = await products.GetByIdsAsync(list, store, cancellationToken);
        return Ok(items);
    }

    /// <summary>Returns an active catalog product by ID.</summary>
    [HttpGet("by-id/{id}")]
    [ProducesResponseType(typeof(ProductResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<ProductResponse>> GetProductById(
        string id,
        [FromQuery] string? store,
        CancellationToken cancellationToken)
    {
        var product = await products.GetByIdAsync(id, store, cancellationToken);
        if (product is null)
        {
            return NotFound();
        }

        Response.SetPublicCatalogCache();
        return Ok(product);
    }

    /// <summary>Returns an active catalog product by slug.</summary>
    [HttpGet("{slug}")]
    [ProducesResponseType(typeof(ProductResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<ProductResponse>> GetProduct(
        string slug,
        [FromQuery] string? store,
        CancellationToken cancellationToken)
    {
        var product = await products.GetBySlugAsync(slug, store, cancellationToken);
        if (product is null)
        {
            return NotFound();
        }

        Response.SetPublicCatalogCache();
        return Ok(product);
    }

    /// <summary>Returns a filtered page of products scoped to the authenticated seller or full store for admin.</summary>
    [HttpGet("admin")]
    [Authorize(Policy = "SellerOrAdmin")]
    [ProducesResponseType(typeof(PagedResponse<ProductResponse>), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<ActionResult<PagedResponse<ProductResponse>>> GetAllProducts(
        [FromQuery] ProductQueryRequest request,
        CancellationToken cancellationToken)
    {
        var page = await products.GetAdminPageAsync(request, cancellationToken);
        return Ok(page);
    }

    /// <summary>Creates a product owned by the signed-in seller or admin.</summary>
    [HttpPost]
    [Authorize(Policy = "SellerOrAdmin")]
    [ProducesResponseType(typeof(ProductResponse), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<ProductResponse>> CreateProduct(
        CreateProductRequest request,
        CancellationToken cancellationToken)
    {
        var product = await products.CreateAsync(request, cancellationToken);
        return CreatedAtAction(nameof(GetProduct), new { slug = product.Slug }, product);
    }

    /// <summary>Renews (bumps) selected or all eligible active listings once every 24 hours.</summary>
    [HttpPost("renew")]
    [Authorize(Policy = "SellerOrAdmin")]
    [ProducesResponseType(typeof(RenewProductsResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<ActionResult<RenewProductsResponse>> RenewProducts(
        RenewProductsRequest request,
        CancellationToken cancellationToken)
    {
        var result = await products.RenewAsync(request, cancellationToken);
        return Ok(result);
    }

    /// <summary>Replaces a product's editable catalog fields (verified ownership for sellers).</summary>
    [HttpPut("{id}")]
    [Authorize(Policy = "SellerOrAdmin")]
    [ProducesResponseType(typeof(ProductResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<ProductResponse>> UpdateProduct(
        string id,
        UpdateProductRequest request,
        CancellationToken cancellationToken)
    {
        var product = await products.UpdateAsync(id, request, cancellationToken);
        return Ok(product);
    }

    /// <summary>Deactivates a product without permanently deleting its record.</summary>
    [HttpDelete("{id}")]
    [Authorize(Policy = "SellerOrAdmin")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> DeactivateProduct(
        string id,
        [FromQuery] string? store,
        CancellationToken cancellationToken)
    {
        await products.DeactivateAsync(id, store, cancellationToken);
        return NoContent();
    }
}
