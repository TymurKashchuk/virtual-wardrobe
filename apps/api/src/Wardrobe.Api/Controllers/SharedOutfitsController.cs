using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Wardrobe.Application.Common.Interfaces;
using Wardrobe.Application.Outfits.Models;

namespace Wardrobe.Api.Controllers;

[ApiController]
[AllowAnonymous]
[EnableRateLimiting("shared-public")]
[Route("api/v1/shared/outfits")]
public class SharedOutfitsController : ControllerBase
{
    private readonly IOutfitShareService _outfitShareService;
    private readonly IFileStorageService _fileStorage;

    public SharedOutfitsController(
        IOutfitShareService outfitShareService,
        IFileStorageService fileStorage)
    {
        _outfitShareService = outfitShareService;
        _fileStorage = fileStorage;
    }

    [HttpGet("{token}")]
    [ProducesResponseType(typeof(SharedOutfitDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> GetSharedOutfit(
        string token,
        CancellationToken cancellationToken)
    {
        var sharedOutfit = await _outfitShareService.GetSharedOutfitAsync(token, cancellationToken);
        if (sharedOutfit == null)
        {
            return NotFound(new { message = "Share link is invalid or has expired." });
        }

        Response.Headers.CacheControl = "no-store";
        return Ok(sharedOutfit);
    }

    [HttpGet("{token}/items/{itemId:guid}/thumb")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> GetSharedItemThumb(
        string token,
        Guid itemId,
        CancellationToken cancellationToken)
    {
        var thumbKey = await _outfitShareService.GetSharedItemThumbKeyAsync(token, itemId, cancellationToken);
        if (string.IsNullOrWhiteSpace(thumbKey))
        {
            return NotFound();
        }

        var stream = await _fileStorage.GetFileAsync(thumbKey, cancellationToken);
        if (stream == null)
        {
            return NotFound();
        }

        Response.Headers.CacheControl = "no-store";
        return File(stream, "image/webp");
    }
}
