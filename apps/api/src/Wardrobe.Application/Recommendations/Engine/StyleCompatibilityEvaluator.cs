using Wardrobe.Application.Common.Options;
using Wardrobe.Domain.Entities;
using Wardrobe.Domain.Enums;

namespace Wardrobe.Application.Recommendations.Engine;

public static class StyleCompatibilityEvaluator
{
    public static double GetPairScore(
        ClothingStyle first,
        ClothingStyle second,
        RecommendationOptions options)
    {
        var firstKey = first.ToString();
        var secondKey = second.ToString();

        if (options.StyleCompatibility.TryGetValue(firstKey, out var row) &&
            row.TryGetValue(secondKey, out var score))
        {
            return score;
        }

        return first == second ? 1.0 : 0.0;
    }

    public static bool AreAllPairsCompatible(
        IReadOnlyList<Item> items,
        RecommendationOptions options)
    {
        for (var i = 0; i < items.Count; i++)
        {
            for (var j = i + 1; j < items.Count; j++)
            {
                if (GetPairScore(items[i].Style, items[j].Style, options) <= 0.0)
                {
                    return false;
                }
            }
        }

        return true;
    }

    public static double Evaluate(
        IReadOnlyList<Item> items,
        RecommendationOptions options)
    {
        if (items.Count <= 1)
        {
            return 1.0;
        }

        var sum = 0.0;
        var pairs = 0;

        for (var i = 0; i < items.Count; i++)
        {
            for (var j = i + 1; j < items.Count; j++)
            {
                sum += GetPairScore(items[i].Style, items[j].Style, options);
                pairs++;
            }
        }

        return pairs == 0 ? 1.0 : sum / pairs;
    }
}
