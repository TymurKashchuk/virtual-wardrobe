using Wardrobe.Application.Items.Models;

namespace Wardrobe.Application.Common.Interfaces;

public interface IItemAutoFillService
{
    Task<AnalyzeItemResponse?> AnalyzeItemPhotoAsync(
        Stream photoStream,
        string fileName,
        long photoLength,
        CancellationToken cancellationToken = default);
}
