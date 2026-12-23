namespace Wardrobe.Application.Common.Options;

public class TryOnOptions
{
    public const string SectionName = "TryOn";

    public bool Enabled { get; set; } = true;
    public int TimeoutSeconds { get; set; } = 110;
    public int MaxCachedPerUser { get; set; } = 50;
}
