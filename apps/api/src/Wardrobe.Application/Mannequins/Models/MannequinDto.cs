using Wardrobe.Domain.Enums;

namespace Wardrobe.Application.Mannequins.Models;

public record MannequinDto(
    Guid Id,
    string Name,
    MannequinBodyType BodyType,
    MannequinAppearance Appearance,
    float Height,
    float Weight,
    float Shoulders,
    float Waist,
    float Hips,
    bool IsDefault,
    DateTimeOffset CreatedAt,
    DateTimeOffset UpdatedAt
);

public record MannequinListResponse(
    IReadOnlyList<MannequinDto> Items,
    int MaxPerUser
);
