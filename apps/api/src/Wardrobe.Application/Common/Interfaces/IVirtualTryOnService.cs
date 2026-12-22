using Wardrobe.Application.Mannequins.Models;

namespace Wardrobe.Application.Common.Interfaces;

public interface IVirtualTryOnService
{
    Task<TryOnStatusResponse> GetTryOnStatusAsync(
        Guid userId,
        VirtualTryOnRequest request,
        CancellationToken cancellationToken = default);

    Task<VirtualTryOnResponse> GenerateTryOnAsync(
        Guid userId,
        VirtualTryOnRequest request,
        CancellationToken cancellationToken = default);

    Task<Stream?> GetCachedImageAsync(
        Guid userId,
        string cacheHash,
        CancellationToken cancellationToken = default);
}
