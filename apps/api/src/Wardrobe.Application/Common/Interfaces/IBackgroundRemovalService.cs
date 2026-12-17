namespace Wardrobe.Application.Common.Interfaces;

public interface IBackgroundRemovalService
{
    Task<byte[]?> RemoveBackgroundAsync(
        byte[] imageBytes,
        string fileName,
        CancellationToken cancellationToken = default);

    Task<byte[]?> BuildGarmentTextureAsync(
        byte[] imageBytes,
        string fileName,
        CancellationToken cancellationToken = default);
}
