using Wardrobe.Domain.Enums;

namespace Wardrobe.Domain.Entities;

public class User
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Email { get; set; } = string.Empty;
    public string? PasswordHash { get; set; }
    public string DisplayName { get; set; } = string.Empty;
    public string? AvatarKey { get; set; }
    public DateTimeOffset? EmailConfirmedAt { get; set; }
    public UserRole Role { get; set; } = UserRole.User;
    public string? CityName { get; set; }
    public double? CityLat { get; set; }
    public double? CityLon { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset UpdatedAt { get; set; } = DateTimeOffset.UtcNow;

    public ICollection<RefreshToken> RefreshTokens { get; set; } = new List<RefreshToken>();
    public ICollection<Item> Items { get; set; } = new List<Item>();
    public ICollection<Outfit> Outfits { get; set; } = new List<Outfit>();
    public ICollection<OutfitShareLink> OutfitShareLinks { get; set; } = new List<OutfitShareLink>();
    public ICollection<Mannequin> Mannequins { get; set; } = new List<Mannequin>();
}
