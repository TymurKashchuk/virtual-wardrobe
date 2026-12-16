using FluentValidation;
using Wardrobe.Application.Outfits.Models;

namespace Wardrobe.Application.Outfits.Validators;

public class CreateShareLinkRequestValidator : AbstractValidator<CreateShareLinkRequest>
{
    private static readonly int[] AllowedExpirationHours = [24, 168];

    public CreateShareLinkRequestValidator()
    {
        RuleFor(x => x.ExpiresInHours)
            .Must(hours => hours == null || AllowedExpirationHours.Contains(hours.Value))
            .WithMessage("ExpiresInHours must be 24, 168, or null.");
    }
}
