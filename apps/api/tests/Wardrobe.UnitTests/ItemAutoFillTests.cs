using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Wardrobe.Application.Common.Interfaces;
using Wardrobe.Application.Common.Models;
using Wardrobe.Application.Common.Options;
using Wardrobe.Application.Items.Services;
using Wardrobe.Domain.Enums;
using Wardrobe.Infrastructure.Persistence;

namespace Wardrobe.UnitTests;

public class ItemAutoFillTests
{
    private static WardrobeDbContext CreateSeededDbContext()
    {
        var options = new DbContextOptionsBuilder<WardrobeDbContext>()
            .UseInMemoryDatabase($"wardrobe_autofill_tests_{Guid.NewGuid():N}")
            .Options;

        var dbContext = new WardrobeDbContext(options, new StubCurrentUserService());
        dbContext.Database.EnsureCreated();
        return dbContext;
    }

    [Fact]
    public async Task AnalyzeItemPhotoAsync_ValidClassification_MapsAllIdsAndBuildsSuggestedName()
    {
        await using var dbContext = CreateSeededDbContext();
        var classification = new GarmentClassificationResult(
            CategoryCode: "top",
            GarmentTypeCode: "hoodie",
            StyleCode: "sport",
            SeasonsMask: (short)(ClothingSeason.Winter | ClothingSeason.Spring | ClothingSeason.Autumn),
            PrimaryColorCode: "black",
            SecondaryColorCodes: new[] { "white", "red", "black" },
            CategoryConfidence: 0.72,
            GarmentTypeConfidence: 0.72,
            StyleConfidence: 0.65,
            SeasonsConfidence: 0.65);

        var sut = new ItemAutoFillService(
            dbContext,
            new StubImageProcessor(isValid: true),
            new StubClassifier(classification),
            Options.Create(new AiServiceOptions { AnalyzeTimeoutSeconds = 5 }));

        await using var stream = new MemoryStream(new byte[] { 1, 2, 3, 4 });
        var result = await sut.AnalyzeItemPhotoAsync(stream, "hoodie.jpg", 4);

        Assert.NotNull(result);
        Assert.Equal("Чорний — худі", result!.SuggestedName);
        Assert.Equal((short)3, result.CategoryId);
        Assert.Equal((short)6, result.GarmentTypeId);
        Assert.Equal((short)1, result.PrimaryColorId);
        Assert.Equal(new short[] { 2, 6 }, result.SecondaryColorIds);
        Assert.Equal(ClothingStyle.Sport, result.Style);
        Assert.Equal(ClothingSeason.Winter | ClothingSeason.Spring | ClothingSeason.Autumn, result.Seasons);
    }

    [Fact]
    public async Task AnalyzeItemPhotoAsync_LowConfidenceFields_ReturnsNullForLowConfidenceOnly()
    {
        await using var dbContext = CreateSeededDbContext();
        var classification = new GarmentClassificationResult(
            CategoryCode: "bottom",
            GarmentTypeCode: "pants",
            StyleCode: "business",
            SeasonsMask: 15,
            PrimaryColorCode: "blue",
            SecondaryColorCodes: Array.Empty<string>(),
            CategoryConfidence: 0.60,
            GarmentTypeConfidence: 0.30,
            StyleConfidence: 0.40,
            SeasonsConfidence: 0.20);

        var sut = new ItemAutoFillService(
            dbContext,
            new StubImageProcessor(isValid: true),
            new StubClassifier(classification),
            Options.Create(new AiServiceOptions()));

        await using var stream = new MemoryStream(new byte[] { 1, 2, 3 });
        var result = await sut.AnalyzeItemPhotoAsync(stream, "item.jpg", 3);

        Assert.NotNull(result);
        Assert.Equal((short)4, result!.CategoryId);
        Assert.Null(result.GarmentTypeId);
        Assert.Null(result.Style);
        Assert.Null(result.Seasons);
        Assert.Equal((short)13, result.PrimaryColorId);
        Assert.Equal("Синій — низ", result.SuggestedName);
    }

    [Fact]
    public async Task AnalyzeItemPhotoAsync_WhenClassifierReturnsNull_ReturnsNull()
    {
        await using var dbContext = CreateSeededDbContext();
        var sut = new ItemAutoFillService(
            dbContext,
            new StubImageProcessor(isValid: true),
            new StubClassifier(null),
            Options.Create(new AiServiceOptions()));

        await using var stream = new MemoryStream(new byte[] { 1, 2 });
        var result = await sut.AnalyzeItemPhotoAsync(stream, "item.jpg", 2);

        Assert.Null(result);
    }

    [Fact]
    public async Task AnalyzeItemPhotoAsync_WhenClassifierTimesOut_ReturnsNull()
    {
        await using var dbContext = CreateSeededDbContext();
        var sut = new ItemAutoFillService(
            dbContext,
            new StubImageProcessor(isValid: true),
            new DelayedClassifier(TimeSpan.FromSeconds(5)),
            Options.Create(new AiServiceOptions { AnalyzeTimeoutSeconds = 1 }));

        await using var stream = new MemoryStream(new byte[] { 1, 2 });
        var result = await sut.AnalyzeItemPhotoAsync(stream, "slow.jpg", 2);

        Assert.Null(result);
    }

    [Fact]
    public async Task AnalyzeItemPhotoAsync_InvalidSignatureOrOversized_ThrowsInvalidOperationException()
    {
        await using var dbContext = CreateSeededDbContext();
        var sutInvalid = new ItemAutoFillService(
            dbContext,
            new StubImageProcessor(isValid: false),
            new StubClassifier(null),
            Options.Create(new AiServiceOptions()));

        await using var stream = new MemoryStream(new byte[] { 1, 2 });
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            sutInvalid.AnalyzeItemPhotoAsync(stream, "bad.txt", 2));

        var sutOversized = new ItemAutoFillService(
            dbContext,
            new StubImageProcessor(isValid: true),
            new StubClassifier(null),
            Options.Create(new AiServiceOptions()));

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            sutOversized.AnalyzeItemPhotoAsync(stream, "huge.jpg", 11 * 1024 * 1024));
    }

    private sealed class StubCurrentUserService : ICurrentUserService
    {
        public Guid? UserId => null;
        public bool IsAuthenticated => false;
    }

    private sealed class StubImageProcessor : IImageProcessorService
    {
        private readonly bool _isValid;

        public StubImageProcessor(bool isValid)
        {
            _isValid = isValid;
        }

        public bool ValidateImageSignature(Stream imageStream) => _isValid;
        public Task<ProcessedImageResult> ProcessItemPhotoAsync(Stream imageStream, CancellationToken cancellationToken = default) =>
            throw new NotSupportedException();
        public Task<byte[]> ProcessAvatarAsync(Stream imageStream, CancellationToken cancellationToken = default) =>
            throw new NotSupportedException();
    }

    private sealed class StubClassifier : IGarmentClassifierService
    {
        private readonly GarmentClassificationResult? _result;

        public StubClassifier(GarmentClassificationResult? result)
        {
            _result = result;
        }

        public Task<GarmentClassificationResult?> ClassifyAsync(byte[] imageBytes, string fileName, CancellationToken cancellationToken = default) =>
            Task.FromResult(_result);
    }

    private sealed class DelayedClassifier : IGarmentClassifierService
    {
        private readonly TimeSpan _delay;

        public DelayedClassifier(TimeSpan delay)
        {
            _delay = delay;
        }

        public async Task<GarmentClassificationResult?> ClassifyAsync(byte[] imageBytes, string fileName, CancellationToken cancellationToken = default)
        {
            await Task.Delay(_delay, cancellationToken);
            return null;
        }
    }
}
