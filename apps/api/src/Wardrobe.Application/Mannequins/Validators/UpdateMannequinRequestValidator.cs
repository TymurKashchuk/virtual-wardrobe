using FluentValidation;
using Wardrobe.Application.Mannequins.Models;

namespace Wardrobe.Application.Mannequins.Validators;

public class UpdateMannequinRequestValidator : AbstractValidator<UpdateMannequinRequest>
{
    public UpdateMannequinRequestValidator()
    {
        RuleFor(x => x.Name)
            .NotEmpty().WithMessage("Mannequin name is required.")
            .MaximumLength(60).WithMessage("Mannequin name must not exceed 60 characters.");

        RuleFor(x => x.BodyType)
            .IsInEnum().WithMessage("Body type is invalid.");

        RuleFor(x => x.Appearance)
            .IsInEnum().WithMessage("Appearance is invalid.");

        RuleFor(x => x.Height)
            .InclusiveBetween(140f, 210f)
            .WithMessage("Height must be between 140 and 210 cm.");

        RuleFor(x => x.Weight)
            .InclusiveBetween(0f, 100f)
            .WithMessage("Weight must be between 0 and 100.");

        RuleFor(x => x.Shoulders)
            .InclusiveBetween(0f, 100f)
            .WithMessage("Shoulders must be between 0 and 100.");

        RuleFor(x => x.Waist)
            .InclusiveBetween(0f, 100f)
            .WithMessage("Waist must be between 0 and 100.");

        RuleFor(x => x.Hips)
            .InclusiveBetween(0f, 100f)
            .WithMessage("Hips must be between 0 and 100.");
    }
}
