using Wardrobe.Domain.Enums;

namespace Wardrobe.Application.Recommendations.Models;

public record RecommendationRequest(
    ClothingStyle? Style = null,
    Guid? AnchorItemId = null,
    IReadOnlyList<string>? ExcludeHashes = null,
    int Count = 5,
    bool IncludeLaundry = false,
    bool UseWeather = false
);
