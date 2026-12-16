namespace Wardrobe.Application.Outfits.Models;

public record SharedOutfitItemDto(
    Guid ItemId,
    string Name,
    string CategoryNameUk,
    string? PrimaryColorHex,
    string ThumbUrl
);
