namespace Wardrobe.Application.Common.Options;

public class AiServiceOptions
{
    public const string SectionName = "AiService";

    public bool Enabled { get; set; } = true;
    public string BaseUrl { get; set; } = "http://localhost:8001";
    public int TimeoutSeconds { get; set; } = 10;
    public int AnalyzeTimeoutSeconds { get; set; } = 5;
}
