using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Powergy.Api.Auth;
using Powergy.Api.Contracts;
using Powergy.Api.Services;

namespace Powergy.Api.Controllers;

/// <summary>Superadmin moderation endpoints for reviewing latest seller listings and sanctioning sellers.</summary>
[ApiController]
[Route("api/admin/moderation")]
[Authorize(Policy = "AdminOnly")]
[Produces("application/json")]
public sealed class AdminModerationController(
    IModerationService moderation,
    ICurrentAdminAccessor actors) : ControllerBase
{
    [HttpGet("recent-products")]
    [ProducesResponseType(typeof(PagedResponse<ModerationProductItemResponse>), StatusCodes.Status200OK)]
    public async Task<ActionResult<PagedResponse<ModerationProductItemResponse>>> GetRecentProducts(
        [FromQuery] ModerationRecentProductsQueryRequest request,
        CancellationToken cancellationToken)
    {
        return Ok(await moderation.GetRecentProductsAsync(request, cancellationToken));
    }

    [HttpPost("products/{productId}/hide")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> HideProduct(
        string productId,
        HideProductModerationRequest request,
        CancellationToken cancellationToken)
    {
        var actor = await actors.GetRequiredActorAsync(cancellationToken);
        await moderation.HideProductAsync(productId, request, actor.Id, cancellationToken);
        return NoContent();
    }

    [HttpPost("products/{productId}/restore")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> RestoreProduct(
        string productId,
        [FromQuery] string? store,
        CancellationToken cancellationToken)
    {
        var actor = await actors.GetRequiredActorAsync(cancellationToken);
        await moderation.RestoreProductAsync(productId, store, actor.Id, cancellationToken);
        return NoContent();
    }

    [HttpGet("sellers")]
    [ProducesResponseType(typeof(PagedResponse<ModerationSellerItemResponse>), StatusCodes.Status200OK)]
    public async Task<ActionResult<PagedResponse<ModerationSellerItemResponse>>> GetSellers(
        [FromQuery] ModerationSellersQueryRequest request,
        CancellationToken cancellationToken)
    {
        return Ok(await moderation.GetSellersAsync(request, cancellationToken));
    }

    [HttpPost("sellers/{sellerId:guid}/action")]
    [ProducesResponseType(typeof(ModerationSellerItemResponse), StatusCodes.Status200OK)]
    public async Task<ActionResult<ModerationSellerItemResponse>> ApplySellerAction(
        Guid sellerId,
        SellerModerationActionRequest request,
        CancellationToken cancellationToken)
    {
        var actor = await actors.GetRequiredActorAsync(cancellationToken);
        return Ok(await moderation.ApplySellerActionAsync(sellerId, request, actor.Id, cancellationToken));
    }
}
