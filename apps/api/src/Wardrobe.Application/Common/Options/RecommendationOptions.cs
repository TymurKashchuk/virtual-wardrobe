namespace Wardrobe.Application.Common.Options;

public class RecommendationOptions
{
    public const string SectionName = "Recommendations";

    public int DefaultCount { get; set; } = 5;
    public int MaxCount { get; set; } = 10;
    public int BeamWidth { get; set; } = 30;
    public int MaxAccessoriesInBeam { get; set; } = 2;
    public int MaxAccessoriesAllowed { get; set; } = 3;
    public int MaxItemRepeatsAcrossResults { get; set; } = 2;
    public int MaxMulticolorItems { get; set; } = 1;
    public int MulticolorThreshold { get; set; } = 3;
    public int MaxDistinctPrimaryAccentColors { get; set; } = 3;

    public double ColorWeight { get; set; } = 0.5;
    public double StyleWeight { get; set; } = 0.3;
    public double FreshnessWeight { get; set; } = 0.2;

    public ColorHarmonyOptions ColorHarmony { get; set; } = new();

    public Dictionary<string, Dictionary<string, double>> StyleCompatibility { get; set; } =
        new(StringComparer.OrdinalIgnoreCase)
        {
            ["Casual"] = new(StringComparer.OrdinalIgnoreCase)
            {
                ["Casual"] = 1.0,
                ["Sport"] = 0.7,
                ["Business"] = 0.7,
                ["Evening"] = 0.4
            },
            ["Sport"] = new(StringComparer.OrdinalIgnoreCase)
            {
                ["Casual"] = 0.7,
                ["Sport"] = 1.0,
                ["Business"] = 0.0,
                ["Evening"] = 0.0
            },
            ["Business"] = new(StringComparer.OrdinalIgnoreCase)
            {
                ["Casual"] = 0.7,
                ["Sport"] = 0.0,
                ["Business"] = 1.0,
                ["Evening"] = 0.7
            },
            ["Evening"] = new(StringComparer.OrdinalIgnoreCase)
            {
                ["Casual"] = 0.4,
                ["Sport"] = 0.0,
                ["Business"] = 0.7,
                ["Evening"] = 1.0
            }
        };
}

public class ColorHarmonyOptions
{
    public double PrimaryColorsWeight { get; set; } = 0.7;
    public double AllColorsWeight { get; set; } = 0.3;

    public double AllNeutralScore { get; set; } = 0.80;
    public double SingleAccentScore { get; set; } = 1.00;
    public double TwoAccentsAnalogousScore { get; set; } = 0.85;
    public double TwoAccentsComplementaryScore { get; set; } = 0.85;
    public double TwoAccentsTriadicScore { get; set; } = 0.70;
    public double TwoAccentsOtherScore { get; set; } = 0.30;
    public double ThreeOrMoreAccentsNarrowScore { get; set; } = 0.40;
    public double ThreeOrMoreAccentsOtherScore { get; set; } = 0.10;
    public double BlackBrownPenalty { get; set; } = 0.20;

    public double AnalogousMaxHueDiff { get; set; } = 30.0;
    public double ComplementaryMinHueDiff { get; set; } = 150.0;
    public double ComplementaryMaxHueDiff { get; set; } = 210.0;
    public double TriadicMinHueDiff { get; set; } = 100.0;
    public double TriadicMaxHueDiff { get; set; } = 140.0;
    public double NarrowSpanMaxHueDiff { get; set; } = 60.0;
}
