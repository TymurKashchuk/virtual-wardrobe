using Wardrobe.Domain.Common;
using Wardrobe.Domain.Enums;

namespace Wardrobe.Domain.Entities;

public class Mannequin : IUserOwnedEntity
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserId { get; set; }
    public User? User { get; set; }
    public string Name { get; set; } = string.Empty;
    public MannequinBodyType BodyType { get; set; } = MannequinBodyType.Female;
    public MannequinAppearance Appearance { get; set; } = MannequinAppearance.Light;
    public float Height { get; set; } = 175f;
    public float Weight { get; set; } = 50f;
    public float Shoulders { get; set; } = 50f;
    public float Waist { get; set; } = 50f;
    public float Hips { get; set; } = 50f;
    public bool IsDefault { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset UpdatedAt { get; set; } = DateTimeOffset.UtcNow;
}
