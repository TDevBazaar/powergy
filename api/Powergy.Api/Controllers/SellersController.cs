using System.Security.Claims;
using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Powergy.Api.Contracts;
using Powergy.Api.Services;

namespace Powergy.Api.Controllers;

/// <summary>Exposes public seller profiles, directory, legacy referral routing, and Google seller onboarding.</summary>
[ApiController]
[Route("api/sellers")]
[Produces("application/json")]
public sealed class SellersController(ISellerService sellers) : ControllerBase
{
    /// <summary>Auto-registers or fetches the signed-in Supabase user (Google OAuth) as a Deve seller.</summary>
    [HttpPost("me/register")]
    [Authorize]
    [ProducesResponseType(typeof(AdminSellerProfileResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<ActionResult<AdminSellerProfileResponse>> RegisterCurrentSeller(
        [FromBody] RegisterSellerRequest? request,
        CancellationToken cancellationToken)
    {
        var subject = User.FindFirstValue("sub");
        if (!Guid.TryParse(subject, out var supabaseUserId))
        {
            return Unauthorized();
        }

        var email = User.FindFirstValue("email");
        var (metaName, metaAvatar) = ExtractSupabaseUserMetadata(User);

        var profile = await sellers.RegisterCurrentUserAsync(
            supabaseUserId,
            email,
            metaName,
            metaAvatar,
            request,
            cancellationToken);
        return Ok(profile);
    }

    /// <summary>Returns active sellers with public profiles for storefront discovery and sitemap.</summary>
    [HttpGet("public")]
    [ProducesResponseType(typeof(IReadOnlyList<PublicSellerDirectoryItemResponse>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<PublicSellerDirectoryItemResponse>>> GetPublicDirectory(
        [FromQuery] string? store,
        CancellationToken cancellationToken)
    {
        Response.Headers.CacheControl = "public, max-age=120";
        return Ok(await sellers.GetPublicDirectoryAsync(store, cancellationToken));
    }

    /// <summary>Returns the public marketplace profile of a seller by @handle.</summary>
    [HttpGet("public/{handle}")]
    [ProducesResponseType(typeof(PublicSellerProfileResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<PublicSellerProfileResponse>> GetPublicByHandle(
        string handle,
        [FromQuery] string? store,
        CancellationToken cancellationToken)
    {
        Response.Headers.CacheControl = "no-store";
        var profile = await sellers.GetPublicProfileByHandleAsync(handle, store, cancellationToken);
        return profile is null ? NotFound() : Ok(profile);
    }

    /// <summary>Returns the WhatsApp routing data for an active legacy referral code.</summary>
    [HttpGet("{code}")]
    [ProducesResponseType(typeof(PublicSellerResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<PublicSellerResponse>> GetByCode(
        string code,
        CancellationToken cancellationToken)
    {
        Response.Headers.CacheControl = "no-store";
        var seller = await sellers.GetPublicByCodeAsync(code, cancellationToken);
        return seller is null ? NotFound() : Ok(seller);
    }

    private static (string? DisplayName, string? AvatarUrl) ExtractSupabaseUserMetadata(ClaimsPrincipal principal)
    {
        var raw = principal.FindFirstValue("user_metadata");
        if (string.IsNullOrWhiteSpace(raw))
        {
            return (null, null);
        }

        try
        {
            using var doc = JsonDocument.Parse(raw);
            var root = doc.RootElement;
            string? name = TryReadString(root, "full_name") ?? TryReadString(root, "name");
            string? avatar = TryReadString(root, "avatar_url") ?? TryReadString(root, "picture");
            return (name, avatar);
        }
        catch (JsonException)
        {
            return (null, null);
        }
    }

    private static string? TryReadString(JsonElement element, string property) =>
        element.ValueKind == JsonValueKind.Object
        && element.TryGetProperty(property, out var value)
        && value.ValueKind == JsonValueKind.String
            ? value.GetString()
            : null;
}
