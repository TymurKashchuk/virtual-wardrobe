using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Wardrobe.Application.Common.Interfaces;
using Wardrobe.Application.Common.Models;
using Wardrobe.Application.Common.Options;
using Wardrobe.Application.Items.Models;
using Wardrobe.Application.Items.Services;
using Wardrobe.Application.Items.Validators;
using Wardrobe.Application.Outfits.Models;
using Wardrobe.Application.Outfits.Services;
using Wardrobe.Application.Recommendations.Models;
using Wardrobe.Application.Recommendations.Services;
using Wardrobe.Domain.Entities;
using Wardrobe.Domain.Enums;
using Wardrobe.Infrastructure.Persistence;

namespace Wardrobe.UnitTests;

public class ItemAvailabilityTests
{
    private static WardrobeDbContext CreateSeededDbContext()
    {
        var options = new DbContextOptionsBuilder<WardrobeDbContext>()
            .UseInMemoryDatabase($"wardrobe_availability_tests_{Guid.NewGuid():N}")
            .Options;

        var dbContext = new WardrobeDbContext(options, new StubCurrentUserService());
        dbContext.Database.EnsureCreated();
        return dbContext;
    }

    private static Item CreateItem(
        Guid userId,
        short categoryId,
        string name,
        ItemAvailabilityStatus status = ItemAvailabilityStatus.Available,
        ClothingStyle style = ClothingStyle.Casual,
        short primaryColorId = 1)
    {
        var itemId = Guid.NewGuid();
        return new Item
        {
            Id = itemId,
            UserId = userId,
            CategoryId = categoryId,
            Name = name,
            Style = style,
            AvailabilityStatus = status,
            PhotoKey = $"items/{userId}/{itemId:N}.webp",
            ThumbKey = $"items/{userId}/{itemId:N}_thumb.webp",
            ItemColors = new List<ItemColor>
            {
                new() { ItemId = itemId, ColorId = primaryColorId, IsPrimary = true }
            }
        };
    }

    [Theory]
    [InlineData(ItemAvailabilityStatus.Available)]
    [InlineData(ItemAvailabilityStatus.InLaundry)]
    [InlineData(ItemAvailabilityStatus.Archived)]
    public async Task Validator_ValidStatuses_PassesValidation(ItemAvailabilityStatus status)
    {
        var validator = new UpdateItemAvailabilityRequestValidator();
        var result = await validator.ValidateAsync(new UpdateItemAvailabilityRequest(status));

        Assert.True(result.IsValid);
    }

    [Theory]
    [InlineData((ItemAvailabilityStatus)0)]
    [InlineData((ItemAvailabilityStatus)99)]
    public async Task Validator_InvalidStatuses_FailsValidation(ItemAvailabilityStatus status)
    {
        var validator = new UpdateItemAvailabilityRequestValidator();
        var result = await validator.ValidateAsync(new UpdateItemAvailabilityRequest(status));

        Assert.False(result.IsValid);
        Assert.Contains(result.Errors, e => e.PropertyName == nameof(UpdateItemAvailabilityRequest.Status));
    }

    [Fact]
    public async Task UpdateItemAvailabilityAsync_OwnItem_UpdatesStatusInDatabase()
    {
        await using var dbContext = CreateSeededDbContext();
        var userId = Guid.NewGuid();
        var item = CreateItem(userId, 3, "White Tee");
        dbContext.Items.Add(item);
        await dbContext.SaveChangesAsync();

        var sut = new ItemService(dbContext, new NoOpImageProcessor(), new NoOpFileStorage());

        var response = await sut.UpdateItemAvailabilityAsync(userId, item.Id, ItemAvailabilityStatus.InLaundry);

        Assert.Equal(item.Id, response.Id);
        Assert.Equal(ItemAvailabilityStatus.InLaundry, response.AvailabilityStatus);

        var reloaded = await dbContext.Items.FindAsync(item.Id);
        Assert.Equal(ItemAvailabilityStatus.InLaundry, reloaded!.AvailabilityStatus);
    }

    [Fact]
    public async Task UpdateItemAvailabilityAsync_OtherUsersItem_ThrowsKeyNotFoundException()
    {
        await using var dbContext = CreateSeededDbContext();
        var ownerId = Guid.NewGuid();
        var otherUserId = Guid.NewGuid();
        var item = CreateItem(ownerId, 3, "Owner Tee");
        dbContext.Items.Add(item);
        await dbContext.SaveChangesAsync();

        var sut = new ItemService(dbContext, new NoOpImageProcessor(), new NoOpFileStorage());

        await Assert.ThrowsAsync<KeyNotFoundException>(() =>
            sut.UpdateItemAvailabilityAsync(otherUserId, item.Id, ItemAvailabilityStatus.InLaundry));
    }

    [Fact]
    public async Task ClearLaundryAsync_ClearsOnlyUsersInLaundryItems_DoesNotTouchArchivedOrOtherUsers()
    {
        await using var dbContext = CreateSeededDbContext();
        var userId = Guid.NewGuid();
        var otherUserId = Guid.NewGuid();

        var laundry1 = CreateItem(userId, 3, "Laundry Tee 1", ItemAvailabilityStatus.InLaundry);
        var laundry2 = CreateItem(userId, 4, "Laundry Jeans", ItemAvailabilityStatus.InLaundry);
        var archived = CreateItem(userId, 1, "Archived Coat", ItemAvailabilityStatus.Archived);
        var otherLaundry = CreateItem(otherUserId, 3, "Other Laundry", ItemAvailabilityStatus.InLaundry);

        dbContext.Items.AddRange(laundry1, laundry2, archived, otherLaundry);
        await dbContext.SaveChangesAsync();

        var sut = new ItemService(dbContext, new NoOpImageProcessor(), new NoOpFileStorage());

        var result = await sut.ClearLaundryAsync(userId);

        Assert.Equal(2, result.UpdatedCount);
        Assert.Equal(ItemAvailabilityStatus.Available, (await dbContext.Items.FindAsync(laundry1.Id))!.AvailabilityStatus);
        Assert.Equal(ItemAvailabilityStatus.Available, (await dbContext.Items.FindAsync(laundry2.Id))!.AvailabilityStatus);
        Assert.Equal(ItemAvailabilityStatus.Archived, (await dbContext.Items.FindAsync(archived.Id))!.AvailabilityStatus);
        Assert.Equal(ItemAvailabilityStatus.InLaundry, (await dbContext.Items.FindAsync(otherLaundry.Id))!.AvailabilityStatus);
    }

    [Fact]
    public async Task GetItemsAsync_FilterByAvailabilityStatus_ReturnsMatchingItemsOnly()
    {
        await using var dbContext = CreateSeededDbContext();
        var userId = Guid.NewGuid();

        dbContext.Items.AddRange(
            CreateItem(userId, 3, "Available Tee", ItemAvailabilityStatus.Available),
            CreateItem(userId, 3, "Laundry Hoodie", ItemAvailabilityStatus.InLaundry),
            CreateItem(userId, 1, "Archived Coat", ItemAvailabilityStatus.Archived));
        await dbContext.SaveChangesAsync();

        var sut = new ItemService(dbContext, new NoOpImageProcessor(), new NoOpFileStorage());

        var laundryPage = await sut.GetItemsAsync(userId, new ItemFilterQuery(AvailabilityStatus: ItemAvailabilityStatus.InLaundry));

        Assert.Equal(1, laundryPage.TotalCount);
        Assert.Equal("Laundry Hoodie", laundryPage.Items.Single().Name);
        Assert.Equal(ItemAvailabilityStatus.InLaundry, laundryPage.Items.Single().AvailabilityStatus);
    }

    [Fact]
    public async Task GetSummaryAsync_ReturnsInLaundryAndArchivedCounts()
    {
        await using var dbContext = CreateSeededDbContext();
        var userId = Guid.NewGuid();

        dbContext.Items.AddRange(
            CreateItem(userId, 3, "Tee 1", ItemAvailabilityStatus.Available),
            CreateItem(userId, 3, "Tee 2", ItemAvailabilityStatus.InLaundry),
            CreateItem(userId, 4, "Jeans", ItemAvailabilityStatus.InLaundry),
            CreateItem(userId, 1, "Coat", ItemAvailabilityStatus.Archived));
        await dbContext.SaveChangesAsync();

        var sut = new ItemService(dbContext, new NoOpImageProcessor(), new NoOpFileStorage());

        var summary = await sut.GetSummaryAsync(userId);

        Assert.Equal(4, summary.TotalCount);
        Assert.Equal(2, summary.InLaundryCount);
        Assert.Equal(1, summary.ArchivedCount);
    }

    [Fact]
    public async Task OutfitService_ReflectsUnavailableItemsCountAndItemAvailabilityStatuses()
    {
        await using var dbContext = CreateSeededDbContext();
        var userId = Guid.NewGuid();

        var top = CreateItem(userId, 3, "Top", ItemAvailabilityStatus.InLaundry);
        var bottom = CreateItem(userId, 4, "Bottom", ItemAvailabilityStatus.Available);
        var jacket = CreateItem(userId, 1, "Jacket", ItemAvailabilityStatus.Archived);
        dbContext.Items.AddRange(top, bottom, jacket);
        await dbContext.SaveChangesAsync();

        var outfitService = new OutfitService(dbContext);
        var created = await outfitService.CreateOutfitAsync(
            userId,
            new CreateOutfitRequest("Test Outfit", new[] { top.Id, bottom.Id, jacket.Id }));

        var paged = await outfitService.GetOutfitsAsync(userId, new OutfitFilterQuery());
        var summary = paged.Items.Single();

        Assert.Equal(2, summary.UnavailableItemsCount);
        Assert.Equal(ItemAvailabilityStatus.InLaundry, created.Items.Single(i => i.ItemId == top.Id).AvailabilityStatus);
        Assert.Equal(ItemAvailabilityStatus.Available, created.Items.Single(i => i.ItemId == bottom.Id).AvailabilityStatus);
        Assert.Equal(ItemAvailabilityStatus.Archived, created.Items.Single(i => i.ItemId == jacket.Id).AvailabilityStatus);
    }

    [Fact]
    public async Task Recommendations_ExcludesInLaundryByDefault_SetsHasLaundryExcludedWhenBaseMissing()
    {
        await using var dbContext = CreateSeededDbContext();
        var userId = Guid.NewGuid();

        dbContext.Items.AddRange(
            CreateItem(userId, 3, "White Tee", ItemAvailabilityStatus.Available, ClothingStyle.Casual, 2),
            CreateItem(userId, 4, "Black Jeans", ItemAvailabilityStatus.InLaundry, ClothingStyle.Casual, 1),
            CreateItem(userId, 5, "White Sneakers", ItemAvailabilityStatus.Available, ClothingStyle.Casual, 2));
        await dbContext.SaveChangesAsync();

        var sut = new RecommendationService(dbContext, Options.Create(new RecommendationOptions()));

        var response = await sut.GenerateRecommendationsAsync(userId, new RecommendationRequest());

        Assert.Empty(response.Outfits);
        Assert.True(response.HasLaundryExcluded);
        Assert.Contains(response.MissingRequirements, m => m.Contains("пранні"));
    }

    [Fact]
    public async Task Recommendations_IncludeLaundryTrue_UsesLaundryItemsButNeverArchived()
    {
        await using var dbContext = CreateSeededDbContext();
        var userId = Guid.NewGuid();

        var laundryJeans = CreateItem(userId, 4, "Black Jeans", ItemAvailabilityStatus.InLaundry, ClothingStyle.Casual, 1);
        var archivedJacket = CreateItem(userId, 1, "Archived Jacket", ItemAvailabilityStatus.Archived, ClothingStyle.Casual, 1);

        dbContext.Items.AddRange(
            CreateItem(userId, 3, "White Tee", ItemAvailabilityStatus.Available, ClothingStyle.Casual, 2),
            laundryJeans,
            archivedJacket,
            CreateItem(userId, 5, "White Sneakers", ItemAvailabilityStatus.Available, ClothingStyle.Casual, 2));
        await dbContext.SaveChangesAsync();

        var sut = new RecommendationService(dbContext, Options.Create(new RecommendationOptions()));

        var response = await sut.GenerateRecommendationsAsync(
            userId,
            new RecommendationRequest(IncludeLaundry: true));

        Assert.NotEmpty(response.Outfits);
        Assert.False(response.HasLaundryExcluded);
        Assert.All(response.Outfits, o => Assert.Contains(o.Items, i => i.Id == laundryJeans.Id));
        Assert.All(response.Outfits, o => Assert.DoesNotContain(o.Items, i => i.Id == archivedJacket.Id));
    }

    [Fact]
    public async Task Recommendations_AnchorItemInLaundry_IncludesAnchorAndReturnsNotice()
    {
        await using var dbContext = CreateSeededDbContext();
        var userId = Guid.NewGuid();

        var laundryTee = CreateItem(userId, 3, "Favorite Tee", ItemAvailabilityStatus.InLaundry, ClothingStyle.Casual, 2);

        dbContext.Items.AddRange(
            laundryTee,
            CreateItem(userId, 4, "Black Jeans", ItemAvailabilityStatus.Available, ClothingStyle.Casual, 1),
            CreateItem(userId, 5, "White Sneakers", ItemAvailabilityStatus.Available, ClothingStyle.Casual, 2));
        await dbContext.SaveChangesAsync();

        var sut = new RecommendationService(dbContext, Options.Create(new RecommendationOptions()));

        var response = await sut.GenerateRecommendationsAsync(
            userId,
            new RecommendationRequest(AnchorItemId: laundryTee.Id));

        Assert.NotEmpty(response.Outfits);
        Assert.NotNull(response.AvailabilityNotice);
        Assert.Contains("пранні", response.AvailabilityNotice);
        Assert.All(response.Outfits, o => Assert.Contains(o.Items, i => i.Id == laundryTee.Id));
    }

    private sealed class StubCurrentUserService : ICurrentUserService
    {
        public Guid? UserId => null;
        public bool IsAuthenticated => false;
    }

    private sealed class NoOpImageProcessor : IImageProcessorService
    {
        public bool ValidateImageSignature(Stream imageStream) => true;
        public Task<ProcessedImageResult> ProcessItemPhotoAsync(Stream imageStream, CancellationToken cancellationToken = default) =>
            throw new NotSupportedException();
        public Task<byte[]> ProcessAvatarAsync(Stream imageStream, CancellationToken cancellationToken = default) =>
            throw new NotSupportedException();
    }

    private sealed class NoOpFileStorage : IFileStorageService
    {
        public Task<string> SaveFileAsync(string relativePath, byte[] content, CancellationToken cancellationToken = default) =>
            throw new NotSupportedException();
        public Task<Stream?> GetFileAsync(string fileKey, CancellationToken cancellationToken = default) =>
            throw new NotSupportedException();
        public Task DeleteFileAsync(string fileKey, CancellationToken cancellationToken = default) =>
            Task.CompletedTask;
    }
}
