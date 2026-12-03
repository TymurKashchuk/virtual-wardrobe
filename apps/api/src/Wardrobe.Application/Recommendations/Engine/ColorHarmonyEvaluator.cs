using System.Globalization;
using Wardrobe.Application.Common.Options;
using Wardrobe.Domain.Entities;

namespace Wardrobe.Application.Recommendations.Engine;

public record ColorHarmonyResult(double Score, string Explanation);

public static class ColorHarmonyEvaluator
{
    public static ColorHarmonyResult Evaluate(
        IReadOnlyList<Item> items,
        ColorHarmonyOptions options)
    {
        var primaryColors = items
            .SelectMany(i => i.ItemColors)
            .Where(ic => ic.IsPrimary && ic.Color != null)
            .Select(ic => ic.Color!)
            .ToList();

        var allColors = items
            .SelectMany(i => i.ItemColors)
            .Where(ic => ic.Color != null)
            .Select(ic => ic.Color!)
            .ToList();

        var (primaryScore, explanation) = EvaluateColorSet(primaryColors, options);
        var (allScore, _) = EvaluateColorSet(allColors, options);

        var combined = (options.PrimaryColorsWeight * primaryScore) +
                       (options.AllColorsWeight * allScore);

        var clamped = Math.Clamp(combined, 0.0, 1.0);

        return new ColorHarmonyResult(clamped, explanation);
    }

    public static double HexToHue(string hex)
    {
        if (string.IsNullOrWhiteSpace(hex))
        {
            return 0.0;
        }

        var cleaned = hex.Trim().TrimStart('#');
        if (cleaned.Length != 6 ||
            !byte.TryParse(cleaned[0..2], NumberStyles.HexNumber, CultureInfo.InvariantCulture, out var rByte) ||
            !byte.TryParse(cleaned[2..4], NumberStyles.HexNumber, CultureInfo.InvariantCulture, out var gByte) ||
            !byte.TryParse(cleaned[4..6], NumberStyles.HexNumber, CultureInfo.InvariantCulture, out var bByte))
        {
            return 0.0;
        }

        var r = rByte / 255.0;
        var g = gByte / 255.0;
        var b = bByte / 255.0;

        var max = Math.Max(r, Math.Max(g, b));
        var min = Math.Min(r, Math.Min(g, b));
        var delta = max - min;

        if (delta == 0.0)
        {
            return 0.0;
        }

        double hue;
        if (max == r)
        {
            hue = 60.0 * (((g - b) / delta) % 6.0);
        }
        else if (max == g)
        {
            hue = 60.0 * (((b - r) / delta) + 2.0);
        }
        else
        {
            hue = 60.0 * (((r - g) / delta) + 4.0);
        }

        if (hue < 0.0)
        {
            hue += 360.0;
        }

        return hue;
    }

    private static (double Score, string Explanation) EvaluateColorSet(
        IReadOnlyList<Color> colors,
        ColorHarmonyOptions options)
    {
        if (colors.Count == 0)
        {
            return (options.AllNeutralScore, "Стримана нейтральна палітра");
        }

        var distinctColors = colors
            .GroupBy(c => c.Id)
            .Select(g => g.First())
            .ToList();

        var accentColors = distinctColors.Where(c => !c.IsNeutral).ToList();
        var hasNeutral = distinctColors.Any(c => c.IsNeutral);

        double score;
        string explanation;

        if (accentColors.Count == 0)
        {
            score = options.AllNeutralScore;
            explanation = "Стримана нейтральна палітра";
        }
        else if (accentColors.Count == 1)
        {
            score = options.SingleAccentScore;
            explanation = hasNeutral
                ? "Нейтральна база з одним акцентом"
                : "Монохромне поєднання в одному відтінку";
        }
        else if (accentColors.Count == 2)
        {
            var diff = CircularHueDifference(
                HexToHue(accentColors[0].Hex),
                HexToHue(accentColors[1].Hex));

            if (diff <= options.AnalogousMaxHueDiff)
            {
                score = options.TwoAccentsAnalogousScore;
                explanation = "Гармонійні споріднені відтінки";
            }
            else if (diff >= options.ComplementaryMinHueDiff && diff <= options.ComplementaryMaxHueDiff)
            {
                score = options.TwoAccentsComplementaryScore;
                explanation = "Контрастне комплементарне поєднання";
            }
            else if (diff >= options.TriadicMinHueDiff && diff <= options.TriadicMaxHueDiff)
            {
                score = options.TwoAccentsTriadicScore;
                explanation = "Збалансоване тріадне поєднання кольорів";
            }
            else
            {
                score = options.TwoAccentsOtherScore;
                explanation = "Контрастне поєднання кількох відтінків";
            }
        }
        else
        {
            var hues = accentColors.Select(c => HexToHue(c.Hex)).ToList();
            var span = MinimumHueSpan(hues);

            if (span <= options.NarrowSpanMaxHueDiff)
            {
                score = options.ThreeOrMoreAccentsNarrowScore;
                explanation = "Багатоколірний образ у близькій гамі";
            }
            else
            {
                score = options.ThreeOrMoreAccentsOtherScore;
                explanation = "Сміливе багатоколірне поєднання";
            }
        }

        var hasBlack = distinctColors.Any(c => string.Equals(c.Code, "black", StringComparison.OrdinalIgnoreCase));
        var hasBrown = distinctColors.Any(c => string.Equals(c.Code, "brown", StringComparison.OrdinalIgnoreCase));

        if (hasBlack && hasBrown)
        {
            score -= options.BlackBrownPenalty;
        }

        return (Math.Clamp(score, 0.0, 1.0), explanation);
    }

    private static double CircularHueDifference(double hueA, double hueB)
    {
        var diff = Math.Abs(hueA - hueB);
        return Math.Min(diff, 360.0 - diff);
    }

    private static double MinimumHueSpan(List<double> hues)
    {
        hues.Sort();

        var maxGap = 0.0;
        for (var i = 0; i < hues.Count - 1; i++)
        {
            var gap = hues[i + 1] - hues[i];
            if (gap > maxGap)
            {
                maxGap = gap;
            }
        }

        var wrapAroundGap = 360.0 - hues[^1] + hues[0];
        if (wrapAroundGap > maxGap)
        {
            maxGap = wrapAroundGap;
        }

        return 360.0 - maxGap;
    }
}
