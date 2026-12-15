using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Wardrobe.Application.Common.Interfaces;
using Wardrobe.Application.Weather.Models;

namespace Wardrobe.Api.Controllers;

[Authorize]
[ApiController]
[Route("api/v1/weather")]
public class WeatherController : ControllerBase
{
    private readonly IWeatherService _weatherService;
    private readonly IWardrobeDbContext _dbContext;
    private readonly ICurrentUserService _currentUserService;

    public WeatherController(
        IWeatherService weatherService,
        IWardrobeDbContext dbContext,
        ICurrentUserService currentUserService)
    {
        _weatherService = weatherService;
        _dbContext = dbContext;
        _currentUserService = currentUserService;
    }

    [HttpGet("cities")]
    [ProducesResponseType(typeof(IReadOnlyList<CitySearchResultDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> SearchCities(
        [FromQuery] string? q,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(q) || q.Trim().Length < 2)
        {
            return Ok(Array.Empty<CitySearchResultDto>());
        }

        var results = await _weatherService.SearchCitiesAsync(q, cancellationToken);
        return Ok(results);
    }

    [HttpGet("current")]
    [ProducesResponseType(typeof(CurrentWeatherDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status503ServiceUnavailable)]
    public async Task<IActionResult> GetCurrentWeather(
        [FromQuery] double? lat,
        [FromQuery] double? lon,
        [FromQuery] string? cityName,
        CancellationToken cancellationToken)
    {
        var userId = _currentUserService.UserId;
        if (userId == null)
        {
            return Unauthorized();
        }

        double targetLat;
        double targetLon;
        string targetCity;

        if (lat.HasValue && lon.HasValue)
        {
            if (lat.Value < -90 || lat.Value > 90 || lon.Value < -180 || lon.Value > 180)
            {
                return BadRequest(new { message = "Coordinates are out of valid range." });
            }

            targetLat = lat.Value;
            targetLon = lon.Value;
            targetCity = string.IsNullOrWhiteSpace(cityName) ? "Поточна локація" : cityName.Trim();
        }
        else
        {
            var user = await _dbContext.Users
                .AsNoTracking()
                .Where(u => u.Id == userId.Value)
                .Select(u => new { u.CityName, u.CityLat, u.CityLon })
                .FirstOrDefaultAsync(cancellationToken);

            if (user == null || !user.CityLat.HasValue || !user.CityLon.HasValue)
            {
                return BadRequest(new { error = "location_not_set", message = "User location is not configured." });
            }

            targetLat = user.CityLat.Value;
            targetLon = user.CityLon.Value;
            targetCity = string.IsNullOrWhiteSpace(user.CityName) ? "Моє місто" : user.CityName;
        }

        var weather = await _weatherService.GetCurrentWeatherAsync(
            targetLat,
            targetLon,
            targetCity,
            cancellationToken);

        if (weather == null)
        {
            return StatusCode(StatusCodes.Status503ServiceUnavailable, new
            {
                error = "weather_unavailable",
                message = "Weather service is temporarily unavailable."
            });
        }

        return Ok(weather);
    }
}
