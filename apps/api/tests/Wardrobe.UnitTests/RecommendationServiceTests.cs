using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Wardrobe.Application.Common.Interfaces;
using Wardrobe.Application.Common.Options;
using Wardrobe.Application.Recommendations.Models;
using Wardrobe.Application.Recommendations.Services;
using Wardrobe.Application.Recommendations.Validators;
using Wardrobe.Domain.Entities;
using Wardrobe.Domain.Enums;
using Wardrobe.Infrastructure.Persistence;

namespace Wardrobe.UnitTests;

public class RecommendationServiceTests
{
    private static WardrobeDbContext CreateSeededDbContext()
    {
        var options = new DbContextOptionsBuilder<WardrobeDbContext>()
            .UseInMemoryDatabase($"wardrobe_recommendation_tests_{Guid.NewGuid():N}")
            .Options;

        var dbContext = new WardrobeDbContext(options, new StubCurrentUserService());
        dbContext.Database.EnsureCreated();
        return dbContext;
    }

    private sealed class StubCurrentUserService : ICurrentUserService
    {
        public Guid? UserId => null;
        public bool IsAuthenticated => false;
    }

    private static Item CreateItem(
        Guid userId,
        short categoryId,
        short primaryColorId,
        ClothingStyle style,
        string name)
    {
        var itemId = Guid.NewGuid();
        return new Item
        {
            Id = itemId,
            UserId = userId,
            CategoryId = categoryId,
            Name = name,
            Style = style,
            PhotoKey = $"items/{userId}/{itemId:N}.webp",
            ThumbKey = $"items/{userId}/{itemId:N}_thumb.webp",
            ItemColors = new List<ItemColor>
            {
                new()
                {
                    ItemId = itemId,
                    ColorId = primaryColorId,
                    IsPrimary = true
                }
            }
        };
    }

    private static RecommendationService CreateService(WardrobeDbContext dbContext)
    {
        return new RecommendationService(dbContext, Options.Create(new RecommendationOptions()));
    }

    [Fact]
    public async Task Validator_InvalidCountAndEmptyAnchor_FailsValidation()
    {
        var validator = new RecommendationRequestValidator(Options.Create(new RecommendationOptions()));
        var request = new RecommendationRequest(
            Style: null,
            AnchorItemId: Guid.Empty,
            ExcludeHashes: new[] { "" },
            Count: 99);

        var result = await validator.ValidateAsync(request);

        Assert.False(result.IsValid);
        Assert.Contains(result.Errors, e => e.PropertyName == nameof(RecommendationRequest.Count));
        Assert.Contains(result.Errors, e => e.PropertyName == nameof(RecommendationRequest.AnchorItemId));
    }

    [Fact]
    public async Task GenerateRecommendationsAsync_MissingBaseCategories_ReturnsMissingRequirements()
    {
        await using var dbContext = CreateSeededDbContext();
        var userId = Guid.NewGuid();
        dbContext.Items.Add(CreateItem(userId, 3, 2, ClothingStyle.Casual, "White Tee"));
        await dbContext.SaveChangesAsync();

        var service = CreateService(dbContext);
        var response = await service.GenerateRecommendationsAsync(userId, new RecommendationRequest());

        Assert.Empty(response.Outfits);
        Assert.False(response.HasMore);
        Assert.Equal(2, response.MissingRequirements.Count);
        Assert.Contains(response.MissingRequirements, m => m.Contains("Низ"));
        Assert.Contains(response.MissingRequirements, m => m.Contains("взуття"));
    }

    [Fact]
    public async Task GenerateRecommendationsAsync_FullWardrobe_ReturnsUpToFiveDiverseOutfits()
    {
        await using var dbContext = CreateSeededDbContext();
        var userId = Guid.NewGuid();

        dbContext.Items.AddRange(
            CreateItem(userId, 3, 2, ClothingStyle.Casual, "White Tee"),
            CreateItem(userId, 3, 1, ClothingStyle.Casual, "Black Shirt"),
            CreateItem(userId, 3, 13, ClothingStyle.Casual, "Blue Polo"),
            CreateItem(userId, 4, 1, ClothingStyle.Casual, "Black Jeans"),
            CreateItem(userId, 4, 4, ClothingStyle.Casual, "Beige Chinos"),
            CreateItem(userId, 4, 3, ClothingStyle.Casual, "Grey Trousers"),
            CreateItem(userId, 5, 2, ClothingStyle.Casual, "White Sneakers"),
            CreateItem(userId, 5, 1, ClothingStyle.Casual, "Black Boots"),
            CreateItem(userId, 5, 3, ClothingStyle.Casual, "Grey Loafers"),
            CreateItem(userId, 1, 1, ClothingStyle.Casual, "Black Jacket"));
        await dbContext.SaveChangesAsync();

        var service = CreateService(dbContext);
        var response = await service.GenerateRecommendationsAsync(userId, new RecommendationRequest(Count: 5));

        Assert.Empty(response.MissingRequirements);
        Assert.Equal(5, response.Outfits.Count);
        Assert.True(response.HasMore);

        var itemRepeats = new Dictionary<Guid, int>();
        foreach (var outfit in response.Outfits)
        {
            Assert.False(string.IsNullOrWhiteSpace(outfit.CombinationHash));
            Assert.False(string.IsNullOrWhiteSpace(outfit.Explanation));
            Assert.Contains(outfit.Items, i => i.CategoryCode == "shoes");
            Assert.True(
                outfit.Items.Any(i => i.CategoryCode == "dress") ||
                (outfit.Items.Any(i => i.CategoryCode == "top") && outfit.Items.Any(i => i.CategoryCode == "bottom")));

            foreach (var item in outfit.Items)
            {
                itemRepeats[item.Id] = itemRepeats.GetValueOrDefault(item.Id, 0) + 1;
            }
        }

        Assert.All(itemRepeats.Values, count => Assert.True(count <= 2));
    }

    [Fact]
    public async Task GenerateRecommendationsAsync_WithExcludeHashes_ReturnsNewCombinations()
    {
        await using var dbContext = CreateSeededDbContext();
        var userId = Guid.NewGuid();

        dbContext.Items.AddRange(
            CreateItem(userId, 3, 2, ClothingStyle.Casual, "White Tee"),
            CreateItem(userId, 3, 13, ClothingStyle.Casual, "Blue Tee"),
            CreateItem(userId, 4, 1, ClothingStyle.Casual, "Black Jeans"),
            CreateItem(userId, 4, 4, ClothingStyle.Casual, "Beige Pants"),
            CreateItem(userId, 5, 2, ClothingStyle.Casual, "White Sneakers"),
            CreateItem(userId, 5, 1, ClothingStyle.Casual, "Black Sneakers"));
        await dbContext.SaveChangesAsync();

        var service = CreateService(dbContext);
        var firstBatch = await service.GenerateRecommendationsAsync(userId, new RecommendationRequest(Count: 2));
        var excludedHashes = firstBatch.Outfits.Select(o => o.CombinationHash).ToList();

        var secondBatch = await service.GenerateRecommendationsAsync(
            userId,
            new RecommendationRequest(ExcludeHashes: excludedHashes, Count: 2));

        Assert.NotEmpty(secondBatch.Outfits);
        Assert.All(secondBatch.Outfits, o => Assert.DoesNotContain(o.CombinationHash, excludedHashes));
    }

    [Fact]
    public async Task GenerateRecommendationsAsync_WithStyleFilter_UsesOnlyMatchingStyleItems()
    {
        await using var dbContext = CreateSeededDbContext();
        var userId = Guid.NewGuid();

        dbContext.Items.AddRange(
            CreateItem(userId, 3, 2, ClothingStyle.Business, "White Shirt"),
            CreateItem(userId, 4, 1, ClothingStyle.Business, "Black Suit Pants"),
            CreateItem(userId, 5, 1, ClothingStyle.Business, "Oxford Shoes"),
            CreateItem(userId, 3, 13, ClothingStyle.Sport, "Sport Jersey"),
            CreateItem(userId, 4, 3, ClothingStyle.Sport, "Track Pants"),
            CreateItem(userId, 5, 2, ClothingStyle.Sport, "Running Shoes"));
        await dbContext.SaveChangesAsync();

        var service = CreateService(dbContext);
        var response = await service.GenerateRecommendationsAsync(
            userId,
            new RecommendationRequest(Style: ClothingStyle.Business, Count: 5));

        Assert.Single(response.Outfits);
        Assert.All(response.Outfits[0].Items, i => Assert.Equal(ClothingStyle.Business, i.Style));
    }

    [Fact]
    public async Task GenerateRecommendationsAsync_WithAnchorItem_IncludesAnchorInEveryOutfit()
    {
        await using var dbContext = CreateSeededDbContext();
        var userId = Guid.NewGuid();

        var anchorTop = CreateItem(userId, 3, 13, ClothingStyle.Casual, "Favorite Blue Hoodie");
        dbContext.Items.AddRange(
            anchorTop,
            CreateItem(userId, 3, 2, ClothingStyle.Casual, "Other Tee"),
            CreateItem(userId, 4, 1, ClothingStyle.Casual, "Black Jeans"),
            CreateItem(userId, 4, 4, ClothingStyle.Casual, "Beige Chinos"),
            CreateItem(userId, 5, 2, ClothingStyle.Casual, "White Sneakers"),
            CreateItem(userId, 5, 3, ClothingStyle.Casual, "Grey Sneakers"));
        await dbContext.SaveChangesAsync();

        var service = CreateService(dbContext);
        var response = await service.GenerateRecommendationsAsync(
            userId,
            new RecommendationRequest(AnchorItemId: anchorTop.Id, Count: 4));

        Assert.NotEmpty(response.Outfits);
        Assert.All(response.Outfits, outfit => Assert.Contains(outfit.Items, i => i.Id == anchorTop.Id));
    }

    [Fact]
    public async Task GenerateRecommendationsAsync_NonExistentAnchor_ThrowsInvalidOperationException()
    {
        await using var dbContext = CreateSeededDbContext();
        var userId = Guid.NewGuid();
        var service = CreateService(dbContext);

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.GenerateRecommendationsAsync(
                userId,
                new RecommendationRequest(AnchorItemId: Guid.NewGuid())));
    }

    [Fact]
    public async Task GenerateRecommendationsAsync_RanksFresherUnusedItemsHigher()
    {
        await using var dbContext = CreateSeededDbContext();
        var userId = Guid.NewGuid();

        var heavilyUsedTop = CreateItem(userId, 3, 2, ClothingStyle.Casual, "Used White Tee");
        var freshTop = CreateItem(userId, 3, 2, ClothingStyle.Casual, "Fresh White Tee");
        var bottom = CreateItem(userId, 4, 13, ClothingStyle.Casual, "Blue Jeans");
        var shoes = CreateItem(userId, 5, 2, ClothingStyle.Casual, "White Sneakers");

        dbContext.Items.AddRange(heavilyUsedTop, freshTop, bottom, shoes);

        for (var i = 0; i < 3; i++)
        {
            var outfitId = Guid.NewGuid();
            dbContext.Outfits.Add(new Outfit
            {
                Id = outfitId,
                UserId = userId,
                Name = $"Saved Outfit {i}",
                Source = OutfitSource.Manual,
                OutfitItems = new List<OutfitItem>
                {
                    new() { OutfitId = outfitId, ItemId = heavilyUsedTop.Id, Position = 0 },
                    new() { OutfitId = outfitId, ItemId = bottom.Id, Position = 1 }
                }
            });
        }

        await dbContext.SaveChangesAsync();

        var service = CreateService(dbContext);
        var response = await service.GenerateRecommendationsAsync(userId, new RecommendationRequest(Count: 2));

        Assert.Equal(2, response.Outfits.Count);
        Assert.Contains(response.Outfits[0].Items, i => i.Id == freshTop.Id);
        Assert.True(response.Outfits[0].FreshnessScore > response.Outfits[1].FreshnessScore);
        Assert.True(response.Outfits[0].Score > response.Outfits[1].Score);
    }
}
