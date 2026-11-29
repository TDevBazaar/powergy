using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Powergy.Api.Auth;
using Powergy.Api.Contracts;
using Powergy.Api.Services;

namespace Powergy.Api.Controllers;

/// <summary>Public account reputation, ratings, and verified buyer reviews for marketplace sellers.</summary>
[ApiController]
[Route("api/sellers")]
[Produces("application/json")]
public sealed class SellerReviewsController(
    ISellerReviewService reviews,
    ICurrentAdminAccessor admins) : ControllerBase
{
    /// <summary>Returns reputation, fidelity score, star breakdown, and paginated reviews for a seller @handle.</summary>
    [HttpGet("public/{handle}/reviews")]
    [ProducesResponseType(typeof(SellerReviewsPageResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<SellerReviewsPageResponse>> GetSellerReviews(
        string handle,
        [FromQuery] string? store,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 10,
        CancellationToken cancellationToken = default)
    {
        Response.Headers.CacheControl = "no-store";
        Guid? viewerAdminUserId = null;
        if (User.Identity?.IsAuthenticated == true)
        {
            viewerAdminUserId = await admins.GetAdminUserIdAsync(cancellationToken);
        }

        var result = await reviews.GetSellerReviewsAsync(
            handle,
            store,
            viewerAdminUserId,
            page,
            pageSize,
            cancellationToken);

        return result is null ? NotFound() : Ok(result);
    }

    /// <summary>Creates or updates the signed-in user's 1-5 star review for a seller account.</summary>
    [HttpPost("public/{handle}/reviews")]
    [Authorize(Policy = "SellerOrAdmin")]
    [ProducesResponseType(typeof(UpsertSellerReviewResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<UpsertSellerReviewResponse>> UpsertSellerReview(
        string handle,
        [FromBody] UpsertSellerReviewRequest request,
        CancellationToken cancellationToken)
    {
        var response = await reviews.UpsertReviewAsync(handle, request, cancellationToken);
        return Ok(response);
    }

    /// <summary>Deletes the signed-in user's own review for a seller account.</summary>
    [HttpDelete("public/{handle}/reviews/me")]
    [Authorize(Policy = "SellerOrAdmin")]
    [ProducesResponseType(typeof(DeleteSellerReviewResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<DeleteSellerReviewResponse>> DeleteMyReview(
        string handle,
        CancellationToken cancellationToken)
    {
        var response = await reviews.DeleteMyReviewAsync(handle, cancellationToken);
        return Ok(response);
    }

    /// <summary>Superadmin moderation: removes an abusive review.</summary>
    [HttpDelete("reviews/{reviewId:guid}")]
    [Authorize(Policy = "AdminOnly")]
    [ProducesResponseType(typeof(DeleteSellerReviewResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<DeleteSellerReviewResponse>> DeleteReviewAsAdmin(
        Guid reviewId,
        CancellationToken cancellationToken)
    {
        var response = await reviews.DeleteReviewAsAdminAsync(reviewId, cancellationToken);
        return Ok(response);
    }
}
