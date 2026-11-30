using Microsoft.EntityFrameworkCore;
using Powergy.Api.Data;

namespace Powergy.Api.Services;

/// <summary>
/// Elimina definitivamente de la base de datos los productos que llevan más de 25 días inactivos
/// (is_active = false y updated_at anterior al umbral). Las líneas de pedidos conservan su snapshot
/// histórico y las afiliaciones del producto se eliminan en cascada.
/// </summary>
public sealed class InactiveProductCleanupService(
    IServiceScopeFactory scopeFactory,
    ILogger<InactiveProductCleanupService> logger) : BackgroundService
{
    public const int InactiveRetentionDays = 25;
    private static readonly TimeSpan InitialDelay = TimeSpan.FromSeconds(20);
    private static readonly TimeSpan RunInterval = TimeSpan.FromHours(6);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        try
        {
            await Task.Delay(InitialDelay, stoppingToken);
        }
        catch (OperationCanceledException)
        {
            return;
        }

        await RunCleanupPassAsync(stoppingToken);

        using var timer = new PeriodicTimer(RunInterval);
        try
        {
            while (await timer.WaitForNextTickAsync(stoppingToken))
            {
                await RunCleanupPassAsync(stoppingToken);
            }
        }
        catch (OperationCanceledException)
        {
            // Apagado ordenado del host.
        }
    }

    private async Task RunCleanupPassAsync(CancellationToken cancellationToken)
    {
        try
        {
            await using var scope = scopeFactory.CreateAsyncScope();
            var db = scope.ServiceProvider.GetRequiredService<PowergyDbContext>();
            var cutoffUtc = DateTime.UtcNow.AddDays(-InactiveRetentionDays);

            var deleted = await db.Products
                .Where(product => !product.IsActive && product.UpdatedAt <= cutoffUtc)
                .ExecuteDeleteAsync(cancellationToken);

            if (deleted > 0)
            {
                logger.LogInformation(
                    "Purged {DeletedCount} inactive product(s) older than {RetentionDays} days (cutoff {CutoffUtc:O}).",
                    deleted,
                    InactiveRetentionDays,
                    cutoffUtc);
            }
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            // Cancelación durante el cierre de la aplicación.
        }
        catch (Exception exception)
        {
            logger.LogError(
                exception,
                "Failed to purge inactive products older than {RetentionDays} days.",
                InactiveRetentionDays);
        }
    }
}
