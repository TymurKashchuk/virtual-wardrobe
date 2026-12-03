using Wardrobe.Application.Items.Models;

namespace Wardrobe.Application.Recommendations.Models;

public record RecommendedOutfitDto(
    string CombinationHash,
    double Score,
    double ColorHarmonyScore,
    double StyleUnityScore,
    double FreshnessScore,
    string Explanation,
    IReadOnlyList<ItemDto> Items
);
