namespace Wardrobe.Application.Common.Interfaces;

public record AiTryOnProviderResult(
    string Status,
    string Provider,
    byte[]? ImageBytes,
    string? ErrorMessage
);

public interface IAiTryOnClient
{
    Task<AiTryOnProviderResult> GenerateTryOnAsync(
        byte[] garmentBytes,
        byte[]? personBytes,
        string bodyType,
        string appearance,
        string categoryCode,
        string garmentDescription,
        CancellationToken cancellationToken = default);
}
