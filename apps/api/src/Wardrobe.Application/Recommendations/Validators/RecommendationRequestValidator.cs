using FluentValidation;
using Microsoft.Extensions.Options;
using Wardrobe.Application.Common.Options;
using Wardrobe.Application.Recommendations.Models;

namespace Wardrobe.Application.Recommendations.Validators;

public class RecommendationRequestValidator : AbstractValidator<RecommendationRequest>
{
    private const int MaxExcludeHashesCount = 200;
    private const int MaxHashLength = 128;

    public RecommendationRequestValidator(IOptions<RecommendationOptions> options)
    {
        var maxCount = options.Value.MaxCount;

        RuleFor(x => x.Count)
            .InclusiveBetween(1, maxCount)
            .WithMessage($"Count must be between 1 and {maxCount}.");

        RuleFor(x => x.Style)
            .IsInEnum()
            .When(x => x.Style.HasValue)
            .WithMessage("Style is invalid.");

        RuleFor(x => x.AnchorItemId)
            .NotEqual(Guid.Empty)
            .When(x => x.AnchorItemId.HasValue)
            .WithMessage("Anchor item ID cannot be empty.");

        RuleFor(x => x.ExcludeHashes)
            .Must(hashes => hashes == null || hashes.Count <= MaxExcludeHashesCount)
            .WithMessage($"ExcludeHashes must not contain more than {MaxExcludeHashesCount} entries.");

        RuleForEach(x => x.ExcludeHashes)
            .NotEmpty().WithMessage("Exclude hash cannot be empty.")
            .MaximumLength(MaxHashLength).WithMessage($"Exclude hash must not exceed {MaxHashLength} characters.")
            .When(x => x.ExcludeHashes != null);
    }
}
