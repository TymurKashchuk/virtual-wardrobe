using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Wardrobe.Application.Common.Interfaces;
using Wardrobe.Application.Common.Options;
using Wardrobe.Application.Items.Models;
using Wardrobe.Domain.Enums;

namespace Wardrobe.Application.Items.Services;

public class ItemAutoFillService : IItemAutoFillService
{
    private const long MaxPhotoBytes = 10 * 1024 * 1024;
    private const double MinConfidence = 0.45;

    private readonly IWardrobeDbContext _dbContext;
    private readonly IImageProcessorService _imageProcessor;
    private readonly IGarmentClassifierService _classifier;
    private readonly AiServiceOptions _options;

    public ItemAutoFillService(
        IWardrobeDbContext dbContext,
        IImageProcessorService imageProcessor,
        IGarmentClassifierService classifier,
        IOptions<AiServiceOptions> options)
    {
        _dbContext = dbContext;
        _imageProcessor = imageProcessor;
        _classifier = classifier;
        _options = options.Value;
    }

    public async Task<AnalyzeItemResponse?> AnalyzeItemPhotoAsync(
        Stream photoStream,
        string fileName,
        long photoLength,
        CancellationToken cancellationToken = default)
    {
        if (photoLength <= 0 || photoLength > MaxPhotoBytes)
        {
            throw new InvalidOperationException("Photo size must be between 1 byte and 10 MB.");
        }

        if (!_imageProcessor.ValidateImageSignature(photoStream))
        {
            throw new InvalidOperationException("Uploaded file is not a valid image. Supported formats: JPEG, PNG, WebP.");
        }

        if (photoStream.CanSeek)
        {
            photoStream.Position = 0;
        }

        await using var buffer = new MemoryStream();
        await photoStream.CopyToAsync(buffer, cancellationToken);
        var imageBytes = buffer.ToArray();

        using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        var timeoutSeconds = Math.Clamp(_options.AnalyzeTimeoutSeconds, 1, 30);
        timeoutCts.CancelAfter(TimeSpan.FromSeconds(timeoutSeconds));

        var classification = await TryClassifyWithTimeoutAsync(imageBytes, fileName, timeoutCts.Token, cancellationToken);
        if (classification == null)
        {
            return null;
        }

        var categories = await _dbContext.Categories.AsNoTracking().ToListAsync(cancellationToken);
        var garmentTypes = await _dbContext.GarmentTypes.AsNoTracking().ToListAsync(cancellationToken);
        var colors = await _dbContext.Colors.AsNoTracking().ToListAsync(cancellationToken);

        var matchedGarmentType = classification.GarmentTypeConfidence >= MinConfidence &&
                                 !string.IsNullOrWhiteSpace(classification.GarmentTypeCode)
            ? garmentTypes.FirstOrDefault(g =>
                string.Equals(g.Code, classification.GarmentTypeCode, StringComparison.OrdinalIgnoreCase))
            : null;

        var matchedCategory = matchedGarmentType != null
            ? categories.FirstOrDefault(c => c.Id == matchedGarmentType.CategoryId)
            : classification.CategoryConfidence >= MinConfidence && !string.IsNullOrWhiteSpace(classification.CategoryCode)
                ? categories.FirstOrDefault(c =>
                    string.Equals(c.Code, classification.CategoryCode, StringComparison.OrdinalIgnoreCase))
                : null;

        var primaryColor = !string.IsNullOrWhiteSpace(classification.PrimaryColorCode)
            ? colors.FirstOrDefault(c =>
                string.Equals(c.Code, classification.PrimaryColorCode, StringComparison.OrdinalIgnoreCase))
            : null;

        var secondaryColorIds = classification.SecondaryColorCodes
            .Select(code => colors.FirstOrDefault(c =>
                string.Equals(c.Code, code, StringComparison.OrdinalIgnoreCase)))
            .Where(c => c != null && (primaryColor == null || c.Id != primaryColor.Id))
            .Select(c => c!.Id)
            .Distinct()
            .Take(2)
            .ToList();

        var style = classification.StyleConfidence >= MinConfidence
            ? ParseStyle(classification.StyleCode)
            : null;

        ClothingSeason? seasons = classification.SeasonsConfidence >= MinConfidence &&
                                  classification.SeasonsMask is >= 1 and <= 15
            ? (ClothingSeason)classification.SeasonsMask.Value
            : null;

        var suggestedName = BuildSuggestedName(primaryColor?.NameUk, matchedGarmentType?.NameUk ?? matchedCategory?.NameUk);

        return new AnalyzeItemResponse(
            SuggestedName: suggestedName,
            CategoryId: matchedCategory?.Id,
            GarmentTypeId: matchedGarmentType?.Id,
            PrimaryColorId: primaryColor?.Id,
            SecondaryColorIds: secondaryColorIds,
            Style: style,
            Seasons: seasons,
            Confidence: new AnalyzeItemConfidenceDto(
                classification.CategoryConfidence,
                classification.GarmentTypeConfidence,
                classification.StyleConfidence,
                classification.SeasonsConfidence));
    }

    private async Task<Common.Models.GarmentClassificationResult?> TryClassifyWithTimeoutAsync(
        byte[] imageBytes,
        string fileName,
        CancellationToken linkedToken,
        CancellationToken requestToken)
    {
        try
        {
            return await _classifier.ClassifyAsync(imageBytes, fileName, linkedToken);
        }
        catch (OperationCanceledException) when (!requestToken.IsCancellationRequested)
        {
            return null;
        }
    }

    private static ClothingStyle? ParseStyle(string? styleCode)
    {
        if (string.IsNullOrWhiteSpace(styleCode))
        {
            return null;
        }

        return styleCode.Trim().ToLowerInvariant() switch
        {
            "casual" => ClothingStyle.Casual,
            "sport" => ClothingStyle.Sport,
            "business" => ClothingStyle.Business,
            "evening" => ClothingStyle.Evening,
            _ => null
        };
    }

    private static string? BuildSuggestedName(string? primaryColorNameUk, string? itemLabelUk)
    {
        if (string.IsNullOrWhiteSpace(itemLabelUk))
        {
            return null;
        }

        var cleanLabel = itemLabelUk.Split('/')[0].Trim();
        if (string.IsNullOrWhiteSpace(primaryColorNameUk))
        {
            return cleanLabel;
        }

        return $"{primaryColorNameUk.Trim()} — {cleanLabel.ToLowerInvariant()}";
    }
}
