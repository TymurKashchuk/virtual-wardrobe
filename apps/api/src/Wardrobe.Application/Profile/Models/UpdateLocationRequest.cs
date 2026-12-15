namespace Wardrobe.Application.Profile.Models;

public record UpdateLocationRequest(
    string? CityName,
    double? Latitude,
    double? Longitude
);
