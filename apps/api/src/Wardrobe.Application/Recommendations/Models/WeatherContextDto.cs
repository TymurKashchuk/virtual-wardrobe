namespace Wardrobe.Application.Recommendations.Models;

public record WeatherContextDto(
    string? CityName,
    double? TemperatureC,
    double? FeelsLikeC,
    string? DescriptionUk,
    string? AdvisoryUk,
    bool WeatherUnavailable = false
);
