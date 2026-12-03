using Wardrobe.Application.Recommendations.Models;

namespace Wardrobe.Application.Common.Interfaces;

public interface IRecommendationService
{
    Task<RecommendationResponse> GenerateRecommendationsAsync(
        Guid userId,
        RecommendationRequest request,
        CancellationToken cancellationToken = default);
}
