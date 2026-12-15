namespace Wardrobe.Application.Recommendations.Models;

public record RecommendationResponse(
    IReadOnlyList<RecommendedOutfitDto> Outfits,
    IReadOnlyList<string> MissingRequirements,
    bool HasMore,
    bool HasLaundryExcluded = false,
    string? AvailabilityNotice = null,
    WeatherContextDto? WeatherContext = null
);
