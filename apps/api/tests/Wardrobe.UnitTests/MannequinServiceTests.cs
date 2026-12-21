using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Wardrobe.Application.Common.Interfaces;
using Wardrobe.Application.Common.Options;
using Wardrobe.Application.Mannequins.Models;
using Wardrobe.Application.Mannequins.Services;
using Wardrobe.Domain.Entities;
using Wardrobe.Domain.Enums;
using Wardrobe.Infrastructure.Persistence;

namespace Wardrobe.UnitTests;

public class MannequinServiceTests
{
    private static WardrobeDbContext CreateDbContext(Guid? currentUserId = null)
    {
        var options = new DbContextOptionsBuilder<WardrobeDbContext>()
            .UseInMemoryDatabase($"wardrobe_mannequin_tests_{Guid.NewGuid():N}")
            .Options;

        var dbContext = new WardrobeDbContext(options, new StubUserService(currentUserId));
        dbContext.Database.EnsureCreated();
        return dbContext;
    }

    private static MannequinService CreateService(WardrobeDbContext dbContext, int maxPerUser = 10) =>
        new(dbContext, Options.Create(new MannequinOptions { MaxPerUser = maxPerUser }));

    [Fact]
    public async Task CreateMannequinAsync_FirstMannequin_AutomaticallySetsDefault()
    {
        var userId = Guid.NewGuid();
        await using var dbContext = CreateDbContext(userId);
        var sut = CreateService(dbContext);

        var first = await sut.CreateMannequinAsync(userId, new CreateMannequinRequest
        {
            Name = "Мій базовий",
            BodyType = MannequinBodyType.Male,
            Appearance = MannequinAppearance.Dark,
            Height = 182f,
            Weight = 55f,
            Shoulders = 65f,
            Waist = 48f,
            Hips = 50f
        });

        var second = await sut.CreateMannequinAsync(userId, new CreateMannequinRequest
        {
            Name = "Спортивний",
            BodyType = MannequinBodyType.Male,
            Appearance = MannequinAppearance.Light,
            Height = 180f
        });

        Assert.True(first.IsDefault);
        Assert.False(second.IsDefault);
        Assert.Equal("Мій базовий", first.Name);
        Assert.Equal(MannequinAppearance.Dark, first.Appearance);
    }

    [Fact]
    public async Task CreateMannequinAsync_WithSetAsDefault_UnsetsPreviousDefault()
    {
        var userId = Guid.NewGuid();
        await using var dbContext = CreateDbContext(userId);
        var sut = CreateService(dbContext);

        var first = await sut.CreateMannequinAsync(userId, new CreateMannequinRequest { Name = "Перший" });
        var second = await sut.CreateMannequinAsync(userId, new CreateMannequinRequest
        {
            Name = "Другий",
            SetAsDefault = true
        });

        var list = await sut.GetMannequinsAsync(userId);
        Assert.Equal(2, list.Items.Count);
        Assert.Equal(second.Id, list.Items[0].Id);
        Assert.True(list.Items[0].IsDefault);
        Assert.False(list.Items.Single(m => m.Id == first.Id).IsDefault);
    }

    [Fact]
    public async Task CreateMannequinAsync_WhenLimitReached_ThrowsInvalidOperationException()
    {
        var userId = Guid.NewGuid();
        await using var dbContext = CreateDbContext(userId);
        var sut = CreateService(dbContext, maxPerUser: 2);

        await sut.CreateMannequinAsync(userId, new CreateMannequinRequest { Name = "Один" });
        await sut.CreateMannequinAsync(userId, new CreateMannequinRequest { Name = "Два" });

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            sut.CreateMannequinAsync(userId, new CreateMannequinRequest { Name = "Три" }));
    }

    [Fact]
    public async Task GetMannequinsAsync_IsolatesByUserAndReturnsMaxPerUser()
    {
        var userA = Guid.NewGuid();
        var userB = Guid.NewGuid();
        await using var dbContext = CreateDbContext();
        var sut = CreateService(dbContext, maxPerUser: 8);

        await sut.CreateMannequinAsync(userA, new CreateMannequinRequest { Name = "Манекен A" });
        await sut.CreateMannequinAsync(userB, new CreateMannequinRequest { Name = "Манекен B" });

        var listA = await sut.GetMannequinsAsync(userA);
        Assert.Single(listA.Items);
        Assert.Equal("Манекен A", listA.Items[0].Name);
        Assert.Equal(8, listA.MaxPerUser);
    }

    [Fact]
    public async Task UpdateMannequinAsync_UpdatesFieldsAndRejectsUnknownId()
    {
        var userId = Guid.NewGuid();
        await using var dbContext = CreateDbContext(userId);
        var sut = CreateService(dbContext);

        var created = await sut.CreateMannequinAsync(userId, new CreateMannequinRequest
        {
            Name = "Старий",
            Height = 170f
        });

        var updated = await sut.UpdateMannequinAsync(userId, created.Id, new UpdateMannequinRequest
        {
            Name = "Оновлений",
            BodyType = MannequinBodyType.Male,
            Appearance = MannequinAppearance.Dark,
            Height = 185f,
            Weight = 70f,
            Shoulders = 75f,
            Waist = 60f,
            Hips = 55f
        });

        Assert.Equal("Оновлений", updated.Name);
        Assert.Equal(185f, updated.Height);
        Assert.Equal(MannequinBodyType.Male, updated.BodyType);
        Assert.Equal(MannequinAppearance.Dark, updated.Appearance);

        await Assert.ThrowsAsync<KeyNotFoundException>(() =>
            sut.UpdateMannequinAsync(userId, Guid.NewGuid(), new UpdateMannequinRequest { Name = "X" }));
    }

    [Fact]
    public async Task SetDefaultMannequinAsync_SwitchesActiveDefault()
    {
        var userId = Guid.NewGuid();
        await using var dbContext = CreateDbContext(userId);
        var sut = CreateService(dbContext);

        var first = await sut.CreateMannequinAsync(userId, new CreateMannequinRequest { Name = "Перший" });
        var second = await sut.CreateMannequinAsync(userId, new CreateMannequinRequest { Name = "Другий" });

        var promoted = await sut.SetDefaultMannequinAsync(userId, second.Id);
        Assert.True(promoted.IsDefault);

        var list = await sut.GetMannequinsAsync(userId);
        Assert.Equal(second.Id, list.Items[0].Id);
        Assert.False(list.Items.Single(m => m.Id == first.Id).IsDefault);
    }

    [Fact]
    public async Task DeleteMannequinAsync_DeletingDefaultPromotesAnotherMannequin()
    {
        var userId = Guid.NewGuid();
        await using var dbContext = CreateDbContext(userId);
        var sut = CreateService(dbContext);

        var first = await sut.CreateMannequinAsync(userId, new CreateMannequinRequest { Name = "Перший" });
        var second = await sut.CreateMannequinAsync(userId, new CreateMannequinRequest { Name = "Другий" });

        var deleted = await sut.DeleteMannequinAsync(userId, first.Id);
        Assert.True(deleted);

        var remaining = await sut.GetMannequinsAsync(userId);
        Assert.Single(remaining.Items);
        Assert.Equal(second.Id, remaining.Items[0].Id);
        Assert.True(remaining.Items[0].IsDefault);

        Assert.False(await sut.DeleteMannequinAsync(userId, Guid.NewGuid()));
    }

    [Fact]
    public async Task StubVirtualTryOnService_ValidatesOwnershipAndReturnsNotConfigured()
    {
        var userId = Guid.NewGuid();
        await using var dbContext = CreateDbContext(userId);
        var mannequinService = CreateService(dbContext);

        var mannequin = await mannequinService.CreateMannequinAsync(userId, new CreateMannequinRequest { Name = "Тест" });
        var item = new Item
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            Name = "Худі",
            CategoryId = 3,
            PhotoKey = "items/p.webp",
            ThumbKey = "items/t.webp"
        };
        dbContext.Items.Add(item);
        await dbContext.SaveChangesAsync();

        var tryOnService = new StubVirtualTryOnService(dbContext);
        var response = await tryOnService.GenerateTryOnAsync(userId, new VirtualTryOnRequest
        {
            MannequinId = mannequin.Id,
            ItemIds = new List<Guid> { item.Id }
        });

        Assert.Equal("not_configured", response.Status);
        Assert.Equal("stub", response.Provider);
        Assert.Equal(mannequin.Id, response.MannequinId);
        Assert.Single(response.ItemIds);
        Assert.Equal(item.Id, response.ItemIds[0]);

        await Assert.ThrowsAsync<KeyNotFoundException>(() =>
            tryOnService.GenerateTryOnAsync(userId, new VirtualTryOnRequest
            {
                MannequinId = Guid.NewGuid(),
                ItemIds = new List<Guid> { item.Id }
            }));
    }

    private sealed class StubUserService : ICurrentUserService
    {
        public StubUserService(Guid? userId)
        {
            UserId = userId;
            IsAuthenticated = userId.HasValue;
        }

        public Guid? UserId { get; }
        public bool IsAuthenticated { get; }
    }
}
