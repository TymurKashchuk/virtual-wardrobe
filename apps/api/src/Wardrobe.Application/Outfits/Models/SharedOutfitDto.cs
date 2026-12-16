using Wardrobe.Domain.Enums;

namespace Wardrobe.Application.Outfits.Models;

public record SharedOutfitDto(
    string Name,
    ClothingStyle? Style,
    string? AuthorDisplayName,
    IReadOnlyList<SharedOutfitItemDto> Items,
    DateTimeOffset? ExpiresAt
);
