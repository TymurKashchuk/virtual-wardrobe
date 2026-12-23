namespace Wardrobe.Application.Mannequins.Models;

public class VirtualTryOnRequest
{
    public Guid MannequinId { get; set; }
    public Guid? OutfitId { get; set; }
    public List<Guid>? ItemIds { get; set; }
    public bool ForceRegenerate { get; set; }
}

public record TryOnStatusResponse(
    string CacheHash,
    bool HasImage,
    string? ImageUrl,
    bool HasModel3d,
    string? Model3dUrl
);

public record VirtualTryOnResponse(
    string Status,
    string Provider,
    string Message,
    string CacheHash,
    bool FromCache,
    string? ImageUrl,
    bool HasModel3d,
    string? Model3dUrl,
    Guid MannequinId,
    IReadOnlyList<Guid> ItemIds
);
