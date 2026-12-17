using Wardrobe.Application.Common.Models;

namespace Wardrobe.Application.Common.Interfaces;

public interface IGarmentClassifierService
{
    Task<GarmentClassificationResult?> ClassifyAsync(
        byte[] imageBytes,
        string fileName,
        CancellationToken cancellationToken = default);
}
