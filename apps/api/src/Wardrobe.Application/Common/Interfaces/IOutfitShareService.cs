using Wardrobe.Application.Outfits.Models;

namespace Wardrobe.Application.Common.Interfaces;

public interface IOutfitShareService
{
    Task<ShareLinkResponse> CreateOrRotateShareLinkAsync(
        Guid userId,
        Guid outfitId,
        CreateShareLinkRequest request,
        CancellationToken cancellationToken = default);

    Task<ShareLinkStatusResponse> GetShareStatusAsync(
        Guid userId,
        Guid outfitId,
        CancellationToken cancellationToken = default);

    Task RevokeShareLinkAsync(
        Guid userId,
        Guid outfitId,
        CancellationToken cancellationToken = default);

    Task<SharedOutfitDto?> GetSharedOutfitAsync(
        string token,
        CancellationToken cancellationToken = default);

    Task<string?> GetSharedItemThumbKeyAsync(
        string token,
        Guid itemId,
        CancellationToken cancellationToken = default);
}
