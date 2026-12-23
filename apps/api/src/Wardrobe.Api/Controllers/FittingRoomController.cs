using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Wardrobe.Application.Common.Interfaces;
using Wardrobe.Application.Mannequins.Models;

namespace Wardrobe.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/v1/fitting-room")]
public class FittingRoomController : ControllerBase
{
    private readonly IVirtualTryOnService _virtualTryOnService;
    private readonly ICurrentUserService _currentUserService;

    public FittingRoomController(
        IVirtualTryOnService virtualTryOnService,
        ICurrentUserService currentUserService)
    {
        _virtualTryOnService = virtualTryOnService;
        _currentUserService = currentUserService;
    }

    [HttpPost("try-on/status")]
    [ProducesResponseType(typeof(TryOnStatusResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetTryOnStatus(
        [FromBody] VirtualTryOnRequest request,
        CancellationToken cancellationToken)
    {
        var userId = _currentUserService.UserId;
        if (userId == null)
        {
            return Unauthorized();
        }

        try
        {
            var status = await _virtualTryOnService.GetTryOnStatusAsync(userId.Value, request, cancellationToken);
            return Ok(status);
        }
        catch (KeyNotFoundException)
        {
            return NotFound();
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpPost("try-on")]
    [EnableRateLimiting("fitting-room-tryon")]
    [ProducesResponseType(typeof(VirtualTryOnResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> TryOn(
        [FromBody] VirtualTryOnRequest request,
        CancellationToken cancellationToken)
    {
        var userId = _currentUserService.UserId;
        if (userId == null)
        {
            return Unauthorized();
        }

        try
        {
            var result = await _virtualTryOnService.GenerateTryOnAsync(userId.Value, request, cancellationToken);
            return Ok(result);
        }
        catch (KeyNotFoundException)
        {
            return NotFound();
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpGet("try-on/{cacheHash}/image")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetCachedTryOnImage(
        string cacheHash,
        CancellationToken cancellationToken)
    {
        var userId = _currentUserService.UserId;
        if (userId == null)
        {
            return Unauthorized();
        }

        var stream = await _virtualTryOnService.GetCachedImageAsync(userId.Value, cacheHash, cancellationToken);
        if (stream is null)
        {
            return NotFound();
        }

        return File(stream, "image/webp");
    }
}
