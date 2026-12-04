using FluentValidation;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Wardrobe.Application.Common.Interfaces;
using Wardrobe.Application.Recommendations.Models;

namespace Wardrobe.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/v1/recommendations")]
public class RecommendationsController : ControllerBase
{
    private readonly IRecommendationService _recommendationService;
    private readonly ICurrentUserService _currentUserService;
    private readonly IValidator<RecommendationRequest> _validator;

    public RecommendationsController(
        IRecommendationService recommendationService,
        ICurrentUserService currentUserService,
        IValidator<RecommendationRequest> validator)
    {
        _recommendationService = recommendationService;
        _currentUserService = currentUserService;
        _validator = validator;
    }

    [HttpPost]
    [ProducesResponseType(typeof(RecommendationResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> GenerateRecommendations(
        [FromBody] RecommendationRequest? request,
        CancellationToken cancellationToken)
    {
        var userId = _currentUserService.UserId;
        if (userId == null)
        {
            return Unauthorized();
        }

        var effectiveRequest = request ?? new RecommendationRequest();

        var validationResult = await _validator.ValidateAsync(effectiveRequest, cancellationToken);
        if (!validationResult.IsValid)
        {
            return BadRequest(new { errors = validationResult.ToDictionary() });
        }

        try
        {
            var result = await _recommendationService.GenerateRecommendationsAsync(
                userId.Value,
                effectiveRequest,
                cancellationToken);

            return Ok(result);
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }
}
