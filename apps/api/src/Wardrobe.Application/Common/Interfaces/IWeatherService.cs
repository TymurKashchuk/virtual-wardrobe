using Wardrobe.Application.Weather.Models;

namespace Wardrobe.Application.Common.Interfaces;

public interface IWeatherService
{
    Task<IReadOnlyList<CitySearchResultDto>> SearchCitiesAsync(
        string query,
        CancellationToken cancellationToken = default);

    Task<CurrentWeatherDto?> GetCurrentWeatherAsync(
        double latitude,
        double longitude,
        string cityName,
        CancellationToken cancellationToken = default);
}
