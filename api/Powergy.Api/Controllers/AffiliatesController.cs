using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Powergy.Api.Auth;
using Powergy.Api.Contracts;
using Powergy.Api.Services;

namespace Powergy.Api.Controllers;

/// <summary>Manages per-product affiliate subscriptions and public affiliate showcases.</summary>
[ApiController]
[Route("api/affiliates")]
[Produces("application/json")]
public sealed class AffiliatesController(
    IAffiliateService affiliates,
    ICurrentAdminAccessor actors) : ControllerBase
{
    /// <summary>Affiliates the signed-in user to selected products or all eligible products of a seller.</summary>
    [HttpPost("subscribe")]
    [Authorize(Policy = "SellerOrAdmin")]
    [ProducesResponseType(typeof(SubscribeAffiliateResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<ActionResult<SubscribeAffiliateResponse>> Subscribe(
        SubscribeAffiliateRequest request,
        CancellationToken cancellationToken)
    {
        var actor = await actors.GetRequiredActorAsync(cancellationToken);
        return Ok(await affiliates.SubscribeAsync(actor, request, cancellationToken));
    }

    /// <summary>Removes an affiliate subscription for a product.</summary>
    [HttpDelete("{productId}")]
    [Authorize(Policy = "SellerOrAdmin")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Unsubscribe(
        string productId,
        [FromQuery] string? store,
        CancellationToken cancellationToken)
    {
        var actor = await actors.GetRequiredActorAsync(cancellationToken);
        await affiliates.UnsubscribeAsync(actor, productId, store, cancellationToken);
        return NoContent();
    }

    /// <summary>Returns all active affiliations of the signed-in user.</summary>
    [HttpGet("mine")]
    [Authorize(Policy = "SellerOrAdmin")]
    [ProducesResponseType(typeof(IReadOnlyList<MyAffiliationItemResponse>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<MyAffiliationItemResponse>>> GetMine(
        [FromQuery] string? store,
        CancellationToken cancellationToken)
    {
        var actor = await actors.GetRequiredActorAsync(cancellationToken);
        return Ok(await affiliates.GetMineAsync(actor, store, cancellationToken));
    }

    /// <summary>Returns only the product IDs to which the signed-in user is actively affiliated.</summary>
    [HttpGet("my-ids")]
    [Authorize(Policy = "SellerOrAdmin")]
    [ProducesResponseType(typeof(IReadOnlyList<string>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<string>>> GetMyIds(
        [FromQuery] string? store,
        CancellationToken cancellationToken)
    {
        var actor = await actors.GetRequiredActorAsync(cancellationToken);
        return Ok(await affiliates.GetMyProductIdsAsync(actor, store, cancellationToken));
    }

    /// <summary>Returns the public affiliate showcase for a handle.</summary>
    [HttpGet("public/{handle}")]
    [ProducesResponseType(typeof(PublicAffiliateShowcaseResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<PublicAffiliateShowcaseResponse>> GetPublicShowcase(
        string handle,
        [FromQuery] string? store,
        CancellationToken cancellationToken)
    {
        Response.Headers.CacheControl = "no-store";
        var showcase = await affiliates.GetPublicShowcaseByHandleAsync(handle, store, cancellationToken);
        return showcase is null ? NotFound() : Ok(showcase);
    }
}
