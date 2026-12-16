namespace Wardrobe.Application.Outfits.Models;

public record ShareLinkStatusResponse(
    bool IsActive,
    DateTimeOffset? ExpiresAt,
    DateTimeOffset? CreatedAt
);
