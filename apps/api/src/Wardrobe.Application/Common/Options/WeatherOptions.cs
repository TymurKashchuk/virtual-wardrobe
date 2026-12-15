namespace Wardrobe.Application.Common.Options;

public class WeatherOptions
{
    public const string SectionName = "Weather";

    public string ForecastBaseUrl { get; set; } = "https://api.open-meteo.com";
    public string GeocodingBaseUrl { get; set; } = "https://geocoding-api.open-meteo.com";
    public int RequestTimeoutSeconds { get; set; } = 3;
    public int WeatherCacheMinutes { get; set; } = 30;
    public int CitySearchCacheMinutes { get; set; } = 60;

    // Temperature zone thresholds (feelsLikeC)
    public double SevereFrostMaxC { get; set; } = -10.0;
    public double FrostMaxC { get; set; } = 0.0;
    public double FreezingEdgeMaxC { get; set; } = 5.0;
    public double ChillyMaxC { get; set; } = 10.0;
    public double CoolMaxC { get; set; } = 15.0;
    public double MildMaxC { get; set; } = 22.0;
    public double WarmMaxC { get; set; } = 25.0;

    // Outerwear scoring adjustments
    public double FrostOuterwearBonus { get; set; } = 0.15;
    public double ChillyOuterwearBonus { get; set; } = 0.12;
    public double CoolOuterwearBonus { get; set; } = 0.08;
    public double WarmNoOuterwearBonus { get; set; } = 0.05;
    public double HotNoOuterwearBonus { get; set; } = 0.10;
    public double PrecipitationOuterwearBonus { get; set; } = 0.10;
}
