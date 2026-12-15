using Wardrobe.Application.Common.Options;
using Wardrobe.Domain.Enums;

namespace Wardrobe.Application.Weather;

public record WeatherEvaluation(
    ClothingSeason TargetSeasons,
    double OuterwearScoreDelta,
    double NoOuterwearScoreDelta,
    bool SuggestOuterwear,
    string? AdvisoryUk,
    string SeasonLabelUk
);

public static class WeatherZoneClassifier
{
    public static WeatherEvaluation Evaluate(
        double feelsLikeC,
        bool isPrecipitating,
        WeatherOptions? options = null)
    {
        options ??= new WeatherOptions();

        ClothingSeason targetSeasons;
        double outerwearBonus = 0;
        double noOuterwearBonus = 0;
        bool suggestOuterwear = false;
        string? advisory = null;
        string seasonLabel;

        if (feelsLikeC < options.SevereFrostMaxC)
        {
            targetSeasons = ClothingSeason.Winter;
            outerwearBonus = options.FrostOuterwearBonus;
            suggestOuterwear = true;
            advisory = "Сильний мороз — обирайте найтепліший зимовий верхній одяг та аксесуари";
            seasonLabel = "Зима";
        }
        else if (feelsLikeC < options.FrostMaxC)
        {
            targetSeasons = ClothingSeason.Winter;
            outerwearBonus = options.FrostOuterwearBonus;
            suggestOuterwear = true;
            advisory = "Мороз — рекомендуємо теплий зимовий образ із верхнім одягом";
            seasonLabel = "Зима";
        }
        else if (feelsLikeC < options.FreezingEdgeMaxC)
        {
            targetSeasons = ClothingSeason.Winter | ClothingSeason.Autumn;
            outerwearBonus = options.ChillyOuterwearBonus;
            suggestOuterwear = true;
            advisory = "Прохолодно (біля 0°C) — варто взяти теплий верхній одяг";
            seasonLabel = "Зима / Осінь";
        }
        else if (feelsLikeC < options.ChillyMaxC)
        {
            targetSeasons = ClothingSeason.Winter | ClothingSeason.Spring | ClothingSeason.Autumn;
            outerwearBonus = options.ChillyOuterwearBonus;
            suggestOuterwear = true;
            advisory = "Досить прохолодно — варто додати верхній одяг";
            seasonLabel = "Демісезон / Зима";
        }
        else if (feelsLikeC < options.CoolMaxC)
        {
            targetSeasons = ClothingSeason.Spring | ClothingSeason.Autumn;
            outerwearBonus = options.CoolOuterwearBonus;
            suggestOuterwear = true;
            advisory = "Свіжо — стане в пригоді легкий верхній одяг";
            seasonLabel = "Весна / Осінь";
        }
        else if (feelsLikeC <= options.MildMaxC)
        {
            targetSeasons = ClothingSeason.Spring | ClothingSeason.Summer | ClothingSeason.Autumn;
            seasonLabel = "Весна / Літо / Осінь";
        }
        else if (feelsLikeC <= options.WarmMaxC)
        {
            targetSeasons = ClothingSeason.Summer | ClothingSeason.Spring;
            noOuterwearBonus = options.WarmNoOuterwearBonus;
            seasonLabel = "Літо / Весна";
        }
        else
        {
            targetSeasons = ClothingSeason.Summer;
            noOuterwearBonus = options.HotNoOuterwearBonus;
            advisory = "Спекотно — краще легкий літній образ без верхнього одягу";
            seasonLabel = "Літо";
        }

        if (isPrecipitating)
        {
            outerwearBonus += options.PrecipitationOuterwearBonus;
            noOuterwearBonus = 0;
            suggestOuterwear = true;
            advisory = string.IsNullOrEmpty(advisory)
                ? "Очікуються опади — рекомендуємо верхній одяг або парасолю"
                : $"{advisory}. Очікуються опади";
        }

        return new WeatherEvaluation(
            targetSeasons,
            outerwearBonus,
            noOuterwearBonus,
            suggestOuterwear,
            advisory,
            seasonLabel);
    }

    public static (string DescriptionUk, bool IsPrecipitating) DescribeWmoCode(int wmoCode)
    {
        return wmoCode switch
        {
            0 => ("Ясно", false),
            1 => ("Переважно ясно", false),
            2 => ("Мінлива хмарність", false),
            3 => ("Похмуро", false),
            45 or 48 => ("Туман", false),
            51 or 53 or 55 => ("Мряка", true),
            56 or 57 => ("Крижана мряка", true),
            61 or 63 or 65 => ("Дощ", true),
            66 or 67 => ("Крижаний дощ", true),
            71 or 73 or 75 or 77 => ("Сніг", true),
            80 or 81 or 82 => ("Злива", true),
            85 or 86 => ("Снігопад", true),
            95 or 96 or 99 => ("Гроза", true),
            _ => ("Мінлива погода", false)
        };
    }
}
