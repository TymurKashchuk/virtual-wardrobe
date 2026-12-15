using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Wardrobe.Application.Common.Interfaces;
using Wardrobe.Application.Common.Options;
using Wardrobe.Application.Items.Models;
using Wardrobe.Application.Recommendations.Engine;
using Wardrobe.Application.Recommendations.Models;
using Wardrobe.Domain.Entities;
using Wardrobe.Domain.Enums;

namespace Wardrobe.Application.Recommendations.Services;

public class RecommendationService : IRecommendationService
{
    private readonly IWardrobeDbContext _dbContext;
    private readonly RecommendationOptions _options;

    public RecommendationService(
        IWardrobeDbContext dbContext,
        IOptions<RecommendationOptions> options)
    {
        _dbContext = dbContext;
        _options = options.Value;
    }

    public async Task<RecommendationResponse> GenerateRecommendationsAsync(
        Guid userId,
        RecommendationRequest request,
        CancellationToken cancellationToken = default)
    {
        var userItems = await _dbContext.Items
            .AsNoTracking()
            .Where(i => i.UserId == userId)
            .Include(i => i.Category)
            .Include(i => i.ItemColors)
                .ThenInclude(ic => ic.Color)
            .ToListAsync(cancellationToken);

        string? availabilityNotice = null;

        if (request.AnchorItemId.HasValue)
        {
            var anchorItem = userItems.FirstOrDefault(i => i.Id == request.AnchorItemId.Value);
            if (anchorItem == null)
            {
                throw new InvalidOperationException("Anchor item not found.");
            }

            if (request.Style.HasValue && anchorItem.Style != request.Style.Value)
            {
                throw new InvalidOperationException("Anchor item does not match the selected style.");
            }

            availabilityNotice = anchorItem.AvailabilityStatus switch
            {
                ItemAvailabilityStatus.InLaundry => "Опорна річ зараз у пранні — її включено до підбору за вашим вибором.",
                ItemAvailabilityStatus.Archived => "Опорна річ зараз в архіві — її включено до підбору за вашим вибором.",
                _ => null
            };
        }

        var eligibleItems = userItems
            .Where(i =>
                i.AvailabilityStatus == ItemAvailabilityStatus.Available ||
                (request.IncludeLaundry && i.AvailabilityStatus == ItemAvailabilityStatus.InLaundry) ||
                (request.AnchorItemId.HasValue && i.Id == request.AnchorItemId.Value))
            .ToList();

        var filteredItems = request.Style.HasValue
            ? eligibleItems.Where(i => i.Style == request.Style.Value).ToList()
            : eligibleItems;

        var missingRequirements = GetMissingRequirements(filteredItems);
        if (missingRequirements.Count > 0)
        {
            var hasLaundryExcluded = false;
            if (!request.IncludeLaundry)
            {
                var styleMatchingLaundry = userItems.Any(i =>
                    i.AvailabilityStatus == ItemAvailabilityStatus.InLaundry &&
                    (!request.Style.HasValue || i.Style == request.Style.Value));

                if (styleMatchingLaundry)
                {
                    hasLaundryExcluded = true;
                    missingRequirements.Add("Частина речей зараз у пранні — ви можете показати варіанти з їх урахуванням.");
                }
            }

            return new RecommendationResponse(
                Array.Empty<RecommendedOutfitDto>(),
                missingRequirements,
                false,
                hasLaundryExcluded,
                availabilityNotice);
        }

        var itemUsageCounts = await _dbContext.OutfitItems
            .AsNoTracking()
            .Where(oi => oi.Outfit != null && oi.Outfit.UserId == userId)
            .GroupBy(oi => oi.ItemId)
            .Select(g => new { ItemId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.ItemId, x => x.Count, cancellationToken);

        var generationResult = OutfitRecommendationEngine.Generate(
            eligibleItems,
            itemUsageCounts,
            request,
            _options);

        var outfits = generationResult.SelectedOutfits
            .Select(candidate => new RecommendedOutfitDto(
                candidate.CombinationHash,
                candidate.Score,
                candidate.ColorHarmonyScore,
                candidate.StyleUnityScore,
                candidate.FreshnessScore,
                candidate.Explanation,
                candidate.Items.Select(MapToItemDto).ToList()))
            .ToList();

        return new RecommendationResponse(
            outfits,
            Array.Empty<string>(),
            generationResult.HasMore,
            false,
            availabilityNotice);
    }

    private static List<string> GetMissingRequirements(IReadOnlyList<Item> items)
    {
        var missing = new List<string>();

        var hasTop = items.Any(i => IsCategory(i, "top"));
        var hasBottom = items.Any(i => IsCategory(i, "bottom"));
        var hasDress = items.Any(i => IsCategory(i, "dress"));
        var hasShoes = items.Any(i => IsCategory(i, "shoes"));

        if (!hasDress && !(hasTop && hasBottom))
        {
            if (!hasTop && !hasBottom)
            {
                missing.Add("Додайте верх і низ (або сукню)");
            }
            else if (!hasTop)
            {
                missing.Add("Додайте річ категорії «Верх» (або сукню)");
            }
            else
            {
                missing.Add("Додайте річ категорії «Низ» (або сукню)");
            }
        }

        if (!hasShoes)
        {
            missing.Add("Додайте хоча б одну пару взуття");
        }

        return missing;
    }

    private static bool IsCategory(Item item, string code)
    {
        return string.Equals(item.Category?.Code, code, StringComparison.OrdinalIgnoreCase);
    }

    private static ItemDto MapToItemDto(Item item)
    {
        var colors = item.ItemColors
            .OrderByDescending(ic => ic.IsPrimary)
            .Select(ic => new ItemColorDto(
                ic.ColorId,
                ic.Color?.Code ?? string.Empty,
                ic.Color?.NameUk ?? string.Empty,
                ic.Color?.Hex ?? string.Empty,
                ic.Color?.IsNeutral ?? false,
                ic.IsPrimary
            ))
            .ToList();

        return new ItemDto(
            item.Id,
            item.Name,
            item.CategoryId,
            item.Category?.Code ?? string.Empty,
            item.Category?.NameUk ?? string.Empty,
            item.Style,
            item.Seasons,
            item.AvailabilityStatus,
            item.Notes,
            item.PhotoKey,
            item.ThumbKey,
            colors,
            item.CreatedAt,
            item.UpdatedAt
        );
    }
}
