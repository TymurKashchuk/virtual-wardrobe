using Microsoft.EntityFrameworkCore;
using Wardrobe.Application.Common.Interfaces;
using Wardrobe.Application.Mannequins.Models;
using Wardrobe.Application.Mannequins.Services;
using Wardrobe.Domain.Entities;
using Wardrobe.Domain.Enums;
using Wardrobe.Infrastructure.Persistence;

namespace Wardrobe.UnitTests;

public class VirtualTryOnServiceTests
{
    private static WardrobeDbContext CreateDbContext(Guid userId)
    {
        var options = new DbContextOptionsBuilder<WardrobeDbContext>()
            .UseInMemoryDatabase($"wardrobe_tryon_tests_{Guid.NewGuid():N}")
            .Options;

        var dbContext = new WardrobeDbContext(options, new StubUserService(userId));
        dbContext.Database.EnsureCreated();
        return dbContext;
    }

    private static async Task<(Mannequin Mannequin, Item Item)> SeedUserDataAsync(
        WardrobeDbContext dbContext,
        InMemoryFileStorage storage,
        Guid userId)
    {
        var mannequin = new Mannequin
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            Name = "Базовий",
            BodyType = MannequinBodyType.Female,
            Appearance = MannequinAppearance.Light,
            Height = 172f
        };

        var item = new Item
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            Name = "Синя сорочка",
            CategoryId = 3,
            PhotoKey = $"items/{userId}/shirt.webp",
            ThumbKey = $"items/{userId}/shirt_thumb.webp"
        };

        dbContext.Mannequins.Add(mannequin);
        dbContext.Items.Add(item);
        await dbContext.SaveChangesAsync();

        await storage.SaveFileAsync(item.PhotoKey, new byte[] { 10, 20, 30 });
        return (mannequin, item);
    }

    [Fact]
    public async Task GenerateTryOnAsync_CachesResultByHashAndSkipsProviderOnSecondCall()
    {
        var userId = Guid.NewGuid();
        await using var dbContext = CreateDbContext(userId);
        var storage = new InMemoryFileStorage();
        var (mannequin, item) = await SeedUserDataAsync(dbContext, storage, userId);

        var aiClient = new CountingTryOnClient(new byte[] { 1, 2, 3, 4 });
        var sut = new CachedVirtualTryOnService(dbContext, storage, aiClient);

        var request = new VirtualTryOnRequest
        {
            MannequinId = mannequin.Id,
            ItemIds = new List<Guid> { item.Id }
        };

        var first = await sut.GenerateTryOnAsync(userId, request);
        var second = await sut.GenerateTryOnAsync(userId, request);

        Assert.Equal("ready", first.Status);
        Assert.False(first.FromCache);
        Assert.Equal(1, aiClient.CallCount);

        Assert.Equal("ready", second.Status);
        Assert.True(second.FromCache);
        Assert.Equal("cache", second.Provider);
        Assert.Equal(first.CacheHash, second.CacheHash);
        Assert.Equal(1, aiClient.CallCount);
    }

    [Fact]
    public async Task GenerateTryOnAsync_WithForceRegenerate_CallsProviderAgain()
    {
        var userId = Guid.NewGuid();
        await using var dbContext = CreateDbContext(userId);
        var storage = new InMemoryFileStorage();
        var (mannequin, item) = await SeedUserDataAsync(dbContext, storage, userId);

        var aiClient = new CountingTryOnClient(new byte[] { 5, 6, 7 });
        var sut = new CachedVirtualTryOnService(dbContext, storage, aiClient);

        await sut.GenerateTryOnAsync(userId, new VirtualTryOnRequest
        {
            MannequinId = mannequin.Id,
            ItemIds = new List<Guid> { item.Id }
        });

        var regenerated = await sut.GenerateTryOnAsync(userId, new VirtualTryOnRequest
        {
            MannequinId = mannequin.Id,
            ItemIds = new List<Guid> { item.Id },
            ForceRegenerate = true
        });

        Assert.False(regenerated.FromCache);
        Assert.Equal(2, aiClient.CallCount);
    }

    [Fact]
    public void ComputeCacheHash_IsOrderIndependentAndSensitiveToChanges()
    {
        var mannequin = new Mannequin
        {
            BodyType = MannequinBodyType.Male,
            Appearance = MannequinAppearance.Dark,
            Height = 180f,
            Weight = 55f
        };
        var itemA = new Item { Id = Guid.NewGuid(), PhotoKey = "a.webp" };
        var itemB = new Item { Id = Guid.NewGuid(), PhotoKey = "b.webp" };

        var hash1 = CachedVirtualTryOnService.ComputeCacheHash(mannequin, new[] { itemA, itemB });
        var hash2 = CachedVirtualTryOnService.ComputeCacheHash(mannequin, new[] { itemB, itemA });

        Assert.Equal(hash1, hash2);

        mannequin.Height = 185f;
        var hashAfterHeight = CachedVirtualTryOnService.ComputeCacheHash(mannequin, new[] { itemA, itemB });
        Assert.NotEqual(hash1, hashAfterHeight);
    }

    [Fact]
    public async Task GetTryOnStatusAndCachedImage_ReflectsCacheAndRejectsInvalidHash()
    {
        var userId = Guid.NewGuid();
        await using var dbContext = CreateDbContext(userId);
        var storage = new InMemoryFileStorage();
        var (mannequin, item) = await SeedUserDataAsync(dbContext, storage, userId);

        var aiClient = new CountingTryOnClient(new byte[] { 9, 8, 7 });
        var sut = new CachedVirtualTryOnService(dbContext, storage, aiClient);
        var req = new VirtualTryOnRequest { MannequinId = mannequin.Id, ItemIds = new List<Guid> { item.Id } };

        var before = await sut.GetTryOnStatusAsync(userId, req);
        Assert.False(before.HasImage);
        Assert.Null(before.ImageUrl);

        var generated = await sut.GenerateTryOnAsync(userId, req);
        var after = await sut.GetTryOnStatusAsync(userId, req);
        Assert.True(after.HasImage);
        Assert.Equal(generated.ImageUrl, after.ImageUrl);

        Assert.Null(await sut.GetCachedImageAsync(userId, "../etc/passwd"));
        await using var stream = await sut.GetCachedImageAsync(userId, generated.CacheHash);
        Assert.NotNull(stream);
    }

    private sealed class StubUserService : ICurrentUserService
    {
        public StubUserService(Guid userId) => UserId = userId;
        public Guid? UserId { get; }
        public bool IsAuthenticated => true;
    }

    private sealed class InMemoryFileStorage : IFileStorageService
    {
        private readonly Dictionary<string, byte[]> _files = new();

        public Task<string> SaveFileAsync(string relativePath, byte[] content, CancellationToken cancellationToken = default)
        {
            _files[relativePath] = content;
            return Task.FromResult(relativePath);
        }

        public Task<Stream?> GetFileAsync(string fileKey, CancellationToken cancellationToken = default)
        {
            if (_files.TryGetValue(fileKey, out var bytes))
            {
                return Task.FromResult<Stream?>(new MemoryStream(bytes));
            }
            return Task.FromResult<Stream?>(null);
        }

        public Task DeleteFileAsync(string fileKey, CancellationToken cancellationToken = default)
        {
            _files.Remove(fileKey);
            return Task.CompletedTask;
        }
    }

    private sealed class CountingTryOnClient : IAiTryOnClient
    {
        private readonly byte[] _resultBytes;
        public int CallCount { get; private set; }

        public CountingTryOnClient(byte[] resultBytes) => _resultBytes = resultBytes;

        public Task<AiTryOnProviderResult> GenerateTryOnAsync(
            byte[] garmentBytes,
            byte[]? personBytes,
            string bodyType,
            string appearance,
            string categoryCode,
            string garmentDescription,
            CancellationToken cancellationToken = default)
        {
            CallCount++;
            return Task.FromResult(new AiTryOnProviderResult("ok", "huggingface", _resultBytes, null));
        }
    }
}
