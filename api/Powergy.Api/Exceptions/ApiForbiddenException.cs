namespace Powergy.Api.Exceptions;

public sealed class ApiForbiddenException(string message) : Exception(message)
{
}
