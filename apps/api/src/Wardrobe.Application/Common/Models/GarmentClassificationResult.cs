namespace Wardrobe.Application.Common.Models;

public record GarmentClassificationResult(
    string? CategoryCode,
    string? GarmentTypeCode,
    string? StyleCode,
    short? SeasonsMask,
    string? PrimaryColorCode,
    IReadOnlyList<string> SecondaryColorCodes,
    double CategoryConfidence,
    double GarmentTypeConfidence,
    double StyleConfidence,
    double SeasonsConfidence
);
