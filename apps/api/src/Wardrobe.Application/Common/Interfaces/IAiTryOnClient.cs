namespace Wardrobe.Application.Common.Interfaces;

public record TryOnGarmentInput(
    byte[] ImageBytes,
    string CategoryCode,
    string Description
);

public record AiTryOnProviderResult(
    string Status,
    string Provider,
    byte[]? ImageBytes,
    string? ErrorMessage
);

public interface IAiTryOnClient
{
    Task<AiTryOnProviderResult> GenerateOutfitTryOnAsync(
        IReadOnlyList<TryOnGarmentInput> garments,
        string bodyType,
        string appearance,
        CancellationToken cancellationToken = default);
}
