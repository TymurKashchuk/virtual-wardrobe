using FluentValidation;
using Wardrobe.Application.Profile.Models;

namespace Wardrobe.Application.Profile.Validators;

public class UpdateLocationRequestValidator : AbstractValidator<UpdateLocationRequest>
{
    public UpdateLocationRequestValidator()
    {
        When(x => x.CityName != null || x.Latitude.HasValue || x.Longitude.HasValue, () =>
        {
            RuleFor(x => x.CityName)
                .NotEmpty().WithMessage("City name is required when setting location.")
                .MaximumLength(150).WithMessage("City name must not exceed 150 characters.");

            RuleFor(x => x.Latitude)
                .NotNull().WithMessage("Latitude is required when setting location.")
                .InclusiveBetween(-90, 90).WithMessage("Latitude must be between -90 and 90.");

            RuleFor(x => x.Longitude)
                .NotNull().WithMessage("Longitude is required when setting location.")
                .InclusiveBetween(-180, 180).WithMessage("Longitude must be between -180 and 180.");
        });
    }
}
