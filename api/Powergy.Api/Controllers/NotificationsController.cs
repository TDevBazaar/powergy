using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Powergy.Api.Auth;
using Powergy.Api.Contracts;
using Powergy.Api.Services;

namespace Powergy.Api.Controllers;

/// <summary>Provides in-app notifications for sellers, affiliates and superadministrators.</summary>
[ApiController]
[Route("api/notifications")]
[Authorize(Policy = "SellerOrAdmin")]
[Produces("application/json")]
public sealed class NotificationsController(
    INotificationService notifications,
    ICurrentAdminAccessor actors) : ControllerBase
{
    [HttpGet]
    [ProducesResponseType(typeof(NotificationListResponse), StatusCodes.Status200OK)]
    public async Task<ActionResult<NotificationListResponse>> GetNotifications(
        [FromQuery] NotificationQueryRequest request,
        CancellationToken cancellationToken)
    {
        var actor = await actors.GetRequiredActorAsync(cancellationToken);
        return Ok(await notifications.GetForUserAsync(actor.Id, request, cancellationToken));
    }

    [HttpGet("unread-count")]
    [ProducesResponseType(typeof(UnreadNotificationCountResponse), StatusCodes.Status200OK)]
    public async Task<ActionResult<UnreadNotificationCountResponse>> GetUnreadCount(
        [FromQuery] string? store,
        CancellationToken cancellationToken)
    {
        var actor = await actors.GetRequiredActorAsync(cancellationToken);
        var count = await notifications.GetUnreadCountAsync(actor.Id, store, cancellationToken);
        return Ok(new UnreadNotificationCountResponse(count));
    }

    [HttpPost("{id:guid}/read")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> MarkRead(
        Guid id,
        CancellationToken cancellationToken)
    {
        var actor = await actors.GetRequiredActorAsync(cancellationToken);
        await notifications.MarkReadAsync(actor.Id, id, cancellationToken);
        return NoContent();
    }

    [HttpPost("read-all")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> MarkAllRead(
        [FromQuery] string? store,
        CancellationToken cancellationToken)
    {
        var actor = await actors.GetRequiredActorAsync(cancellationToken);
        await notifications.MarkAllReadAsync(actor.Id, store, cancellationToken);
        return NoContent();
    }
}
