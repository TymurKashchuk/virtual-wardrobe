using System.Security.Cryptography;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Wardrobe.Application.Common.Interfaces;
using Wardrobe.Application.Common.Options;
using Wardrobe.Application.Outfits.Models;
using Wardrobe.Application.Outfits.Services;
using Wardrobe.Application.Outfits.Validators;
using Wardrobe.Domain.Entities;
using Wardrobe.Domain.Enums;
using Wardrobe.Infrastructure.Persistence;

namespace Wardrobe.UnitTests;

public class OutfitShareServiceTests
{
    private static WardrobeDbContext CreateSeededDbContext(ICurrentUserService? currentUserService = null)
    {
        var options = new DbContextOptionsBuilder<WardrobeDbContext>()
            .UseInMemoryDatabase($"wardrobe_share_tests_{Guid.NewGuid():N}")
            .Options;

        var dbContext = new WardrobeDbContext(options, currentUserService ?? new StubCurrentUserService(null));
        dbContext.Database.EnsureCreated();
        return dbContext;
    }

    private sealed class StubCurrentUserService(Guid? userId) : ICurrentUserService
    {
        public Guid? UserId => userId;
        public bool IsAuthenticated => userId.HasValue;
    }

    private static string ComputeSha256Hex(string rawToken)
    {
        var hashBytes = SHA256.HashData(Encoding.UTF8.GetBytes(rawToken));
        return Convert.ToHexString(hashBytes).ToLowerInvariant();
    }

    private static OutfitShareService CreateSut(WardrobeDbContext dbContext)
    {
        var appOptions = Options.Create(new AppOptions
        {
            FrontendBaseUrl = "https://wardrobe.example.com/"
        });
        return new OutfitShareService(dbContext, appOptions);
    }

    private static async Task<(User Owner, Outfit Outfit, Item Top, Item Shoes, Item UnrelatedItem)> SeedOutfitAsync(
        WardrobeDbContext dbContext)
    {
        var owner = new User
        {
            Id = Guid.NewGuid(),
            Email = "owner@example.com",
            DisplayName = "Олена",
            EmailConfirmedAt = DateTimeOffset.UtcNow
        };

        var top = new Item
        {
            Id = Guid.NewGuid(),
            UserId = owner.Id,
            CategoryId = 3,
            Name = "Біла футболка",
            Style = ClothingStyle.Casual,
            PhotoKey = $"items/{owner.Id}/top.webp",
            ThumbKey = $"items/{owner.Id}/top_thumb.webp"
        };
        top.ItemColors.Add(new ItemColor { ItemId = top.Id, ColorId = 2, IsPrimary = true });

        var shoes = new Item
        {
            Id = Guid.NewGuid(),
            UserId = owner.Id,
            CategoryId = 5,
            Name = "Чорні кросівки",
            Style = ClothingStyle.Casual,
            PhotoKey = $"items/{owner.Id}/shoes.webp",
            ThumbKey = $"items/{owner.Id}/shoes_thumb.webp"
        };
        shoes.ItemColors.Add(new ItemColor { ItemId = shoes.Id, ColorId = 1, IsPrimary = true });

        var unrelatedItem = new Item
        {
            Id = Guid.NewGuid(),
            UserId = owner.Id,
            CategoryId = 1,
            Name = "Секретна куртка",
            Style = ClothingStyle.Casual,
            PhotoKey = $"items/{owner.Id}/jacket.webp",
            ThumbKey = $"items/{owner.Id}/jacket_thumb.webp"
        };

        var outfit = new Outfit
        {
            Id = Guid.NewGuid(),
            UserId = owner.Id,
            Name = "Повсякденний лук",
            Style = ClothingStyle.Casual,
            Notes = "Приватна нотатка, яка не має потрапити назовні"
        };
        outfit.OutfitItems.Add(new OutfitItem { OutfitId = outfit.Id, ItemId = shoes.Id, Position = 1 });
        outfit.OutfitItems.Add(new OutfitItem { OutfitId = outfit.Id, ItemId = top.Id, Position = 0 });

        dbContext.Users.Add(owner);
        dbContext.Items.AddRange(top, shoes, unrelatedItem);
        dbContext.Outfits.Add(outfit);
        await dbContext.SaveChangesAsync();

        return (owner, outfit, top, shoes, unrelatedItem);
    }

    [Fact]
    public async Task CreateOrRotateShareLinkAsync_StoresOnlySha256HashAndReturnsShareUrl()
    {
        await using var dbContext = CreateSeededDbContext();
        var (owner, outfit, _, _, _) = await SeedOutfitAsync(dbContext);
        var sut = CreateSut(dbContext);

        var before = DateTimeOffset.UtcNow;
        var response = await sut.CreateOrRotateShareLinkAsync(owner.Id, outfit.Id, new CreateShareLinkRequest(24));

        Assert.False(string.IsNullOrWhiteSpace(response.Token));
        Assert.Equal($"https://wardrobe.example.com/shared/outfits/{response.Token}", response.ShareUrl);
        Assert.NotNull(response.ExpiresAt);
        Assert.InRange(response.ExpiresAt!.Value, before.AddHours(23.9), before.AddHours(24.1));

        var saved = await dbContext.OutfitShareLinks.SingleAsync();
        Assert.NotEqual(response.Token, saved.TokenHash);
        Assert.Equal(64, saved.TokenHash.Length);
        Assert.Equal(ComputeSha256Hex(response.Token), saved.TokenHash);
        Assert.Null(saved.RevokedAt);
    }

    [Fact]
    public async Task CreateOrRotateShareLinkAsync_WithNullExpiration_CreatesPermanentLink()
    {
        await using var dbContext = CreateSeededDbContext();
        var (owner, outfit, _, _, _) = await SeedOutfitAsync(dbContext);
        var sut = CreateSut(dbContext);

        var response = await sut.CreateOrRotateShareLinkAsync(owner.Id, outfit.Id, new CreateShareLinkRequest(null));

        Assert.Null(response.ExpiresAt);
        var shared = await sut.GetSharedOutfitAsync(response.Token);
        Assert.NotNull(shared);
        Assert.Null(shared!.ExpiresAt);
    }

    [Fact]
    public async Task CreateOrRotateShareLinkAsync_RotatesExistingLinkAndInvalidatesPreviousToken()
    {
        await using var dbContext = CreateSeededDbContext();
        var (owner, outfit, _, _, _) = await SeedOutfitAsync(dbContext);
        var sut = CreateSut(dbContext);

        var first = await sut.CreateOrRotateShareLinkAsync(owner.Id, outfit.Id, new CreateShareLinkRequest(24));
        var second = await sut.CreateOrRotateShareLinkAsync(owner.Id, outfit.Id, new CreateShareLinkRequest(168));

        Assert.NotEqual(first.Token, second.Token);
        Assert.Equal(1, await dbContext.OutfitShareLinks.CountAsync());
        Assert.Null(await sut.GetSharedOutfitAsync(first.Token));
        Assert.NotNull(await sut.GetSharedOutfitAsync(second.Token));
    }

    [Fact]
    public async Task CreateOrRotateShareLinkAsync_ForForeignOutfit_ThrowsKeyNotFoundException()
    {
        await using var dbContext = CreateSeededDbContext();
        var (_, outfit, _, _, _) = await SeedOutfitAsync(dbContext);
        var sut = CreateSut(dbContext);

        await Assert.ThrowsAsync<KeyNotFoundException>(() =>
            sut.CreateOrRotateShareLinkAsync(Guid.NewGuid(), outfit.Id, new CreateShareLinkRequest(24)));
    }

    [Fact]
    public async Task GetShareStatusAsync_ReflectsActiveRevokedAndExpiredStates()
    {
        await using var dbContext = CreateSeededDbContext();
        var (owner, outfit, _, _, _) = await SeedOutfitAsync(dbContext);
        var sut = CreateSut(dbContext);

        var initial = await sut.GetShareStatusAsync(owner.Id, outfit.Id);
        Assert.False(initial.IsActive);

        await sut.CreateOrRotateShareLinkAsync(owner.Id, outfit.Id, new CreateShareLinkRequest(24));
        var active = await sut.GetShareStatusAsync(owner.Id, outfit.Id);
        Assert.True(active.IsActive);
        Assert.NotNull(active.ExpiresAt);
        Assert.NotNull(active.CreatedAt);

        await sut.RevokeShareLinkAsync(owner.Id, outfit.Id);
        var revoked = await sut.GetShareStatusAsync(owner.Id, outfit.Id);
        Assert.False(revoked.IsActive);
        Assert.Null(revoked.ExpiresAt);
    }

    [Fact]
    public async Task RevokeShareLinkAsync_BlocksPublicAccessAndIsIdempotent()
    {
        await using var dbContext = CreateSeededDbContext();
        var (owner, outfit, top, _, _) = await SeedOutfitAsync(dbContext);
        var sut = CreateSut(dbContext);

        var created = await sut.CreateOrRotateShareLinkAsync(owner.Id, outfit.Id, new CreateShareLinkRequest(24));
        await sut.RevokeShareLinkAsync(owner.Id, outfit.Id);
        await sut.RevokeShareLinkAsync(owner.Id, outfit.Id);

        Assert.Null(await sut.GetSharedOutfitAsync(created.Token));
        Assert.Null(await sut.GetSharedItemThumbKeyAsync(created.Token, top.Id));
    }

    [Fact]
    public async Task GetSharedOutfitAsync_ReturnsOrderedPublicCardEvenWhenViewerIsAnotherAuthenticatedUser()
    {
        var viewerId = Guid.NewGuid();
        await using var dbContext = CreateSeededDbContext(new StubCurrentUserService(viewerId));
        var (owner, outfit, top, shoes, _) = await SeedOutfitAsync(dbContext);

        // Create share link via owner-scoped context sharing the same in-memory store
        dbContext.OutfitShareLinks.Add(new OutfitShareLink
        {
            OutfitId = outfit.Id,
            UserId = owner.Id,
            TokenHash = ComputeSha256Hex("valid-public-token"),
            ExpiresAt = DateTimeOffset.UtcNow.AddHours(24)
        });
        await dbContext.SaveChangesAsync();

        var sut = CreateSut(dbContext);
        var dto = await sut.GetSharedOutfitAsync("valid-public-token");

        Assert.NotNull(dto);
        Assert.Equal("Повсякденний лук", dto!.Name);
        Assert.Equal(ClothingStyle.Casual, dto.Style);
        Assert.Equal("Олена", dto.AuthorDisplayName);
        Assert.Equal(2, dto.Items.Count);
        Assert.Equal([top.Id, shoes.Id], dto.Items.Select(i => i.ItemId).ToArray());
        Assert.Equal("#FFFFFF", dto.Items[0].PrimaryColorHex);
        Assert.Equal($"/api/v1/shared/outfits/valid-public-token/items/{top.Id}/thumb", dto.Items[0].ThumbUrl);
    }

    [Fact]
    public async Task GetSharedOutfitAsync_WithExpiredOrUnknownToken_ReturnsNull()
    {
        await using var dbContext = CreateSeededDbContext();
        var (owner, outfit, _, _, _) = await SeedOutfitAsync(dbContext);
        dbContext.OutfitShareLinks.Add(new OutfitShareLink
        {
            OutfitId = outfit.Id,
            UserId = owner.Id,
            TokenHash = ComputeSha256Hex("expired-token"),
            ExpiresAt = DateTimeOffset.UtcNow.AddMinutes(-1)
        });
        await dbContext.SaveChangesAsync();

        var sut = CreateSut(dbContext);

        Assert.Null(await sut.GetSharedOutfitAsync("expired-token"));
        Assert.Null(await sut.GetSharedOutfitAsync("non-existent-token"));
        Assert.Null(await sut.GetSharedOutfitAsync("   "));
    }

    [Fact]
    public async Task GetSharedItemThumbKeyAsync_OnlyAllowsItemsBelongingToSharedOutfit()
    {
        await using var dbContext = CreateSeededDbContext();
        var (owner, outfit, top, _, unrelatedItem) = await SeedOutfitAsync(dbContext);
        var sut = CreateSut(dbContext);

        var created = await sut.CreateOrRotateShareLinkAsync(owner.Id, outfit.Id, new CreateShareLinkRequest(24));

        var allowedThumb = await sut.GetSharedItemThumbKeyAsync(created.Token, top.Id);
        var forbiddenThumb = await sut.GetSharedItemThumbKeyAsync(created.Token, unrelatedItem.Id);

        Assert.Equal(top.ThumbKey, allowedThumb);
        Assert.Null(forbiddenThumb);
    }

    [Theory]
    [InlineData(24, true)]
    [InlineData(168, true)]
    [InlineData(null, true)]
    [InlineData(0, false)]
    [InlineData(-24, false)]
    [InlineData(48, false)]
    public void CreateShareLinkRequestValidator_ValidatesAllowedExpirationHours(int? hours, bool expectedValid)
    {
        var validator = new CreateShareLinkRequestValidator();
        var result = validator.Validate(new CreateShareLinkRequest(hours));

        Assert.Equal(expectedValid, result.IsValid);
    }
}
