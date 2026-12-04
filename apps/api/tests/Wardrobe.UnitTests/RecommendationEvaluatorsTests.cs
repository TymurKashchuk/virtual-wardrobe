using Wardrobe.Application.Common.Options;
using Wardrobe.Application.Recommendations.Engine;
using Wardrobe.Domain.Entities;
using Wardrobe.Domain.Enums;

namespace Wardrobe.UnitTests;

public class RecommendationEvaluatorsTests
{
    private static readonly RecommendationOptions DefaultOptions = new();

    private static Color MakeColor(short id, string code, string hex, bool isNeutral) =>
        new()
        {
            Id = id,
            Code = code,
            NameUk = code,
            Hex = hex,
            IsNeutral = isNeutral
        };

    private static Item MakeItem(
        string categoryCode,
        ClothingStyle style,
        Color primaryColor,
        params Color[] secondaryColors)
    {
        var item = new Item
        {
            Id = Guid.NewGuid(),
            Name = $"{categoryCode}_{style}",
            Category = new Category { Id = 1, Code = categoryCode, NameUk = categoryCode },
            Style = style,
            ItemColors = new List<ItemColor>()
        };

        item.ItemColors.Add(new ItemColor
        {
            ItemId = item.Id,
            ColorId = primaryColor.Id,
            Color = primaryColor,
            IsPrimary = true
        });

        foreach (var color in secondaryColors)
        {
            item.ItemColors.Add(new ItemColor
            {
                ItemId = item.Id,
                ColorId = color.Id,
                Color = color,
                IsPrimary = false
            });
        }

        return item;
    }

    [Theory]
    [InlineData("#FF0000", 0.0)]
    [InlineData("#00FF00", 120.0)]
    [InlineData("#0000FF", 240.0)]
    [InlineData("invalid", 0.0)]
    public void HexToHue_ConvertsExpectedHueDegrees(string hex, double expectedHue)
    {
        var actual = ColorHarmonyEvaluator.HexToHue(hex);

        Assert.Equal(expectedHue, actual, precision: 2);
    }

    [Fact]
    public void ColorHarmony_AllNeutralColors_ReturnsNeutralScore()
    {
        var white = MakeColor(2, "white", "#FFFFFF", isNeutral: true);
        var grey = MakeColor(3, "grey", "#808080", isNeutral: true);

        var items = new[]
        {
            MakeItem("top", ClothingStyle.Casual, white),
            MakeItem("bottom", ClothingStyle.Casual, grey)
        };

        var result = ColorHarmonyEvaluator.Evaluate(items, DefaultOptions.ColorHarmony);

        Assert.Equal(0.80, result.Score, precision: 4);
        Assert.Equal("Стримана нейтральна палітра", result.Explanation);
    }

    [Fact]
    public void ColorHarmony_SingleAccentWithNeutrals_ReturnsMaxScore()
    {
        var white = MakeColor(2, "white", "#FFFFFF", isNeutral: true);
        var blue = MakeColor(13, "blue", "#0000FF", isNeutral: false);

        var items = new[]
        {
            MakeItem("top", ClothingStyle.Casual, white),
            MakeItem("bottom", ClothingStyle.Casual, blue)
        };

        var result = ColorHarmonyEvaluator.Evaluate(items, DefaultOptions.ColorHarmony);

        Assert.Equal(1.00, result.Score, precision: 4);
        Assert.Equal("Нейтральна база з одним акцентом", result.Explanation);
    }

    [Fact]
    public void ColorHarmony_TwoAnalogousAccents_ReturnsAnalogousScore()
    {
        var red = MakeColor(6, "red", "#FF0000", isNeutral: false);
        var redOrange = MakeColor(9, "orange", "#FF4000", isNeutral: false);

        var items = new[]
        {
            MakeItem("top", ClothingStyle.Casual, red),
            MakeItem("bottom", ClothingStyle.Casual, redOrange)
        };

        var result = ColorHarmonyEvaluator.Evaluate(items, DefaultOptions.ColorHarmony);

        Assert.Equal(0.85, result.Score, precision: 4);
    }

    [Fact]
    public void ColorHarmony_TwoComplementaryAccents_ReturnsComplementaryScore()
    {
        var red = MakeColor(6, "red", "#FF0000", isNeutral: false);
        var cyan = MakeColor(12, "cyan", "#00FFFF", isNeutral: false);

        var items = new[]
        {
            MakeItem("top", ClothingStyle.Casual, red),
            MakeItem("bottom", ClothingStyle.Casual, cyan)
        };

        var result = ColorHarmonyEvaluator.Evaluate(items, DefaultOptions.ColorHarmony);

        Assert.Equal(0.85, result.Score, precision: 4);
    }

    [Fact]
    public void ColorHarmony_TwoTriadicAccents_ReturnsTriadicScore()
    {
        var red = MakeColor(6, "red", "#FF0000", isNeutral: false);
        var green = MakeColor(11, "green", "#00FF00", isNeutral: false);

        var items = new[]
        {
            MakeItem("top", ClothingStyle.Casual, red),
            MakeItem("bottom", ClothingStyle.Casual, green)
        };

        var result = ColorHarmonyEvaluator.Evaluate(items, DefaultOptions.ColorHarmony);

        Assert.Equal(0.70, result.Score, precision: 4);
    }

    [Fact]
    public void ColorHarmony_ThreeAccentsWithin60DegreesWrapAround_ReturnsNarrowScore()
    {
        var magentaRed = MakeColor(6, "red", "#FF002B", isNeutral: false);
        var warmRed = MakeColor(7, "warm", "#FF2A00", isNeutral: false);
        var orange = MakeColor(9, "orange", "#FF6A00", isNeutral: false);

        var items = new[]
        {
            MakeItem("top", ClothingStyle.Casual, magentaRed),
            MakeItem("bottom", ClothingStyle.Casual, warmRed),
            MakeItem("shoes", ClothingStyle.Casual, orange)
        };

        var result = ColorHarmonyEvaluator.Evaluate(items, DefaultOptions.ColorHarmony);

        Assert.Equal(0.40, result.Score, precision: 4);
    }

    [Fact]
    public void ColorHarmony_BlackAndBrown_AppliesPenalty()
    {
        var black = MakeColor(1, "black", "#000000", isNeutral: true);
        var brown = MakeColor(5, "brown", "#8B4513", isNeutral: true);

        var items = new[]
        {
            MakeItem("top", ClothingStyle.Casual, black),
            MakeItem("bottom", ClothingStyle.Casual, brown)
        };

        var result = ColorHarmonyEvaluator.Evaluate(items, DefaultOptions.ColorHarmony);

        Assert.Equal(0.60, result.Score, precision: 4);
    }

    [Fact]
    public void ColorHarmony_PrimaryAndSecondaryColors_ComputesWeightedAverage()
    {
        var white = MakeColor(2, "white", "#FFFFFF", isNeutral: true);
        var red = MakeColor(6, "red", "#FF0000", isNeutral: false);
        var green = MakeColor(11, "green", "#00FF00", isNeutral: false);

        var items = new[]
        {
            MakeItem("top", ClothingStyle.Casual, white, green),
            MakeItem("bottom", ClothingStyle.Casual, red)
        };

        var result = ColorHarmonyEvaluator.Evaluate(items, DefaultOptions.ColorHarmony);

        Assert.Equal(0.7 * 1.00 + 0.3 * 0.70, result.Score, precision: 4);
    }

    [Theory]
    [InlineData(ClothingStyle.Casual, ClothingStyle.Casual, 1.0)]
    [InlineData(ClothingStyle.Casual, ClothingStyle.Sport, 0.7)]
    [InlineData(ClothingStyle.Casual, ClothingStyle.Evening, 0.4)]
    [InlineData(ClothingStyle.Sport, ClothingStyle.Business, 0.0)]
    [InlineData(ClothingStyle.Sport, ClothingStyle.Evening, 0.0)]
    [InlineData(ClothingStyle.Business, ClothingStyle.Evening, 0.7)]
    public void StyleCompatibility_ReturnsMatrixScore(
        ClothingStyle first,
        ClothingStyle second,
        double expected)
    {
        var score = StyleCompatibilityEvaluator.GetPairScore(first, second, DefaultOptions);

        Assert.Equal(expected, score, precision: 4);
    }

    [Fact]
    public void StyleCompatibility_Evaluate_ReturnsAveragePairwiseScore()
    {
        var white = MakeColor(2, "white", "#FFFFFF", isNeutral: true);
        var items = new[]
        {
            MakeItem("top", ClothingStyle.Casual, white),
            MakeItem("bottom", ClothingStyle.Casual, white),
            MakeItem("shoes", ClothingStyle.Business, white)
        };

        var score = StyleCompatibilityEvaluator.Evaluate(items, DefaultOptions);

        Assert.Equal((1.0 + 0.7 + 0.7) / 3.0, score, precision: 4);
    }

    [Fact]
    public void HardRules_ValidTopBottomShoes_ReturnsTrue()
    {
        var white = MakeColor(2, "white", "#FFFFFF", isNeutral: true);
        var items = new[]
        {
            MakeItem("top", ClothingStyle.Casual, white),
            MakeItem("bottom", ClothingStyle.Casual, white),
            MakeItem("shoes", ClothingStyle.Casual, white)
        };

        Assert.True(OutfitHardRulesValidator.IsValid(items, DefaultOptions));
    }

    [Fact]
    public void HardRules_DressWithTop_ReturnsFalse()
    {
        var white = MakeColor(2, "white", "#FFFFFF", isNeutral: true);
        var items = new[]
        {
            MakeItem("dress", ClothingStyle.Casual, white),
            MakeItem("top", ClothingStyle.Casual, white)
        };

        Assert.False(OutfitHardRulesValidator.IsValid(items, DefaultOptions));
    }

    [Fact]
    public void HardRules_IncompatibleStylesSportAndBusiness_ReturnsFalse()
    {
        var white = MakeColor(2, "white", "#FFFFFF", isNeutral: true);
        var items = new[]
        {
            MakeItem("top", ClothingStyle.Business, white),
            MakeItem("shoes", ClothingStyle.Sport, white)
        };

        Assert.False(OutfitHardRulesValidator.IsValid(items, DefaultOptions));
    }

    [Fact]
    public void HardRules_TwoMulticolorItems_ReturnsFalse()
    {
        var c1 = MakeColor(2, "white", "#FFFFFF", isNeutral: true);
        var c2 = MakeColor(6, "red", "#FF0000", isNeutral: false);
        var c3 = MakeColor(13, "blue", "#0000FF", isNeutral: false);

        var items = new[]
        {
            MakeItem("top", ClothingStyle.Casual, c1, c2, c3),
            MakeItem("bottom", ClothingStyle.Casual, c1, c2, c3)
        };

        Assert.False(OutfitHardRulesValidator.IsValid(items, DefaultOptions));
    }

    [Fact]
    public void HardRules_FourDistinctPrimaryAccents_ReturnsFalse()
    {
        var red = MakeColor(6, "red", "#FF0000", isNeutral: false);
        var yellow = MakeColor(10, "yellow", "#FFFF00", isNeutral: false);
        var green = MakeColor(11, "green", "#00FF00", isNeutral: false);
        var blue = MakeColor(13, "blue", "#0000FF", isNeutral: false);

        var items = new[]
        {
            MakeItem("top", ClothingStyle.Casual, red),
            MakeItem("bottom", ClothingStyle.Casual, yellow),
            MakeItem("shoes", ClothingStyle.Casual, green),
            MakeItem("outerwear", ClothingStyle.Casual, blue)
        };

        Assert.False(OutfitHardRulesValidator.IsValid(items, DefaultOptions));
    }

    [Fact]
    public void HardRules_MoreThanThreeAccessories_ReturnsFalse()
    {
        var white = MakeColor(2, "white", "#FFFFFF", isNeutral: true);
        var items = new[]
        {
            MakeItem("accessories", ClothingStyle.Casual, white),
            MakeItem("accessories", ClothingStyle.Casual, white),
            MakeItem("accessories", ClothingStyle.Casual, white),
            MakeItem("accessories", ClothingStyle.Casual, white)
        };

        Assert.False(OutfitHardRulesValidator.IsValid(items, DefaultOptions));
    }
}
