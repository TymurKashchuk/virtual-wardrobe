using Wardrobe.Application.Mannequins.Models;

namespace Wardrobe.Application.Common.Interfaces;

public interface IVirtualTryOnService
{
    Task<VirtualTryOnResponse> GenerateTryOnAsync(
        Guid userId,
        VirtualTryOnRequest request,
        CancellationToken cancellationToken = default);
}
