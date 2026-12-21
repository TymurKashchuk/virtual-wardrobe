namespace Wardrobe.Application.Mannequins.Models;

public class VirtualTryOnRequest
{
    public Guid MannequinId { get; set; }
    public Guid? OutfitId { get; set; }
    public List<Guid>? ItemIds { get; set; }
}

public record VirtualTryOnResponse(
    string Status,
    string Provider,
    string Message,
    string? ImageDataUrl,
    Guid MannequinId,
    IReadOnlyList<Guid> ItemIds
);
