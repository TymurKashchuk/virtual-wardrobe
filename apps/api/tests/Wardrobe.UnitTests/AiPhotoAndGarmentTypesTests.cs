using Microsoft.EntityFrameworkCore;
using Wardrobe.Application.Common.Interfaces;
using Wardrobe.Application.Common.Models;
using Wardrobe.Application.Items.Models;
using Wardrobe.Application.Items.Services;
using Wardrobe.Domain.Enums;
using Wardrobe.Infrastructure.Persistence;

namespace Wardrobe.UnitTests;

public class AiPhotoAndGarmentTypesTests
{
    private static WardrobeDbContext CreateSeededDbContext()
    {
        var options = new DbContextOptionsBuilder<WardrobeDbContext>()
            .UseInMemoryDatabase($"wardrobe_ai_photo_tests_{Guid.NewGuid():N}")
            .Options;

        var dbContext = new WardrobeDbContext(options, new StubCurrentUserService());
        dbContext.Database.EnsureCreated();
        return dbContext;
    }

    private static CreateItemRequest BuildCreateRequest(
        short categoryId = 3,
        short? garmentTypeId = null,
        string name = "Test Item")
    {
        return new CreateItemRequest(
            Name: name,
            CategoryId: categoryId,
            PrimaryColorId: 1,
            SecondaryColorIds: null,
            Style: ClothingStyle.Casual,
            Notes: null,
            PhotoStream: new MemoryStream(new byte[] { 1, 2, 3, 4 }),
            PhotoFileName: "photo.jpg",
            PhotoLength: 4,
            Seasons: ClothingSeason.All,
            GarmentTypeId: garmentTypeId);
    }

    [Fact]
    public async Task DatabaseSeeding_CreatesAll15GarmentTypesWithUniqueCodes()
    {
        await using var dbContext = CreateSeededDbContext();

        var types = await dbContext.GarmentTypes.AsNoTracking().ToListAsync();

        Assert.Equal(15, types.Count);
        Assert.Equal(15, types.Select(t => t.Code).Distinct().Count());
        Assert.All(types, t => Assert.False(string.IsNullOrWhiteSpace(t.MeshKey)));
    }

    [Fact]
    public async Task CreateItemAsync_WithAiServices_SavesCutoutTextureAndAutoDetectsGarmentType()
    {
        await using var dbContext = CreateSeededDbContext();
        var storage = new RecordingFileStorage();
        var bgRemoval = new StubBackgroundRemovalService(
            cutoutBytes: new byte[] { 10, 20, 30 },
            textureBytes: new byte[] { 40, 50, 60 });
        var classifier = new StubGarmentClassifierService("hoodie");

        var sut = new ItemService(dbContext, new StubImageProcessor(), storage, bgRemoval, classifier);
        var userId = Guid.NewGuid();

        var created = await sut.CreateItemAsync(userId, BuildCreateRequest(categoryId: 3, name: "Black Hoodie"));

        Assert.True(created.HasCutout);
        Assert.Equal("hoodie", created.GarmentTypeCode);
        Assert.Equal("Худі", created.GarmentTypeNameUk);
        Assert.Contains(storage.SavedKeys, k => k.EndsWith("_cutout.webp"));
        Assert.Contains(storage.SavedKeys, k => k.EndsWith("_texture.webp"));

        var savedEntity = await dbContext.Items.FindAsync(created.Id);
        Assert.NotNull(savedEntity!.PhotoCutoutKey);
        Assert.NotNull(savedEntity.TextureKey);
    }

    [Fact]
    public async Task CreateItemAsync_WhenAiServicesUnavailable_StillSavesItemWithoutBlocking()
    {
        await using var dbContext = CreateSeededDbContext();
        var storage = new RecordingFileStorage();
        var bgRemoval = new StubBackgroundRemovalService(cutoutBytes: null, textureBytes: null);
        var classifier = new StubGarmentClassifierService(garmentTypeCode: null);

        var sut = new ItemService(dbContext, new StubImageProcessor(), storage, bgRemoval, classifier);
        var userId = Guid.NewGuid();

        var created = await sut.CreateItemAsync(userId, BuildCreateRequest(categoryId: 3, name: "Fallback Tee"));

        Assert.False(created.HasCutout);
        Assert.Null(created.GarmentTypeId);
        Assert.Null(created.GarmentTypeCode);
        Assert.Equal(2, storage.SavedKeys.Count);
    }

    [Fact]
    public async Task CreateItemAsync_GarmentTypeFromWrongCategory_ThrowsInvalidOperationException()
    {
        await using var dbContext = CreateSeededDbContext();
        var sut = new ItemService(dbContext, new StubImageProcessor(), new RecordingFileStorage());

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            sut.CreateItemAsync(Guid.NewGuid(), BuildCreateRequest(categoryId: 3, garmentTypeId: 8)));
    }

    [Fact]
    public async Task UpdateItemAsync_ManualGarmentTypeOverride_UpdatesGarmentType()
    {
        await using var dbContext = CreateSeededDbContext();
        var storage = new RecordingFileStorage();
        var classifier = new StubGarmentClassifierService("tshirt");
        var sut = new ItemService(dbContext, new StubImageProcessor(), storage, null, classifier);
        var userId = Guid.NewGuid();

        var created = await sut.CreateItemAsync(userId, BuildCreateRequest(categoryId: 3, name: "My Top"));
        Assert.Equal("tshirt", created.GarmentTypeCode);

        var updated = await sut.UpdateItemAsync(
            userId,
            created.Id,
            new UpdateItemRequest(
                Name: "My Sweater",
                CategoryId: 3,
                PrimaryColorId: 1,
                SecondaryColorIds: null,
                Style: ClothingStyle.Casual,
                Notes: null,
                GarmentTypeId: 5));

        Assert.Equal((short)5, updated.GarmentTypeId);
        Assert.Equal("sweater", updated.GarmentTypeCode);
    }

    [Fact]
    public async Task DeleteItemAsync_DeletesCutoutAndTextureFilesFromStorage()
    {
        await using var dbContext = CreateSeededDbContext();
        var storage = new RecordingFileStorage();
        var bgRemoval = new StubBackgroundRemovalService(
            cutoutBytes: new byte[] { 1, 2 },
            textureBytes: new byte[] { 3, 4 });

        var sut = new ItemService(dbContext, new StubImageProcessor(), storage, bgRemoval, null);
        var userId = Guid.NewGuid();

        var created = await sut.CreateItemAsync(userId, BuildCreateRequest(categoryId: 3, name: "To Delete"));
        await sut.DeleteItemAsync(userId, created.Id);

        Assert.Equal(4, storage.DeletedKeys.Count);
        Assert.Contains(storage.DeletedKeys, k => k.EndsWith("_cutout.webp"));
        Assert.Contains(storage.DeletedKeys, k => k.EndsWith("_texture.webp"));
    }

    [Fact]
    public async Task GetItemCutoutKeyAsync_ReturnsKeyOnlyForOwner()
    {
        await using var dbContext = CreateSeededDbContext();
        var storage = new RecordingFileStorage();
        var bgRemoval = new StubBackgroundRemovalService(
            cutoutBytes: new byte[] { 7, 8 },
            textureBytes: null);

        var sut = new ItemService(dbContext, new StubImageProcessor(), storage, bgRemoval, null);
        var ownerId = Guid.NewGuid();
        var otherUserId = Guid.NewGuid();

        var created = await sut.CreateItemAsync(ownerId, BuildCreateRequest(categoryId: 3, name: "Private Tee"));

        var ownerKey = await sut.GetItemCutoutKeyAsync(ownerId, created.Id);
        var otherKey = await sut.GetItemCutoutKeyAsync(otherUserId, created.Id);

        Assert.NotNull(ownerKey);
        Assert.Null(otherKey);
    }

    private sealed class StubCurrentUserService : ICurrentUserService
    {
        public Guid? UserId => null;
        public bool IsAuthenticated => false;
    }

    private sealed class StubImageProcessor : IImageProcessorService
    {
        public bool ValidateImageSignature(Stream imageStream) => true;

        public Task<ProcessedImageResult> ProcessItemPhotoAsync(Stream imageStream, CancellationToken cancellationToken = default) =>
            Task.FromResult(new ProcessedImageResult(new byte[] { 1, 2, 3 }, new byte[] { 4, 5 }));

        public Task<byte[]> ProcessAvatarAsync(Stream imageStream, CancellationToken cancellationToken = default) =>
            throw new NotSupportedException();
    }

    private sealed class RecordingFileStorage : IFileStorageService
    {
        public List<string> SavedKeys { get; } = new();
        public List<string> DeletedKeys { get; } = new();

        public Task<string> SaveFileAsync(string relativePath, byte[] content, CancellationToken cancellationToken = default)
        {
            SavedKeys.Add(relativePath);
            return Task.FromResult(relativePath);
        }

        public Task<Stream?> GetFileAsync(string fileKey, CancellationToken cancellationToken = default) =>
            Task.FromResult<Stream?>(new MemoryStream(new byte[] { 1 }));

        public Task DeleteFileAsync(string fileKey, CancellationToken cancellationToken = default)
        {
            DeletedKeys.Add(fileKey);
            return Task.CompletedTask;
        }
    }

    private sealed class StubBackgroundRemovalService : IBackgroundRemovalService
    {
        private readonly byte[]? _cutoutBytes;
        private readonly byte[]? _textureBytes;

        public StubBackgroundRemovalService(byte[]? cutoutBytes, byte[]? textureBytes)
        {
            _cutoutBytes = cutoutBytes;
            _textureBytes = textureBytes;
        }

        public Task<byte[]?> RemoveBackgroundAsync(byte[] imageBytes, string fileName, CancellationToken cancellationToken = default) =>
            Task.FromResult(_cutoutBytes);

        public Task<byte[]?> BuildGarmentTextureAsync(byte[] imageBytes, string fileName, CancellationToken cancellationToken = default) =>
            Task.FromResult(_textureBytes);
    }

    private sealed class StubGarmentClassifierService : IGarmentClassifierService
    {
        private readonly string? _garmentTypeCode;

        public StubGarmentClassifierService(string? garmentTypeCode)
        {
            _garmentTypeCode = garmentTypeCode;
        }

        public Task<GarmentClassificationResult?> ClassifyAsync(byte[] imageBytes, string fileName, CancellationToken cancellationToken = default)
        {
            if (_garmentTypeCode == null)
            {
                return Task.FromResult<GarmentClassificationResult?>(null);
            }

            return Task.FromResult<GarmentClassificationResult?>(
                new GarmentClassificationResult(
                    CategoryCode: "top",
                    GarmentTypeCode: _garmentTypeCode,
                    StyleCode: "casual",
                    SeasonsMask: 15,
                    PrimaryColorCode: "black",
                    SecondaryColorCodes: Array.Empty<string>(),
                    CategoryConfidence: 0.7,
                    GarmentTypeConfidence: 0.7,
                    StyleConfidence: 0.6,
                    SeasonsConfidence: 0.65));
        }
    }
}
