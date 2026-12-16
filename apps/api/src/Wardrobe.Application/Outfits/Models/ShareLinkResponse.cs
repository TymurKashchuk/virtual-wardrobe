namespace Wardrobe.Application.Outfits.Models;

public record ShareLinkResponse(
    string Token,
    string ShareUrl,
    DateTimeOffset? ExpiresAt
);
