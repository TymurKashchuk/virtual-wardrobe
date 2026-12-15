using FluentValidation;
using Wardrobe.Application.Items.Models;

namespace Wardrobe.Application.Items.Validators;

public class UpdateItemAvailabilityRequestValidator : AbstractValidator<UpdateItemAvailabilityRequest>
{
    public UpdateItemAvailabilityRequestValidator()
    {
        RuleFor(x => x.Status)
            .IsInEnum()
            .WithMessage("Invalid availability status.");
    }
}
