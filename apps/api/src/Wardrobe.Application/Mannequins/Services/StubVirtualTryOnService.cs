using Microsoft.EntityFrameworkCore;
using Wardrobe.Application.Common.Interfaces;
using Wardrobe.Application.Mannequins.Models;

namespace Wardrobe.Application.Mannequins.Services;

public class StubVirtualTryOnService : IVirtualTryOnService
{
    private readonly IWardrobeDbContext _dbContext;

    public StubVirtualTryOnService(IWardrobeDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    public async Task<VirtualTryOnResponse> GenerateTryOnAsync(
        Guid userId,
        VirtualTryOnRequest request,
        CancellationToken cancellationToken = default)
    {
        var mannequinExists = await _dbContext.Mannequins
            .AsNoTracking()
            .AnyAsync(m => m.Id == request.MannequinId && m.UserId == userId, cancellationToken);

        if (!mannequinExists)
        {
            throw new KeyNotFoundException($"Mannequin {request.MannequinId} not found.");
        }

        List<Guid> resolvedItemIds;
        if (request.OutfitId.HasValue)
        {
            resolvedItemIds = await _dbContext.OutfitItems
                .AsNoTracking()
                .Where(oi => oi.OutfitId == request.OutfitId.Value && oi.Outfit!.UserId == userId)
                .OrderBy(oi => oi.Position)
                .Select(oi => oi.ItemId)
                .ToListAsync(cancellationToken);

            if (resolvedItemIds.Count == 0)
            {
                throw new KeyNotFoundException($"Outfit {request.OutfitId.Value} not found.");
            }
        }
        else if (request.ItemIds is { Count: > 0 })
        {
            var distinctIds = request.ItemIds.Distinct().ToList();
            resolvedItemIds = await _dbContext.Items
                .AsNoTracking()
                .Where(i => i.UserId == userId && distinctIds.Contains(i.Id))
                .Select(i => i.Id)
                .ToListAsync(cancellationToken);

            if (resolvedItemIds.Count == 0)
            {
                throw new InvalidOperationException("Оберіть хоча б одну річ для примірки.");
            }
        }
        else
        {
            throw new InvalidOperationException("Вкажіть образ або список речей для примірки.");
        }

        return new VirtualTryOnResponse(
            "not_configured",
            "stub",
            "Фотореалістична AI-примірка працює через зовнішній GPU-провайдер (IDM-VTON / FASHN AI), який ще не підключено в конфігурації. Використовуйте інтерактивний 3D-перегляд вище.",
            string.Empty,
            false,
            null,
            false,
            null,
            request.MannequinId,
            resolvedItemIds
        );
    }

    public Task<TryOnStatusResponse> GetTryOnStatusAsync(
        Guid userId,
        VirtualTryOnRequest request,
        CancellationToken cancellationToken = default) =>
        Task.FromResult(new TryOnStatusResponse(string.Empty, false, null, false, null));

    public Task<Stream?> GetCachedImageAsync(
        Guid userId,
        string cacheHash,
        CancellationToken cancellationToken = default) =>
        Task.FromResult<Stream?>(null);
}
