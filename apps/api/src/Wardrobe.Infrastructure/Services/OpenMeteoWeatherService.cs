using System.Globalization;
using System.Net.Http.Json;
using System.Text.Json.Serialization;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Wardrobe.Application.Common.Interfaces;
using Wardrobe.Application.Common.Options;
using Wardrobe.Application.Weather;
using Wardrobe.Application.Weather.Models;

namespace Wardrobe.Infrastructure.Services;

public class OpenMeteoWeatherService : IWeatherService
{
    private readonly HttpClient _httpClient;
    private readonly IMemoryCache _memoryCache;
    private readonly WeatherOptions _options;
    private readonly ILogger<OpenMeteoWeatherService> _logger;

    public OpenMeteoWeatherService(
        HttpClient httpClient,
        IMemoryCache memoryCache,
        IOptions<WeatherOptions> options,
        ILogger<OpenMeteoWeatherService> logger)
    {
        _httpClient = httpClient;
        _memoryCache = memoryCache;
        _options = options.Value;
        _logger = logger;
    }

    public async Task<IReadOnlyList<CitySearchResultDto>> SearchCitiesAsync(
        string query,
        CancellationToken cancellationToken = default)
    {
        var trimmed = query.Trim();
        if (trimmed.Length < 2)
        {
            return [];
        }

        var cacheKey = $"weather_cities:{trimmed.ToLowerInvariant()}";
        if (_memoryCache.TryGetValue<IReadOnlyList<CitySearchResultDto>>(cacheKey, out var cached) && cached != null)
        {
            return cached;
        }

        var baseUrl = _options.GeocodingBaseUrl.TrimEnd('/');
        var url = $"{baseUrl}/v1/search?name={Uri.EscapeDataString(trimmed)}&count=5&language=uk&format=json";

        try
        {
            using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
            timeoutCts.CancelAfter(TimeSpan.FromSeconds(Math.Max(1, _options.RequestTimeoutSeconds)));

            var response = await _httpClient.GetFromJsonAsync<OpenMeteoGeocodingResponse>(url, timeoutCts.Token);
            var results = response?.Results?
                .Where(r => !string.IsNullOrWhiteSpace(r.Name))
                .Select(r => new CitySearchResultDto(
                    r.Name!,
                    r.Admin1,
                    r.Country ?? string.Empty,
                    r.Latitude,
                    r.Longitude))
                .ToList()
                ?? [];

            _memoryCache.Set(cacheKey, (IReadOnlyList<CitySearchResultDto>)results, TimeSpan.FromMinutes(_options.CitySearchCacheMinutes));
            return results;
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or OperationCanceledException or System.Text.Json.JsonException)
        {
            if (cancellationToken.IsCancellationRequested)
            {
                throw;
            }

            _logger.LogWarning(ex, "Open-Meteo geocoding request failed for query '{Query}'.", trimmed);
            return [];
        }
    }

    public async Task<CurrentWeatherDto?> GetCurrentWeatherAsync(
        double latitude,
        double longitude,
        string cityName,
        CancellationToken cancellationToken = default)
    {
        var roundedLat = Math.Round(latitude, 2);
        var roundedLon = Math.Round(longitude, 2);
        var latStr = roundedLat.ToString("0.00", CultureInfo.InvariantCulture);
        var lonStr = roundedLon.ToString("0.00", CultureInfo.InvariantCulture);

        var cacheKey = $"weather_current:{latStr}:{lonStr}";
        if (_memoryCache.TryGetValue<CurrentWeatherDto>(cacheKey, out var cached) && cached != null)
        {
            return cached with { CityName = cityName };
        }

        var baseUrl = _options.ForecastBaseUrl.TrimEnd('/');
        var url = $"{baseUrl}/v1/forecast?latitude={latStr}&longitude={lonStr}&current=temperature_2m,apparent_temperature,weather_code&timezone=auto";

        try
        {
            using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
            timeoutCts.CancelAfter(TimeSpan.FromSeconds(Math.Max(1, _options.RequestTimeoutSeconds)));

            var response = await _httpClient.GetFromJsonAsync<OpenMeteoForecastResponse>(url, timeoutCts.Token);
            if (response?.Current == null)
            {
                return null;
            }

            var tempC = Math.Round(response.Current.Temperature2m, 1);
            var feelsLikeC = Math.Round(response.Current.ApparentTemperature, 1);
            var wmoCode = response.Current.WeatherCode;

            var (descriptionUk, isPrecipitating) = WeatherZoneClassifier.DescribeWmoCode(wmoCode);
            var eval = WeatherZoneClassifier.Evaluate(feelsLikeC, isPrecipitating, _options);

            var dto = new CurrentWeatherDto(
                cityName,
                tempC,
                feelsLikeC,
                wmoCode,
                descriptionUk,
                isPrecipitating,
                eval.TargetSeasons,
                eval.SuggestOuterwear,
                eval.AdvisoryUk,
                DateTimeOffset.UtcNow);

            _memoryCache.Set(cacheKey, dto, TimeSpan.FromMinutes(_options.WeatherCacheMinutes));
            return dto;
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or OperationCanceledException or System.Text.Json.JsonException)
        {
            if (cancellationToken.IsCancellationRequested)
            {
                throw;
            }

            _logger.LogWarning(ex, "Open-Meteo forecast request failed for ({Lat}, {Lon}).", latStr, lonStr);
            return null;
        }
    }

    private sealed class OpenMeteoGeocodingResponse
    {
        [JsonPropertyName("results")]
        public List<OpenMeteoCityResult>? Results { get; set; }
    }

    private sealed class OpenMeteoCityResult
    {
        [JsonPropertyName("name")]
        public string? Name { get; set; }

        [JsonPropertyName("admin1")]
        public string? Admin1 { get; set; }

        [JsonPropertyName("country")]
        public string? Country { get; set; }

        [JsonPropertyName("latitude")]
        public double Latitude { get; set; }

        [JsonPropertyName("longitude")]
        public double Longitude { get; set; }
    }

    private sealed class OpenMeteoForecastResponse
    {
        [JsonPropertyName("current")]
        public OpenMeteoCurrentData? Current { get; set; }
    }

    private sealed class OpenMeteoCurrentData
    {
        [JsonPropertyName("temperature_2m")]
        public double Temperature2m { get; set; }

        [JsonPropertyName("apparent_temperature")]
        public double ApparentTemperature { get; set; }

        [JsonPropertyName("weather_code")]
        public int WeatherCode { get; set; }
    }
}
