namespace Wardrobe.Application.Weather.Models;

public record CitySearchResultDto(
    string Name,
    string? Admin1,
    string Country,
    double Latitude,
    double Longitude
);
