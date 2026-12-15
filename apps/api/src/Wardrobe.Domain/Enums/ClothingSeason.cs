namespace Wardrobe.Domain.Enums;

[Flags]
public enum ClothingSeason : short
{
    None = 0,
    Winter = 1,
    Spring = 2,
    Summer = 4,
    Autumn = 8,
    All = Winter | Spring | Summer | Autumn
}
