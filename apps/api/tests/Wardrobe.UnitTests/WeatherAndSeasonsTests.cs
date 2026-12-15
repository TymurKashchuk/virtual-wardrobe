using System.Net;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Wardrobe.Application.Common.Interfaces;
using Wardrobe.Application.Common.Models;
using Wardrobe.Application.Common.Options;
using Wardrobe.Application.Items.Models;
using Wardrobe.Application.Items.Services;
using Wardrobe.Application.Items.Validators;
using Wardrobe.Application.Profile.Models;
using Wardrobe.Application.Profile.Services;
using Wardrobe.Application.Profile.Validators;
using Wardrobe.Application.Recommendations.Models;
using Wardrobe.Application.Recommendations.Services;
using Wardrobe.Application.Weather;
using Wardrobe.Application.Weather.Models;
using Wardrobe.Domain.Entities;
using Wardrobe.Domain.Enums;
using Wardrobe.Infrastructure.Persistence;
using Wardrobe.Infrastructure.Services;

namespace Wardrobe.UnitTests;

public class WeatherAndSeasonsTests
{
    private static WardrobeDbContext CreateSeededDbContext()
    {
        var options = new DbContextOptionsBuilder<WardrobeDbContext>()
            .UseInMemoryDatabase($"wardrobe_weather_tests_{Guid.NewGuid():N}")
            .Options;

        var dbContext = new WardrobeDbContext(options, new StubCurrentUserService());
        dbContext.Database.EnsureCreated();
        return dbContext;
    }

    [Theory]
    [InlineData(-15.0, ClothingSeason.Winter, 0.15, 0.0, true)]
    [InlineData(-3.0, ClothingSeason.Winter, 0.15, 0.0, true)]
    [InlineData(2.0, ClothingSeason.Winter | ClothingSeason.Autumn, 0.12, 0.0, true)]
    [InlineData(7.5, ClothingSeason.Winter | ClothingSeason.Spring | ClothingSeason.Autumn, 0.12, 0.0, true)]
    [InlineData(12.0, ClothingSeason.Spring | ClothingSeason.Autumn, 0.08, 0.0, true)]
    [InlineData(18.0, ClothingSeason.Spring | ClothingSeason.Summer | ClothingSeason.Autumn, 0.0, 0.0, false)]
    [InlineData(23.5, ClothingSeason.Summer | ClothingSeason.Spring, 0.0, 0.05, false)]
    [InlineData(29.0, ClothingSeason.Summer, 0.0, 0.10, false)]
    public void WeatherZoneClassifier_EvaluatesAllEightTemperatureZones(
        double feelsLikeC,
        ClothingSeason expectedSeasons,
        double expectedOuterwearBonus,
        double expectedNoOuterwearBonus,
        bool expectedSuggestOuterwear)
    {
        var eval = WeatherZoneClassifier.Evaluate(feelsLikeC, isPrecipitating: false);

        Assert.Equal(expectedSeasons, eval.TargetSeasons);
        Assert.Equal(expectedOuterwearBonus, eval.OuterwearScoreDelta, 4);
        Assert.Equal(expectedNoOuterwearBonus, eval.NoOuterwearScoreDelta, 4);
        Assert.Equal(expectedSuggestOuterwear, eval.SuggestOuterwear);
    }

    [Fact]
    public void WeatherZoneClassifier_PrecipitationAddsOuterwearBonusAndCancelsNoOuterwearPriority()
    {
        var eval = WeatherZoneClassifier.Evaluate(26.0, isPrecipitating: true);

        Assert.Equal(ClothingSeason.Summer, eval.TargetSeasons);
        Assert.Equal(0.10, eval.OuterwearScoreDelta, 4);
        Assert.Equal(0.0, eval.NoOuterwearScoreDelta, 4);
        Assert.True(eval.SuggestOuterwear);
        Assert.Contains("опади", eval.AdvisoryUk, StringComparison.OrdinalIgnoreCase);

        var (rainDesc, rainPrecip) = WeatherZoneClassifier.DescribeWmoCode(63);
        Assert.Equal("Дощ", rainDesc);
        Assert.True(rainPrecip);

        var (clearDesc, clearPrecip) = WeatherZoneClassifier.DescribeWmoCode(0);
        Assert.Equal("Ясно", clearDesc);
        Assert.False(clearPrecip);
    }

    [Fact]
    public async Task OpenMeteoWeatherService_CachesResponsesAndFallsBackGracefullyOnFailure()
    {
        var calls = 0;
        var handler = new StubHttpMessageHandler(_ =>
        {
            calls++;
            var json = """{"current":{"temperature_2m":12.4,"apparent_temperature":10.8,"weather_code":61}}""";
            return new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(json, Encoding.UTF8, "application/json")
            };
        });

        using var httpClient = new HttpClient(handler);
        var cache = new MemoryCache(new MemoryCacheOptions());
        var sut = new OpenMeteoWeatherService(
            httpClient,
            cache,
            Options.Create(new WeatherOptions()),
            NullLogger<OpenMeteoWeatherService>.Instance);

        var first = await sut.GetCurrentWeatherAsync(50.451, 30.523, "Київ");
        var second = await sut.GetCurrentWeatherAsync(50.454, 30.521, "Київ");

        Assert.NotNull(first);
        Assert.NotNull(second);
        Assert.Equal(1, calls); // Cached by rounded coordinates
        Assert.Equal(12.4, first!.TemperatureC);
        Assert.True(first.IsPrecipitating);

        // Failing HTTP client returns null instead of throwing
        using var failingClient = new HttpClient(new StubHttpMessageHandler(_ => throw new HttpRequestException("Network down")));
        var failingSut = new OpenMeteoWeatherService(
            failingClient,
            new MemoryCache(new MemoryCacheOptions()),
            Options.Create(new WeatherOptions()),
            NullLogger<OpenMeteoWeatherService>.Instance);

        var unavailable = await failingSut.GetCurrentWeatherAsync(50.45, 30.52, "Київ");
        Assert.Null(unavailable);
    }

    [Fact]
    public async Task ItemService_FiltersItemsBySeasonBitmask_AndValidatorRejectsInvalidSeason()
    {
        await using var dbContext = CreateSeededDbContext();
        var userId = Guid.NewGuid();

        dbContext.Items.AddRange(
            new Item { UserId = userId, CategoryId = 3, Name = "Winter Sweater", Style = ClothingStyle.Casual, Seasons = ClothingSeason.Winter, PhotoKey = "p1", ThumbKey = "t1" },
            new Item { UserId = userId, CategoryId = 3, Name = "Summer Tee", Style = ClothingStyle.Casual, Seasons = ClothingSeason.Summer, PhotoKey = "p2", ThumbKey = "t2" },
            new Item { UserId = userId, CategoryId = 3, Name = "All-Season Shirt", Style = ClothingStyle.Casual, Seasons = ClothingSeason.All, PhotoKey = "p3", ThumbKey = "t3" });
        await dbContext.SaveChangesAsync();

        var sut = new ItemService(dbContext, new NoOpImageProcessor(), new NoOpFileStorage());

        var winterOnly = await sut.GetItemsAsync(userId, new ItemFilterQuery(Seasons: ClothingSeason.Winter));
        Assert.Equal(2, winterOnly.TotalCount);
        Assert.DoesNotContain(winterOnly.Items, i => i.Name == "Summer Tee");

        var validator = new CreateItemRequestValidator();
        using var stream = new MemoryStream([1, 2, 3]);
        var invalidResult = validator.Validate(new CreateItemRequest(
            "Invalid", 3, 1, null, ClothingStyle.Casual, null, stream, "a.jpg", 3, Seasons: ClothingSeason.None));
        Assert.False(invalidResult.IsValid);
    }

    [Fact]
    public async Task ProfileService_UpdateLocationAsync_SetsAndClearsUserLocation()
    {
        await using var dbContext = CreateSeededDbContext();
        var user = new User { Email = "loc@example.com", DisplayName = "Loc User" };
        dbContext.Users.Add(user);
        await dbContext.SaveChangesAsync();

        var sut = new ProfileService(dbContext, new NoOpImageProcessor(), new NoOpFileStorage(), new PasswordHasherService());

        var updated = await sut.UpdateLocationAsync(user.Id, new UpdateLocationRequest("  Львів  ", 49.84, 24.03));
        Assert.Equal("Львів", updated.CityName);
        Assert.Equal(49.84, updated.CityLat);
        Assert.Equal(24.03, updated.CityLon);

        var cleared = await sut.UpdateLocationAsync(user.Id, new UpdateLocationRequest(null, null, null));
        Assert.Null(cleared.CityName);
        Assert.Null(cleared.CityLat);
        Assert.Null(cleared.CityLon);

        var validator = new UpdateLocationRequestValidator();
        Assert.False(validator.Validate(new UpdateLocationRequest("Київ", 120, 30)).IsValid);
        Assert.True(validator.Validate(new UpdateLocationRequest(null, null, null)).IsValid);
    }

    [Fact]
    public async Task RecommendationService_WithWeather_FiltersBySeasonBoostsOuterwearAndFallsBackWhenUnavailable()
    {
        await using var dbContext = CreateSeededDbContext();
        var user = new User { Email = "weather@example.com", DisplayName = "Weather User", CityName = "Київ", CityLat = 50.45, CityLon = 30.52 };
        dbContext.Users.Add(user);

        var winterTop = new Item { UserId = user.Id, CategoryId = 3, Name = "Winter Knit", Style = ClothingStyle.Casual, Seasons = ClothingSeason.Winter, PhotoKey = "p1", ThumbKey = "t1" };
        var summerTop = new Item { UserId = user.Id, CategoryId = 3, Name = "Summer Tank", Style = ClothingStyle.Casual, Seasons = ClothingSeason.Summer, PhotoKey = "p2", ThumbKey = "t2" };
        var jeans = new Item { UserId = user.Id, CategoryId = 4, Name = "Jeans", Style = ClothingStyle.Casual, Seasons = ClothingSeason.All, PhotoKey = "p3", ThumbKey = "t3" };
        var boots = new Item { UserId = user.Id, CategoryId = 5, Name = "Winter Boots", Style = ClothingStyle.Casual, Seasons = ClothingSeason.Winter, PhotoKey = "p4", ThumbKey = "t4" };
        var coat = new Item { UserId = user.Id, CategoryId = 1, Name = "Winter Coat", Style = ClothingStyle.Casual, Seasons = ClothingSeason.Winter, PhotoKey = "p5", ThumbKey = "t5" };

        dbContext.Items.AddRange(winterTop, summerTop, jeans, boots, coat);
        dbContext.ItemColors.AddRange(
            new ItemColor { ItemId = winterTop.Id, ColorId = 1, IsPrimary = true },
            new ItemColor { ItemId = summerTop.Id, ColorId = 1, IsPrimary = true },
            new ItemColor { ItemId = jeans.Id, ColorId = 2, IsPrimary = true },
            new ItemColor { ItemId = boots.Id, ColorId = 1, IsPrimary = true },
            new ItemColor { ItemId = coat.Id, ColorId = 1, IsPrimary = true });
        await dbContext.SaveChangesAsync();

        var weatherStub = new StubWeatherService
        {
            NextWeather = new CurrentWeatherDto("Київ", -5, -8, 71, "Сніг", true, ClothingSeason.Winter, true, "Мороз", DateTimeOffset.UtcNow)
        };

        var sut = new RecommendationService(
            dbContext,
            Options.Create(new RecommendationOptions()),
            weatherStub,
            Options.Create(new WeatherOptions()));

        var winterResult = await sut.GenerateRecommendationsAsync(user.Id, new RecommendationRequest(UseWeather: true));
        Assert.NotEmpty(winterResult.Outfits);
        Assert.NotNull(winterResult.WeatherContext);
        Assert.False(winterResult.WeatherContext!.WeatherUnavailable);
        Assert.All(winterResult.Outfits, o => Assert.DoesNotContain(o.Items, i => i.Id == summerTop.Id));
        // Top-ranked outfit in frost + snow should include the winter coat
        Assert.Contains(winterResult.Outfits[0].Items, i => i.Id == coat.Id);

        // Hot summer weather -> missing summer shoes!
        weatherStub.NextWeather = new CurrentWeatherDto("Київ", 30, 31, 0, "Ясно", false, ClothingSeason.Summer, false, "Спекотно", DateTimeOffset.UtcNow);
        var summerResult = await sut.GenerateRecommendationsAsync(user.Id, new RecommendationRequest(UseWeather: true));
        Assert.Empty(summerResult.Outfits);
        Assert.Contains(summerResult.MissingRequirements, m => m.Contains("Літо", StringComparison.OrdinalIgnoreCase));

        // Weather service unavailable -> graceful fallback to normal recommendations
        weatherStub.NextWeather = null;
        var fallbackResult = await sut.GenerateRecommendationsAsync(user.Id, new RecommendationRequest(UseWeather: true));
        Assert.NotEmpty(fallbackResult.Outfits);
        Assert.NotNull(fallbackResult.WeatherContext);
        Assert.True(fallbackResult.WeatherContext!.WeatherUnavailable);
    }

    private sealed class StubCurrentUserService : ICurrentUserService
    {
        public Guid? UserId => null;
        public bool IsAuthenticated => false;
    }

    private sealed class StubWeatherService : IWeatherService
    {
        public CurrentWeatherDto? NextWeather { get; set; }

        public Task<IReadOnlyList<CitySearchResultDto>> SearchCitiesAsync(string query, CancellationToken cancellationToken = default)
            => Task.FromResult<IReadOnlyList<CitySearchResultDto>>([]);

        public Task<CurrentWeatherDto?> GetCurrentWeatherAsync(double latitude, double longitude, string cityName, CancellationToken cancellationToken = default)
            => Task.FromResult(NextWeather);
    }

    private sealed class StubHttpMessageHandler(Func<HttpRequestMessage, HttpResponseMessage> responder) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
            => Task.FromResult(responder(request));
    }

    private sealed class NoOpImageProcessor : IImageProcessorService
    {
        public bool ValidateImageSignature(Stream stream) => true;
        public Task<ProcessedImageResult> ProcessItemPhotoAsync(Stream inputStream, CancellationToken cancellationToken = default)
            => Task.FromResult(new ProcessedImageResult([1], [1]));
        public Task<byte[]> ProcessAvatarAsync(Stream inputStream, CancellationToken cancellationToken = default)
            => Task.FromResult(new byte[] { 1 });
    }

    private sealed class NoOpFileStorage : IFileStorageService
    {
        public Task<string> SaveFileAsync(string fileKey, byte[] data, CancellationToken cancellationToken = default)
            => Task.FromResult(fileKey);
        public Task<Stream?> GetFileAsync(string fileKey, CancellationToken cancellationToken = default)
            => Task.FromResult<Stream?>(null);
        public Task DeleteFileAsync(string fileKey, CancellationToken cancellationToken = default)
            => Task.CompletedTask;
    }
}
