using Microsoft.AspNetCore.Authorization;

namespace Powergy.Api.Auth;

public sealed class AdminRequirement(bool requireSuperAdmin = true) : IAuthorizationRequirement
{
    public bool RequireSuperAdmin { get; } = requireSuperAdmin;
}
