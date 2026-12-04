namespace Wardrobe.Application.Recommendations.Models;

public record RecommendationResponse(
    IReadOnlyList<RecommendedOutfitDto> Outfits,
    IReadOnlyList<string> MissingRequirements,
    bool HasMore
);
