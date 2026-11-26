using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Powergy.Api.Auth;
using Powergy.Api.Contracts;
using Powergy.Api.Services;

namespace Powergy.Api.Controllers;

/// <summary>Lists, reports and closes customer order requests for sellers and administrators.</summary>
[ApiController]
[Route("api/admin/orders")]
[Authorize(Policy = "SellerOrAdmin")]
[Produces("application/json")]
public sealed class AdminCustomerOrdersController(
    ICustomerOrderService orders,
    ICurrentAdminAccessor admins) : ControllerBase
{
    /// <summary>Returns a filtered page of order requests scoped to the caller.</summary>
    [HttpGet]
    [ProducesResponseType(typeof(PagedResponse<CustomerOrderListItemResponse>), StatusCodes.Status200OK)]
    public async Task<ActionResult<PagedResponse<CustomerOrderListItemResponse>>> GetOrders(
        [FromQuery] CustomerOrderQueryRequest request,
        CancellationToken cancellationToken)
    {
        return Ok(await orders.GetPageAsync(request, cancellationToken));
    }

    /// <summary>Returns request, closure, revenue and affiliate commission metrics for a period.</summary>
    [HttpGet("metrics")]
    [ProducesResponseType(typeof(CustomerOrderMetricsResponse), StatusCodes.Status200OK)]
    public async Task<ActionResult<CustomerOrderMetricsResponse>> GetMetrics(
        [FromQuery] CustomerOrderMetricsRequest request,
        CancellationToken cancellationToken)
    {
        return Ok(await orders.GetMetricsAsync(request, cancellationToken));
    }

    /// <summary>Returns an order request by its direct-link identifier.</summary>
    [HttpGet("{id:guid}")]
    [ProducesResponseType(typeof(CustomerOrderResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<CustomerOrderResponse>> GetOrder(
        Guid id,
        [FromQuery] string? store,
        CancellationToken cancellationToken)
    {
        var order = await orders.GetByIdAsync(id, store, cancellationToken);
        return order is null ? NotFound() : Ok(order);
    }

    /// <summary>Finalizes an order request (sold or cancelled) by the product owner or superadmin.</summary>
    [HttpPost("{id:guid}/close")]
    [ProducesResponseType(typeof(CustomerOrderResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<CustomerOrderResponse>> CloseOrder(
        Guid id,
        [FromQuery] string? store,
        [FromBody] CloseCustomerOrderRequest? request,
        CancellationToken cancellationToken)
    {
        var adminUserId = await admins.GetAdminUserIdAsync(cancellationToken);
        if (adminUserId is null)
        {
            return Unauthorized();
        }

        return Ok(await orders.CloseAsync(
            id,
            store,
            adminUserId.Value,
            request ?? new CloseCustomerOrderRequest(),
            cancellationToken));
    }
}
