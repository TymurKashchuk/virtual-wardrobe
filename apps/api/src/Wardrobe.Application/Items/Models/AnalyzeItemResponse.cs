using Wardrobe.Domain.Enums;

namespace Wardrobe.Application.Items.Models;

public record AnalyzeItemConfidenceDto(
    double Category,
    double GarmentType,
    double Style,
    double Seasons
);

public record AnalyzeItemResponse(
    string? SuggestedName,
    short? CategoryId,
    short? GarmentTypeId,
    short? PrimaryColorId,
    IReadOnlyList<short> SecondaryColorIds,
    ClothingStyle? Style,
    ClothingSeason? Seasons,
    AnalyzeItemConfidenceDto Confidence
);
