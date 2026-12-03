using Wardrobe.Application.Common.Options;
using Wardrobe.Domain.Entities;

namespace Wardrobe.Application.Recommendations.Engine;

public static class OutfitHardRulesValidator
{
    public static bool IsValid(
        IReadOnlyList<Item> items,
        RecommendationOptions options)
    {
        if (items.Count == 0)
        {
            return false;
        }

        var slotCounts = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
        var multicolorItemsCount = 0;
        var primaryAccentColorIds = new HashSet<short>();

        foreach (var item in items)
        {
            var code = item.Category?.Code ?? string.Empty;
            slotCounts[code] = slotCounts.GetValueOrDefault(code, 0) + 1;

            if (item.ItemColors.Count >= options.MulticolorThreshold)
            {
                multicolorItemsCount++;
                if (multicolorItemsCount > options.MaxMulticolorItems)
                {
                    return false;
                }
            }

            foreach (var itemColor in item.ItemColors)
            {
                if (itemColor.IsPrimary && itemColor.Color != null && !itemColor.Color.IsNeutral)
                {
                    primaryAccentColorIds.Add(itemColor.ColorId);
                }
            }
        }

        if (primaryAccentColorIds.Count > options.MaxDistinctPrimaryAccentColors)
        {
            return false;
        }

        var dressCount = slotCounts.GetValueOrDefault("dress", 0);
        var topCount = slotCounts.GetValueOrDefault("top", 0);
        var bottomCount = slotCounts.GetValueOrDefault("bottom", 0);
        var shoesCount = slotCounts.GetValueOrDefault("shoes", 0);
        var outerwearCount = slotCounts.GetValueOrDefault("outerwear", 0);
        var accessoriesCount = slotCounts.GetValueOrDefault("accessories", 0);

        if (dressCount > 1 || topCount > 1 || bottomCount > 1 || shoesCount > 1 || outerwearCount > 1)
        {
            return false;
        }

        if (accessoriesCount > options.MaxAccessoriesAllowed)
        {
            return false;
        }

        if (dressCount > 0 && (topCount > 0 || bottomCount > 0))
        {
            return false;
        }

        return StyleCompatibilityEvaluator.AreAllPairsCompatible(items, options);
    }
}
