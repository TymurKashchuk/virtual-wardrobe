using System.Security.Cryptography;
using System.Text;
using Wardrobe.Application.Common.Options;
using Wardrobe.Application.Recommendations.Models;
using Wardrobe.Application.Weather;
using Wardrobe.Domain.Entities;

namespace Wardrobe.Application.Recommendations.Engine;

public record ScoredOutfitCandidate(
    string CombinationHash,
    double Score,
    double ColorHarmonyScore,
    double StyleUnityScore,
    double FreshnessScore,
    string Explanation,
    IReadOnlyList<Item> Items
);

public record EngineGenerationResult(
    IReadOnlyList<ScoredOutfitCandidate> SelectedOutfits,
    bool HasMore
);

public static class OutfitRecommendationEngine
{
    public static EngineGenerationResult Generate(
        IReadOnlyList<Item> userItems,
        IReadOnlyDictionary<Guid, int> itemUsageCounts,
        RecommendationRequest request,
        RecommendationOptions options,
        WeatherEvaluation? weather = null)
    {
        var requestedCount = request.Count > 0 ? request.Count : options.DefaultCount;
        var excludedHashes = new HashSet<string>(
            request.ExcludeHashes ?? Array.Empty<string>(),
            StringComparer.OrdinalIgnoreCase);

        var pool = request.Style.HasValue
            ? userItems.Where(i => i.Style == request.Style.Value).ToList()
            : userItems.ToList();

        Item? anchorItem = null;
        if (request.AnchorItemId.HasValue)
        {
            anchorItem = pool.FirstOrDefault(i => i.Id == request.AnchorItemId.Value);
            if (anchorItem == null)
            {
                return new EngineGenerationResult(Array.Empty<ScoredOutfitCandidate>(), false);
            }
        }

        var tops = GetByCategory(pool, "top");
        var bottoms = GetByCategory(pool, "bottom");
        var dresses = GetByCategory(pool, "dress");
        var shoes = GetByCategory(pool, "shoes");
        var outerwears = GetByCategory(pool, "outerwear");
        var accessories = GetByCategory(pool, "accessories");

        var anchorCategory = anchorItem?.Category?.Code ?? string.Empty;
        var requireOuterwearAnchor = false;
        var requireAccessoryAnchor = false;

        if (anchorItem != null)
        {
            if (IsCategory(anchorCategory, "top"))
            {
                tops = new List<Item> { anchorItem };
                dresses = new List<Item>();
            }
            else if (IsCategory(anchorCategory, "bottom"))
            {
                bottoms = new List<Item> { anchorItem };
                dresses = new List<Item>();
            }
            else if (IsCategory(anchorCategory, "dress"))
            {
                dresses = new List<Item> { anchorItem };
                tops = new List<Item>();
                bottoms = new List<Item>();
            }
            else if (IsCategory(anchorCategory, "shoes"))
            {
                shoes = new List<Item> { anchorItem };
            }
            else if (IsCategory(anchorCategory, "outerwear"))
            {
                outerwears = new List<Item> { anchorItem };
                requireOuterwearAnchor = true;
            }
            else if (IsCategory(anchorCategory, "accessories"))
            {
                requireAccessoryAnchor = true;
            }
        }

        if (shoes.Count == 0 || ((tops.Count == 0 || bottoms.Count == 0) && dresses.Count == 0))
        {
            return new EngineGenerationResult(Array.Empty<ScoredOutfitCandidate>(), false);
        }

        var effectiveBeamWidth = Math.Min(
            100,
            Math.Max(options.BeamWidth, requestedCount + excludedHashes.Count));

        var baseBeam = BuildBaseBeam(tops, bottoms, dresses, itemUsageCounts, options, effectiveBeamWidth);
        if (baseBeam.Count == 0)
        {
            return new EngineGenerationResult(Array.Empty<ScoredOutfitCandidate>(), false);
        }

        var withShoesBeam = ExpandWithRequiredSlot(baseBeam, shoes, itemUsageCounts, options, effectiveBeamWidth);
        if (withShoesBeam.Count == 0)
        {
            return new EngineGenerationResult(Array.Empty<ScoredOutfitCandidate>(), false);
        }

        var withOuterwearBeam = ExpandWithOptionalSlot(
            withShoesBeam,
            outerwears,
            requireOuterwearAnchor,
            itemUsageCounts,
            options);

        var finalPool = ExpandWithAccessories(
            withOuterwearBeam,
            accessories,
            requireAccessoryAnchor ? anchorItem : null,
            itemUsageCounts,
            options,
            effectiveBeamWidth);

        var available = finalPool
            .GroupBy(c => c.CombinationHash, StringComparer.OrdinalIgnoreCase)
            .Select(g => ApplyWeatherScoreAdjustment(g.First(), weather))
            .Where(c => !excludedHashes.Contains(c.CombinationHash))
            .OrderByDescending(c => c.Score)
            .ThenBy(c => c.CombinationHash, StringComparer.Ordinal)
            .ToList();

        var selected = new List<ScoredOutfitCandidate>(requestedCount);
        var itemRepeats = new Dictionary<Guid, int>();

        foreach (var candidate in available)
        {
            if (selected.Count >= requestedCount)
            {
                break;
            }

            if (!RespectsDiversity(candidate.Items, itemRepeats, request.AnchorItemId, options.MaxItemRepeatsAcrossResults))
            {
                continue;
            }

            selected.Add(candidate);

            foreach (var item in candidate.Items)
            {
                itemRepeats[item.Id] = itemRepeats.GetValueOrDefault(item.Id, 0) + 1;
            }
        }

        var selectedHashes = new HashSet<string>(
            selected.Select(s => s.CombinationHash),
            StringComparer.OrdinalIgnoreCase);

        var hasMore = available.Any(c => !selectedHashes.Contains(c.CombinationHash));

        return new EngineGenerationResult(selected, hasMore);
    }

    public static string ComputeCombinationHash(IReadOnlyList<Item> items)
    {
        var sortedIds = items
            .Select(i => i.Id)
            .OrderBy(id => id)
            .Select(id => id.ToString("N"));

        var joined = string.Join(',', sortedIds);
        var hashBytes = SHA256.HashData(Encoding.UTF8.GetBytes(joined));

        return Convert.ToHexString(hashBytes).ToLowerInvariant();
    }

    private static List<ScoredOutfitCandidate> BuildBaseBeam(
        List<Item> tops,
        List<Item> bottoms,
        List<Item> dresses,
        IReadOnlyDictionary<Guid, int> itemUsageCounts,
        RecommendationOptions options,
        int beamWidth)
    {
        var candidates = new List<ScoredOutfitCandidate>();

        foreach (var top in tops)
        {
            foreach (var bottom in bottoms)
            {
                var items = new List<Item> { top, bottom };
                if (OutfitHardRulesValidator.IsValid(items, options))
                {
                    candidates.Add(ScoreCandidate(items, itemUsageCounts, options));
                }
            }
        }

        foreach (var dress in dresses)
        {
            var items = new List<Item> { dress };
            if (OutfitHardRulesValidator.IsValid(items, options))
            {
                candidates.Add(ScoreCandidate(items, itemUsageCounts, options));
            }
        }

        return TakeTopBeam(candidates, beamWidth);
    }

    private static List<ScoredOutfitCandidate> ExpandWithRequiredSlot(
        List<ScoredOutfitCandidate> currentBeam,
        List<Item> slotItems,
        IReadOnlyDictionary<Guid, int> itemUsageCounts,
        RecommendationOptions options,
        int beamWidth)
    {
        var next = new List<ScoredOutfitCandidate>();

        foreach (var candidate in currentBeam)
        {
            foreach (var item in slotItems)
            {
                var combined = new List<Item>(candidate.Items.Count + 1);
                combined.AddRange(candidate.Items);
                combined.Add(item);

                if (OutfitHardRulesValidator.IsValid(combined, options))
                {
                    next.Add(ScoreCandidate(combined, itemUsageCounts, options));
                }
            }
        }

        return TakeTopBeam(next, beamWidth);
    }

    private static List<ScoredOutfitCandidate> ExpandWithOptionalSlot(
        List<ScoredOutfitCandidate> currentBeam,
        List<Item> slotItems,
        bool requireSlot,
        IReadOnlyDictionary<Guid, int> itemUsageCounts,
        RecommendationOptions options)
    {
        if (slotItems.Count == 0)
        {
            return requireSlot ? new List<ScoredOutfitCandidate>() : currentBeam;
        }

        var next = new List<ScoredOutfitCandidate>();

        foreach (var candidate in currentBeam)
        {
            if (!requireSlot)
            {
                next.Add(candidate);
            }

            foreach (var item in slotItems)
            {
                var combined = new List<Item>(candidate.Items.Count + 1);
                combined.AddRange(candidate.Items);
                combined.Add(item);

                if (OutfitHardRulesValidator.IsValid(combined, options))
                {
                    next.Add(ScoreCandidate(combined, itemUsageCounts, options));
                }
            }
        }

        return next;
    }

    private static List<ScoredOutfitCandidate> ExpandWithAccessories(
        List<ScoredOutfitCandidate> currentBeam,
        List<Item> accessories,
        Item? requiredAccessoryAnchor,
        IReadOnlyDictionary<Guid, int> itemUsageCounts,
        RecommendationOptions options,
        int beamWidth)
    {
        if (options.MaxAccessoriesInBeam <= 0 || accessories.Count == 0)
        {
            return requiredAccessoryAnchor != null ? new List<ScoredOutfitCandidate>() : currentBeam;
        }

        var step1 = new List<ScoredOutfitCandidate>();

        if (requiredAccessoryAnchor != null)
        {
            foreach (var candidate in currentBeam)
            {
                var combined = new List<Item>(candidate.Items.Count + 1);
                combined.AddRange(candidate.Items);
                combined.Add(requiredAccessoryAnchor);

                if (OutfitHardRulesValidator.IsValid(combined, options))
                {
                    step1.Add(ScoreCandidate(combined, itemUsageCounts, options));
                }
            }
        }
        else
        {
            foreach (var candidate in currentBeam)
            {
                step1.Add(candidate);

                foreach (var accessory in accessories)
                {
                    var combined = new List<Item>(candidate.Items.Count + 1);
                    combined.AddRange(candidate.Items);
                    combined.Add(accessory);

                    if (OutfitHardRulesValidator.IsValid(combined, options))
                    {
                        step1.Add(ScoreCandidate(combined, itemUsageCounts, options));
                    }
                }
            }
        }

        if (options.MaxAccessoriesInBeam < 2)
        {
            return step1;
        }

        var step1Beam = TakeTopBeam(step1, beamWidth);
        var step2 = new List<ScoredOutfitCandidate>(step1);

        foreach (var candidate in step1Beam)
        {
            var existingAccessoryIds = candidate.Items
                .Where(i => IsCategory(i.Category?.Code, "accessories"))
                .Select(i => i.Id)
                .ToHashSet();

            if (existingAccessoryIds.Count == 0 || existingAccessoryIds.Count >= options.MaxAccessoriesInBeam)
            {
                continue;
            }

            foreach (var accessory in accessories)
            {
                if (existingAccessoryIds.Contains(accessory.Id))
                {
                    continue;
                }

                var combined = new List<Item>(candidate.Items.Count + 1);
                combined.AddRange(candidate.Items);
                combined.Add(accessory);

                if (OutfitHardRulesValidator.IsValid(combined, options))
                {
                    step2.Add(ScoreCandidate(combined, itemUsageCounts, options));
                }
            }
        }

        return step2;
    }

    private static ScoredOutfitCandidate ScoreCandidate(
        IReadOnlyList<Item> items,
        IReadOnlyDictionary<Guid, int> itemUsageCounts,
        RecommendationOptions options)
    {
        var colorResult = ColorHarmonyEvaluator.Evaluate(items, options.ColorHarmony);
        var styleScore = StyleCompatibilityEvaluator.Evaluate(items, options);

        var freshnessSum = 0.0;
        foreach (var item in items)
        {
            var usageCount = itemUsageCounts.GetValueOrDefault(item.Id, 0);
            freshnessSum += 1.0 / (1.0 + usageCount);
        }

        var freshnessScore = items.Count == 0 ? 1.0 : freshnessSum / items.Count;

        var totalScore = (options.ColorWeight * colorResult.Score) +
                         (options.StyleWeight * styleScore) +
                         (options.FreshnessWeight * freshnessScore);

        var orderedItems = items
            .OrderBy(i => i.Category?.SortOrder ?? short.MaxValue)
            .ThenBy(i => i.Id)
            .ToList();

        return new ScoredOutfitCandidate(
            ComputeCombinationHash(orderedItems),
            Math.Round(totalScore, 4),
            Math.Round(colorResult.Score, 4),
            Math.Round(styleScore, 4),
            Math.Round(freshnessScore, 4),
            colorResult.Explanation,
            orderedItems);
    }

    private static ScoredOutfitCandidate ApplyWeatherScoreAdjustment(
        ScoredOutfitCandidate candidate,
        WeatherEvaluation? weather)
    {
        if (weather == null || (weather.OuterwearScoreDelta == 0 && weather.NoOuterwearScoreDelta == 0))
        {
            return candidate;
        }

        var hasOuterwear = candidate.Items.Any(i => IsCategory(i.Category?.Code, "outerwear"));
        var delta = hasOuterwear ? weather.OuterwearScoreDelta : weather.NoOuterwearScoreDelta;
        if (delta == 0)
        {
            return candidate;
        }

        var adjustedScore = Math.Round(Math.Clamp(candidate.Score + delta, 0.0, 1.0), 4);
        return candidate with { Score = adjustedScore };
    }

    private static List<ScoredOutfitCandidate> TakeTopBeam(
        List<ScoredOutfitCandidate> candidates,
        int beamWidth)
    {
        return candidates
            .GroupBy(c => c.CombinationHash, StringComparer.OrdinalIgnoreCase)
            .Select(g => g.First())
            .OrderByDescending(c => c.Score)
            .ThenBy(c => c.CombinationHash, StringComparer.Ordinal)
            .Take(beamWidth)
            .ToList();
    }

    private static bool RespectsDiversity(
        IReadOnlyList<Item> items,
        Dictionary<Guid, int> itemRepeats,
        Guid? anchorItemId,
        int maxRepeats)
    {
        foreach (var item in items)
        {
            if (anchorItemId.HasValue && item.Id == anchorItemId.Value)
            {
                continue;
            }

            if (itemRepeats.GetValueOrDefault(item.Id, 0) >= maxRepeats)
            {
                return false;
            }
        }

        return true;
    }

    private static List<Item> GetByCategory(List<Item> items, string categoryCode)
    {
        return items
            .Where(i => IsCategory(i.Category?.Code, categoryCode))
            .ToList();
    }

    private static bool IsCategory(string? actualCode, string expectedCode)
    {
        return string.Equals(actualCode, expectedCode, StringComparison.OrdinalIgnoreCase);
    }
}
