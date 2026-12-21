using Wardrobe.Domain.Enums;

namespace Wardrobe.Application.Mannequins.Models;

public class CreateMannequinRequest
{
    public string Name { get; set; } = string.Empty;
    public MannequinBodyType BodyType { get; set; } = MannequinBodyType.Female;
    public MannequinAppearance Appearance { get; set; } = MannequinAppearance.Light;
    public float Height { get; set; } = 175f;
    public float Weight { get; set; } = 50f;
    public float Shoulders { get; set; } = 50f;
    public float Waist { get; set; } = 50f;
    public float Hips { get; set; } = 50f;
    public bool SetAsDefault { get; set; }
}
