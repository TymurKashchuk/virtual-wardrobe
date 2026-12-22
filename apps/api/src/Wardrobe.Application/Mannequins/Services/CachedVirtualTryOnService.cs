using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Wardrobe.Application.Common.Interfaces;
using Wardrobe.Application.Mannequins.Models;
using Wardrobe.Domain.Entities;
using Wardrobe.Domain.Enums;

namespace Wardrobe.Application.Mannequins.Services;

public class CachedVirtualTryOnService : IVirtualTryOnService
{
    private readonly IWardrobeDbContext _dbContext;
    private readonly IFileStorageService _fileStorage;
    private readonly IAiTryOnClient _aiTryOnClient;

    public CachedVirtualTryOnService(
        IWardrobeDbContext dbContext,
        IFileStorageService fileStorage,
        IAiTryOnClient aiTryOnClient)
    {
        _dbContext = dbContext;
        _fileStorage = fileStorage;
        _aiTryOnClient = aiTryOnClient;
    }

    public async Task<TryOnStatusResponse> GetTryOnStatusAsync(
        Guid userId,
        VirtualTryOnRequest request,
        CancellationToken cancellationToken = default)
    {
        var (mannequin, items) = await ResolveMannequinAndItemsAsync(userId, request, cancellationToken);
        var cacheHash = ComputeCacheHash(mannequin, items);

        var hasImage = await FileExistsAsync(BuildImageKey(userId, cacheHash), cancellationToken);
        var hasModel3d = await FileExistsAsync(BuildModelKey(userId, cacheHash), cancellationToken);

        return new TryOnStatusResponse(
            cacheHash,
            hasImage,
            hasImage ? BuildImageUrl(cacheHash) : null,
            hasModel3d,
            hasModel3d ? BuildModelUrl(cacheHash) : null
        );
    }

    public async Task<VirtualTryOnResponse> GenerateTryOnAsync(
        Guid userId,
        VirtualTryOnRequest request,
        CancellationToken cancellationToken = default)
    {
        var (mannequin, items) = await ResolveMannequinAndItemsAsync(userId, request, cancellationToken);
        var cacheHash = ComputeCacheHash(mannequin, items);
        var imageKey = BuildImageKey(userId, cacheHash);
        var itemIds = items.Select(i => i.Id).ToList();
        var hasModel3d = await FileExistsAsync(BuildModelKey(userId, cacheHash), cancellationToken);
        var modelUrl = hasModel3d ? BuildModelUrl(cacheHash) : null;

        if (!request.ForceRegenerate && await FileExistsAsync(imageKey, cancellationToken))
        {
            return new VirtualTryOnResponse(
                "ready",
                "cache",
                "Завантажено з кешу без витрати AI-лімітів.",
                cacheHash,
                true,
                BuildImageUrl(cacheHash),
                hasModel3d,
                modelUrl,
                mannequin.Id,
                itemIds
            );
        }

        var tryOnLayers = SelectTryOnLayers(items);
        if (tryOnLayers.Count == 0)
        {
            throw new InvalidOperationException(
                "Оберіть хоча б одну річ одягу (верх, низ, сукню або верхній одяг) для AI-примірки.");
        }

        var bodyType = mannequin.BodyType == MannequinBodyType.Male ? "male" : "female";
        var appearance = mannequin.Appearance == MannequinAppearance.Dark ? "dark" : "light";

        byte[]? currentPersonBytes = null;
        string providerName = "huggingface";

        foreach (var layer in tryOnLayers)
        {
            var garmentBytes = await ReadItemBytesAsync(layer, cancellationToken);
            if (garmentBytes == null || garmentBytes.Length == 0)
            {
                continue;
            }

            var categoryCode = layer.Category?.Code ?? "top";
            var description = BuildGarmentDescription(layer);

            var providerResult = await _aiTryOnClient.GenerateTryOnAsync(
                garmentBytes,
                currentPersonBytes,
                bodyType,
                appearance,
                categoryCode,
                description,
                cancellationToken);

            providerName = providerResult.Provider;

            if (providerResult.Status != "ok" || providerResult.ImageBytes == null || providerResult.ImageBytes.Length == 0)
            {
                return new VirtualTryOnResponse(
                    providerResult.Status,
                    providerResult.Provider,
                    providerResult.ErrorMessage ?? "Не вдалося виконати AI-примірку. Спробуйте ще раз пізніше.",
                    cacheHash,
                    false,
                    null,
                    hasModel3d,
                    modelUrl,
                    mannequin.Id,
                    itemIds
                );
            }

            currentPersonBytes = providerResult.ImageBytes;
        }

        if (currentPersonBytes == null || currentPersonBytes.Length == 0)
        {
            return new VirtualTryOnResponse(
                "provider_busy",
                providerName,
                "Не вдалося прочитати фото речей для AI-примірки.",
                cacheHash,
                false,
                null,
                hasModel3d,
                modelUrl,
                mannequin.Id,
                itemIds
            );
        }

        await _fileStorage.SaveFileAsync(imageKey, currentPersonBytes, cancellationToken);

        return new VirtualTryOnResponse(
            "ready",
            providerName,
            "Фото-примірку згенеровано та збережено в кеш.",
            cacheHash,
            false,
            BuildImageUrl(cacheHash),
            hasModel3d,
            modelUrl,
            mannequin.Id,
            itemIds
        );
    }

    public async Task<Stream?> GetCachedImageAsync(
        Guid userId,
        string cacheHash,
        CancellationToken cancellationToken = default)
    {
        if (!IsValidCacheHash(cacheHash))
        {
            return null;
        }

        return await _fileStorage.GetFileAsync(BuildImageKey(userId, cacheHash.ToLowerInvariant()), cancellationToken);
    }

    public static string ComputeCacheHash(Mannequin mannequin, IReadOnlyList<Item> items)
    {
        var sb = new StringBuilder();
        sb.Append(mannequin.BodyType).Append('|')
            .Append(mannequin.Appearance).Append('|')
            .Append(Math.Round(mannequin.Height, 1).ToString(CultureInfo.InvariantCulture)).Append('|')
            .Append(Math.Round(mannequin.Weight, 1).ToString(CultureInfo.InvariantCulture)).Append('|')
            .Append(Math.Round(mannequin.Shoulders, 1).ToString(CultureInfo.InvariantCulture)).Append('|')
            .Append(Math.Round(mannequin.Waist, 1).ToString(CultureInfo.InvariantCulture)).Append('|')
            .Append(Math.Round(mannequin.Hips, 1).ToString(CultureInfo.InvariantCulture));

        foreach (var item in items.OrderBy(i => i.Id))
        {
            sb.Append('|').Append(item.Id.ToString("N")).Append(':').Append(item.PhotoKey);
        }

        var hashBytes = SHA256.HashData(Encoding.UTF8.GetBytes(sb.ToString()));
        return Convert.ToHexString(hashBytes).ToLowerInvariant();
    }

    public static bool IsValidCacheHash(string cacheHash)
    {
        if (string.IsNullOrWhiteSpace(cacheHash) || cacheHash.Length != 64)
        {
            return false;
        }

        foreach (var ch in cacheHash)
        {
            var isHex = (ch >= '0' && ch <= '9')
                || (ch >= 'a' && ch <= 'f')
                || (ch >= 'A' && ch <= 'F');
            if (!isHex)
            {
                return false;
            }
        }

        return true;
    }

    private async Task<(Mannequin Mannequin, List<Item> Items)> ResolveMannequinAndItemsAsync(
        Guid userId,
        VirtualTryOnRequest request,
        CancellationToken cancellationToken)
    {
        var mannequin = await _dbContext.Mannequins
            .AsNoTracking()
            .FirstOrDefaultAsync(m => m.Id == request.MannequinId && m.UserId == userId, cancellationToken);

        if (mannequin is null)
        {
            throw new KeyNotFoundException($"Mannequin {request.MannequinId} not found.");
        }

        List<Guid> targetItemIds;
        if (request.OutfitId.HasValue)
        {
            targetItemIds = await _dbContext.OutfitItems
                .AsNoTracking()
                .Where(oi => oi.OutfitId == request.OutfitId.Value && oi.Outfit!.UserId == userId)
                .OrderBy(oi => oi.Position)
                .Select(oi => oi.ItemId)
                .ToListAsync(cancellationToken);

            if (targetItemIds.Count == 0)
            {
                throw new KeyNotFoundException($"Outfit {request.OutfitId.Value} not found.");
            }
        }
        else if (request.ItemIds is { Count: > 0 })
        {
            targetItemIds = request.ItemIds.Distinct().ToList();
        }
        else
        {
            throw new InvalidOperationException("Вкажіть образ або список речей для примірки.");
        }

        var items = await _dbContext.Items
            .AsNoTracking()
            .Include(i => i.Category)
            .Include(i => i.GarmentType)
            .Where(i => i.UserId == userId && targetItemIds.Contains(i.Id))
            .ToListAsync(cancellationToken);

        if (items.Count == 0)
        {
            throw new InvalidOperationException("Оберіть хоча б одну річ для примірки.");
        }

        return (mannequin, items);
    }

    private static List<Item> SelectTryOnLayers(IReadOnlyList<Item> items)
    {
        var ordered = new List<Item>();

        var bottom = items.FirstOrDefault(i => i.Category?.Code == "bottom");
        var dress = items.FirstOrDefault(i => i.Category?.Code == "dress");
        var top = items.FirstOrDefault(i => i.Category?.Code == "top");
        var outerwear = items.FirstOrDefault(i => i.Category?.Code == "outerwear");

        if (dress is not null)
        {
            ordered.Add(dress);
            if (outerwear is not null)
            {
                ordered.Add(outerwear);
            }
            return ordered;
        }

        if (bottom is not null)
        {
            ordered.Add(bottom);
        }

        if (outerwear is not null)
        {
            ordered.Add(outerwear);
        }
        else if (top is not null)
        {
            ordered.Add(top);
        }

        return ordered;
    }

    private static string BuildGarmentDescription(Item item)
    {
        var garmentCode = item.GarmentType?.Code;
        var categoryCode = item.Category?.Code;
        return !string.IsNullOrWhiteSpace(garmentCode)
            ? garmentCode
            : (!string.IsNullOrWhiteSpace(categoryCode) ? categoryCode : "clothing item");
    }

    private async Task<byte[]?> ReadItemBytesAsync(Item item, CancellationToken cancellationToken)
    {
        var key = item.PhotoCutoutKey ?? item.PhotoKey;
        await using var stream = await _fileStorage.GetFileAsync(key, cancellationToken);
        if (stream is null)
        {
            return null;
        }

        using var ms = new MemoryStream();
        await stream.CopyToAsync(ms, cancellationToken);
        return ms.ToArray();
    }

    private async Task<bool> FileExistsAsync(string key, CancellationToken cancellationToken)
    {
        await using var stream = await _fileStorage.GetFileAsync(key, cancellationToken);
        return stream is not null;
    }

    private static string BuildImageKey(Guid userId, string cacheHash) =>
        $"tryon/{userId}/{cacheHash}.webp";

    private static string BuildModelKey(Guid userId, string cacheHash) =>
        $"tryon/{userId}/{cacheHash}.glb";

    private static string BuildImageUrl(string cacheHash) =>
        $"/api/v1/fitting-room/try-on/{cacheHash}/image";

    private static string BuildModelUrl(string cacheHash) =>
        $"/api/v1/fitting-room/try-on/{cacheHash}/model";
}
