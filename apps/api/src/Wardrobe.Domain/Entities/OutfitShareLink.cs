using Wardrobe.Domain.Common;

namespace Wardrobe.Domain.Entities;

public class OutfitShareLink : IUserOwnedEntity
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid OutfitId { get; set; }
    public Outfit? Outfit { get; set; }
    public Guid UserId { get; set; }
    public User? User { get; set; }
    public string TokenHash { get; set; } = string.Empty;
    public DateTimeOffset? ExpiresAt { get; set; }
    public DateTimeOffset? RevokedAt { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
}
