using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Wardrobe.Application.Common.Interfaces;
using Wardrobe.Application.Common.Options;
using Wardrobe.Application.Items.Models;
using Wardrobe.Application.Recommendations.Engine;
using Wardrobe.Application.Recommendations.Models;
using Wardrobe.Application.Weather;
using Wardrobe.Domain.Entities;
using Wardrobe.Domain.Enums;

namespace Wardrobe.Application.Recommendations.Services;

public class RecommendationService : IRecommendationService
{
    private readonly IWardrobeDbContext _dbContext;
    private readonly RecommendationOptions _options;
    private readonly IWeatherService? _weatherService;
    private readonly WeatherOptions _weatherOptions;

    public RecommendationService(
        IWardrobeDbContext dbContext,
        IOptions<RecommendationOptions> options,
        IWeatherService? weatherService = null,
        IOptions<WeatherOptions>? weatherOptions = null)
    {
        _dbContext = dbContext;
        _options = options.Value;
        _weatherService = weatherService;
        _weatherOptions = weatherOptions?.Value ?? new WeatherOptions();
    }

    public async Task<RecommendationResponse> GenerateRecommendationsAsync(
        Guid userId,
        RecommendationRequest request,
        CancellationToken cancellationToken = default)
    {
        var userItems = await _dbContext.Items
            .AsNoTracking()
            .Where(i => i.UserId == userId)
            .Include(i => i.Category)
            .Include(i => i.ItemColors)
                .ThenInclude(ic => ic.Color)
            .ToListAsync(cancellationToken);

        string? availabilityNotice = null;

        if (request.AnchorItemId.HasValue)
        {
            var anchorItem = userItems.FirstOrDefault(i => i.Id == request.AnchorItemId.Value);
            if (anchorItem == null)
            {
                throw new InvalidOperationException("Anchor item not found.");
            }

            if (request.Style.HasValue && anchorItem.Style != request.Style.Value)
            {
                throw new InvalidOperationException("Anchor item does not match the selected style.");
            }

            availabilityNotice = anchorItem.AvailabilityStatus switch
            {
                ItemAvailabilityStatus.InLaundry => "Опорна річ зараз у пранні — її включено до підбору за вашим вибором.",
                ItemAvailabilityStatus.Archived => "Опорна річ зараз в архіві — її включено до підбору за вашим вибором.",
                _ => null
            };
        }

        var eligibleItems = userItems
            .Where(i =>
                i.AvailabilityStatus == ItemAvailabilityStatus.Available ||
                (request.IncludeLaundry && i.AvailabilityStatus == ItemAvailabilityStatus.InLaundry) ||
                (request.AnchorItemId.HasValue && i.Id == request.AnchorItemId.Value))
            .ToList();

        WeatherEvaluation? weatherEval = null;
        WeatherContextDto? weatherContext = null;

        if (request.UseWeather)
        {
            var userLocation = await _dbContext.Users
                .AsNoTracking()
                .Where(u => u.Id == userId)
                .Select(u => new { u.CityName, u.CityLat, u.CityLon })
                .FirstOrDefaultAsync(cancellationToken);

            if (userLocation != null && userLocation.CityLat.HasValue && userLocation.CityLon.HasValue)
            {
                var cityName = string.IsNullOrWhiteSpace(userLocation.CityName)
                    ? "Моє місто"
                    : userLocation.CityName;

                var currentWeather = _weatherService == null
                    ? null
                    : await _weatherService.GetCurrentWeatherAsync(
                        userLocation.CityLat.Value,
                        userLocation.CityLon.Value,
                        cityName,
                        cancellationToken);

                if (currentWeather == null)
                {
                    weatherContext = new WeatherContextDto(
                        cityName,
                        null,
                        null,
                        null,
                        null,
                        WeatherUnavailable: true);
                }
                else
                {
                    weatherEval = WeatherZoneClassifier.Evaluate(
                        currentWeather.FeelsLikeC,
                        currentWeather.IsPrecipitating,
                        _weatherOptions);

                    var advisory = weatherEval.AdvisoryUk;
                    if (request.AnchorItemId.HasValue &&
                        currentWeather.FeelsLikeC > _weatherOptions.MildMaxC &&
                        !currentWeather.IsPrecipitating)
                    {
                        var anchor = userItems.FirstOrDefault(i => i.Id == request.AnchorItemId.Value);
                        if (anchor != null && IsCategory(anchor, "outerwear"))
                        {
                            advisory = string.IsNullOrEmpty(advisory)
                                ? "На вулиці тепло, але опорний верхній одяг включено за вашим вибором."
                                : $"{advisory} Опорний верхній одяг включено за вашим вибором.";
                        }
                    }

                    weatherContext = new WeatherContextDto(
                        currentWeather.CityName,
                        currentWeather.TemperatureC,
                        currentWeather.FeelsLikeC,
                        currentWeather.DescriptionUk,
                        advisory,
                        WeatherUnavailable: false);

                    eligibleItems = eligibleItems
                        .Where(i =>
                            (i.Seasons & weatherEval.TargetSeasons) != ClothingSeason.None ||
                            (request.AnchorItemId.HasValue && i.Id == request.AnchorItemId.Value))
                        .ToList();
                }
            }
        }

        var filteredItems = request.Style.HasValue
            ? eligibleItems.Where(i => i.Style == request.Style.Value).ToList()
            : eligibleItems;

        var missingRequirements = GetMissingRequirements(filteredItems, weatherEval?.SeasonLabelUk);
        if (missingRequirements.Count > 0)
        {
            var hasLaundryExcluded = false;
            if (!request.IncludeLaundry)
            {
                var styleMatchingLaundry = userItems.Any(i =>
                    i.AvailabilityStatus == ItemAvailabilityStatus.InLaundry &&
                    (!request.Style.HasValue || i.Style == request.Style.Value) &&
                    (weatherEval == null || (i.Seasons & weatherEval.TargetSeasons) != ClothingSeason.None));

                if (styleMatchingLaundry)
                {
                    hasLaundryExcluded = true;
                    missingRequirements.Add("Частина речей зараз у пранні — ви можете показати варіанти з їх урахуванням.");
                }
            }

            return new RecommendationResponse(
                Array.Empty<RecommendedOutfitDto>(),
                missingRequirements,
                false,
                hasLaundryExcluded,
                availabilityNotice,
                weatherContext);
        }

        var itemUsageCounts = await _dbContext.OutfitItems
            .AsNoTracking()
            .Where(oi => oi.Outfit != null && oi.Outfit.UserId == userId)
            .GroupBy(oi => oi.ItemId)
            .Select(g => new { ItemId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.ItemId, x => x.Count, cancellationToken);

        var generationResult = OutfitRecommendationEngine.Generate(
            eligibleItems,
            itemUsageCounts,
            request,
            _options,
            weatherEval);

        var outfits = generationResult.SelectedOutfits
            .Select(candidate => new RecommendedOutfitDto(
                candidate.CombinationHash,
                candidate.Score,
                candidate.ColorHarmonyScore,
                candidate.StyleUnityScore,
                candidate.FreshnessScore,
                candidate.Explanation,
                candidate.Items.Select(MapToItemDto).ToList()))
            .ToList();

        return new RecommendationResponse(
            outfits,
            Array.Empty<string>(),
            generationResult.HasMore,
            false,
            availabilityNotice,
            weatherContext);
    }

    private static List<string> GetMissingRequirements(IReadOnlyList<Item> items, string? seasonLabelUk = null)
    {
        var missing = new List<string>();
        var seasonSuffix = string.IsNullOrEmpty(seasonLabelUk) ? string.Empty : $" на сезон «{seasonLabelUk}»";

        var hasTop = items.Any(i => IsCategory(i, "top"));
        var hasBottom = items.Any(i => IsCategory(i, "bottom"));
        var hasDress = items.Any(i => IsCategory(i, "dress"));
        var hasShoes = items.Any(i => IsCategory(i, "shoes"));

        if (!hasDress && !(hasTop && hasBottom))
        {
            if (!hasTop && !hasBottom)
            {
                missing.Add($"Додайте верх і низ (або сукню){seasonSuffix}");
            }
            else if (!hasTop)
            {
                missing.Add($"Додайте річ категорії «Верх» (або сукню){seasonSuffix}");
            }
            else
            {
                missing.Add($"Додайте річ категорії «Низ» (або сукню){seasonSuffix}");
            }
        }

        if (!hasShoes)
        {
            missing.Add($"Додайте хоча б одну пару взуття{seasonSuffix}");
        }

        return missing;
    }

    private static bool IsCategory(Item item, string code)
    {
        return string.Equals(item.Category?.Code, code, StringComparison.OrdinalIgnoreCase);
    }

    private static ItemDto MapToItemDto(Item item)
    {
        var colors = item.ItemColors
            .OrderByDescending(ic => ic.IsPrimary)
            .Select(ic => new ItemColorDto(
                ic.ColorId,
                ic.Color?.Code ?? string.Empty,
                ic.Color?.NameUk ?? string.Empty,
                ic.Color?.Hex ?? string.Empty,
                ic.Color?.IsNeutral ?? false,
                ic.IsPrimary
            ))
            .ToList();

        return new ItemDto(
            item.Id,
            item.Name,
            item.CategoryId,
            item.Category?.Code ?? string.Empty,
            item.Category?.NameUk ?? string.Empty,
            item.Style,
            item.Seasons,
            item.AvailabilityStatus,
            item.Notes,
            item.PhotoKey,
            item.ThumbKey,
            colors,
            item.CreatedAt,
            item.UpdatedAt
        );
    }
}
