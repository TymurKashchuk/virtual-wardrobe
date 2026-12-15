using Wardrobe.Domain.Enums;

namespace Wardrobe.Application.Weather.Models;

public record CurrentWeatherDto(
    string CityName,
    double TemperatureC,
    double FeelsLikeC,
    int WeatherCode,
    string DescriptionUk,
    bool IsPrecipitating,
    ClothingSeason RecommendedSeasons,
    bool SuggestOuterwear,
    string? AdvisoryUk,
    DateTimeOffset FetchedAt
);
