using FluentValidation;
using FluentValidation.Results;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Wardrobe.Application.Common.Interfaces;
using Wardrobe.Application.Items.Models;
using Wardrobe.Application.Outfits.Models;
using Wardrobe.Domain.Enums;

namespace Wardrobe.Api.Controllers;

[Authorize]
[ApiController]
[Route("api/v1/items")]
public class ItemsController : ControllerBase
{
    private const long MaxUploadRequestBytes = 11 * 1024 * 1024; // 10 MB photo + multipart form overhead

    private readonly IItemService _itemService;
    private readonly IItemAutoFillService _itemAutoFillService;
    private readonly IOutfitService _outfitService;
    private readonly IFileStorageService _fileStorage;
    private readonly ICurrentUserService _currentUserService;
    private readonly IValidator<CreateItemRequest> _createValidator;
    private readonly IValidator<UpdateItemRequest> _updateValidator;
    private readonly IValidator<UpdateItemAvailabilityRequest> _availabilityValidator;

    public ItemsController(
        IItemService itemService,
        IItemAutoFillService itemAutoFillService,
        IOutfitService outfitService,
        IFileStorageService fileStorage,
        ICurrentUserService currentUserService,
        IValidator<CreateItemRequest> createValidator,
        IValidator<UpdateItemRequest> updateValidator,
        IValidator<UpdateItemAvailabilityRequest> availabilityValidator)
    {
        _itemService = itemService;
        _itemAutoFillService = itemAutoFillService;
        _outfitService = outfitService;
        _fileStorage = fileStorage;
        _currentUserService = currentUserService;
        _createValidator = createValidator;
        _updateValidator = updateValidator;
        _availabilityValidator = availabilityValidator;
    }

    [HttpPost]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(MaxUploadRequestBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = MaxUploadRequestBytes)]
    public async Task<IActionResult> CreateItem(
        [FromForm] CreateItemForm form, 
        CancellationToken cancellationToken)
    {
        var userId = _currentUserService.UserId;
        if (userId == null)
        {
            return Unauthorized();
        }

        if (form.Photo == null || form.Photo.Length == 0)
        {
            return BadRequest(new { message = "Photo file is required." });
        }

        await using var stream = form.Photo.OpenReadStream();

        var request = new CreateItemRequest(
            form.Name,
            form.CategoryId,
            form.PrimaryColorId,
            form.SecondaryColorIds,
            form.Style,
            form.Notes,
            stream,
            form.Photo.FileName,
            form.Photo.Length,
            form.Seasons,
            form.GarmentTypeId
        );

        var validationResult = await _createValidator.ValidateAsync(request, cancellationToken);
        if (!validationResult.IsValid)
        {
            return BadRequest(new { errors = ToValidationErrors(validationResult) });
        }

        try
        {
            var result = await _itemService.CreateItemAsync(userId.Value, request, cancellationToken);
            return CreatedAtAction(nameof(GetItemById), new { id = result.Id }, result);
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpPost("analyze")]
    [EnableRateLimiting("items-analyze")]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(MaxUploadRequestBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = MaxUploadRequestBytes)]
    [ProducesResponseType(typeof(AnalyzeItemResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    [ProducesResponseType(StatusCodes.Status503ServiceUnavailable)]
    public async Task<IActionResult> AnalyzeItemPhoto(
        [FromForm] AnalyzeItemPhotoForm form,
        CancellationToken cancellationToken)
    {
        var userId = _currentUserService.UserId;
        if (userId == null)
        {
            return Unauthorized();
        }

        if (form.Photo == null || form.Photo.Length == 0)
        {
            return BadRequest(new { message = "Photo file is required." });
        }

        await using var stream = form.Photo.OpenReadStream();

        try
        {
            var result = await _itemAutoFillService.AnalyzeItemPhotoAsync(
                stream,
                form.Photo.FileName,
                form.Photo.Length,
                cancellationToken);

            if (result == null)
            {
                return StatusCode(
                    StatusCodes.Status503ServiceUnavailable,
                    new
                    {
                        error = "ai_unavailable",
                        message = "AI-сервіс аналізу тимчасово недоступний. Ви можете заповнити поля вручну."
                    });
            }

            return Ok(result);
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpGet]
    public async Task<IActionResult> GetItems(
        [FromQuery] ItemFilterQuery query, 
        CancellationToken cancellationToken)
    {
        var userId = _currentUserService.UserId;
        if (userId == null)
        {
            return Unauthorized();
        }

        var result = await _itemService.GetItemsAsync(userId.Value, query, cancellationToken);
        return Ok(result);
    }

    [HttpGet("summary")]
    [ProducesResponseType(typeof(WardrobeSummaryDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> GetSummary(CancellationToken cancellationToken)
    {
        var userId = _currentUserService.UserId;
        if (userId == null)
        {
            return Unauthorized();
        }

        var result = await _itemService.GetSummaryAsync(userId.Value, cancellationToken);
        return Ok(result);
    }

    [HttpGet("{id:guid}")]
    public async Task<IActionResult> GetItemById(
        Guid id, 
        CancellationToken cancellationToken)
    {
        var userId = _currentUserService.UserId;
        if (userId == null)
        {
            return Unauthorized();
        }

        var item = await _itemService.GetItemByIdAsync(userId.Value, id, cancellationToken);
        if (item == null)
        {
            return NotFound(new { message = "Item not found." });
        }

        return Ok(item);
    }

    [HttpGet("{id:guid}/outfits")]
    [ProducesResponseType(typeof(IReadOnlyList<OutfitSummaryDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> GetItemOutfits(
        Guid id, 
        CancellationToken cancellationToken)
    {
        var userId = _currentUserService.UserId;
        if (userId == null)
        {
            return Unauthorized();
        }

        var result = await _outfitService.GetOutfitsByItemIdAsync(userId.Value, id, cancellationToken);
        return Ok(result);
    }

    [HttpGet("{id:guid}/photo")]
    public async Task<IActionResult> GetItemPhoto(
        Guid id, 
        CancellationToken cancellationToken)
    {
        var userId = _currentUserService.UserId;
        if (userId == null)
        {
            return Unauthorized();
        }

        var item = await _itemService.GetItemByIdAsync(userId.Value, id, cancellationToken);
        if (item == null)
        {
            return NotFound();
        }

        var stream = await _fileStorage.GetFileAsync(item.PhotoKey, cancellationToken);
        if (stream == null)
        {
            return NotFound();
        }

        return File(stream, "image/webp");
    }

    [HttpGet("{id:guid}/thumb")]
    public async Task<IActionResult> GetItemThumb(
        Guid id, 
        CancellationToken cancellationToken)
    {
        var userId = _currentUserService.UserId;
        if (userId == null)
        {
            return Unauthorized();
        }

        var item = await _itemService.GetItemByIdAsync(userId.Value, id, cancellationToken);
        if (item == null)
        {
            return NotFound();
        }

        var stream = await _fileStorage.GetFileAsync(item.ThumbKey, cancellationToken);
        if (stream == null)
        {
            return NotFound();
        }

        return File(stream, "image/webp");
    }

    [HttpGet("{id:guid}/cutout")]
    public async Task<IActionResult> GetItemCutout(
        Guid id,
        CancellationToken cancellationToken)
    {
        var userId = _currentUserService.UserId;
        if (userId == null)
        {
            return Unauthorized();
        }

        var cutoutKey = await _itemService.GetItemCutoutKeyAsync(userId.Value, id, cancellationToken);
        if (string.IsNullOrWhiteSpace(cutoutKey))
        {
            return NotFound();
        }

        var stream = await _fileStorage.GetFileAsync(cutoutKey, cancellationToken);
        if (stream == null)
        {
            return NotFound();
        }

        return File(stream, "image/webp");
    }

    [HttpGet("{id:guid}/texture")]
    public async Task<IActionResult> GetItemTexture(
        Guid id,
        CancellationToken cancellationToken)
    {
        var userId = _currentUserService.UserId;
        if (userId == null)
        {
            return Unauthorized();
        }

        var textureKey = await _itemService.GetItemTextureKeyAsync(userId.Value, id, cancellationToken);
        if (string.IsNullOrWhiteSpace(textureKey))
        {
            return NotFound();
        }

        var stream = await _fileStorage.GetFileAsync(textureKey, cancellationToken);
        if (stream == null)
        {
            return NotFound();
        }

        return File(stream, "image/webp");
    }

    [HttpPut("{id:guid}")]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(MaxUploadRequestBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = MaxUploadRequestBytes)]
    public async Task<IActionResult> UpdateItem(
        Guid id, 
        [FromForm] UpdateItemForm form, 
        CancellationToken cancellationToken)
    {
        var userId = _currentUserService.UserId;
        if (userId == null)
        {
            return Unauthorized();
        }

        Stream? newStream = null;
        if (form.NewPhoto != null && form.NewPhoto.Length > 0)
        {
            newStream = form.NewPhoto.OpenReadStream();
        }

        try
        {
            var request = new UpdateItemRequest(
                form.Name,
                form.CategoryId,
                form.PrimaryColorId,
                form.SecondaryColorIds,
                form.Style,
                form.Notes,
                newStream,
                form.NewPhoto?.FileName,
                form.NewPhoto?.Length,
                form.Seasons,
                form.GarmentTypeId
            );

            var validationResult = await _updateValidator.ValidateAsync(request, cancellationToken);
            if (!validationResult.IsValid)
            {
                return BadRequest(new { errors = ToValidationErrors(validationResult) });
            }

            var result = await _itemService.UpdateItemAsync(userId.Value, id, request, cancellationToken);
            return Ok(result);
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
        finally
        {
            if (newStream != null)
            {
                await newStream.DisposeAsync();
            }
        }
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> DeleteItem(
        Guid id, 
        CancellationToken cancellationToken)
    {
        var userId = _currentUserService.UserId;
        if (userId == null)
        {
            return Unauthorized();
        }

        await _itemService.DeleteItemAsync(userId.Value, id, cancellationToken);
        return NoContent();
    }

    [HttpPatch("{id:guid}/availability")]
    [ProducesResponseType(typeof(ItemAvailabilityResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> UpdateItemAvailability(
        Guid id,
        [FromBody] UpdateItemAvailabilityRequest request,
        CancellationToken cancellationToken)
    {
        var userId = _currentUserService.UserId;
        if (userId == null)
        {
            return Unauthorized();
        }

        var validationResult = await _availabilityValidator.ValidateAsync(request, cancellationToken);
        if (!validationResult.IsValid)
        {
            return BadRequest(new { errors = ToValidationErrors(validationResult) });
        }

        try
        {
            var result = await _itemService.UpdateItemAvailabilityAsync(
                userId.Value,
                id,
                request.Status,
                cancellationToken);
            return Ok(result);
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
    }

    [HttpPost("laundry/clear")]
    [ProducesResponseType(typeof(ClearLaundryResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> ClearLaundry(CancellationToken cancellationToken)
    {
        var userId = _currentUserService.UserId;
        if (userId == null)
        {
            return Unauthorized();
        }

        var result = await _itemService.ClearLaundryAsync(userId.Value, cancellationToken);
        return Ok(result);
    }

    private static Dictionary<string, string[]> ToValidationErrors(ValidationResult validationResult)
    {
        return validationResult.Errors
            .GroupBy(e => e.PropertyName)
            .ToDictionary(g => g.Key, g => g.Select(e => e.ErrorMessage).ToArray());
    }
}

public class CreateItemForm
{
    public string Name { get; set; } = string.Empty;
    public short CategoryId { get; set; }
    public short PrimaryColorId { get; set; }
    public List<short>? SecondaryColorIds { get; set; }
    public ClothingStyle Style { get; set; } = ClothingStyle.Casual;
    public ClothingSeason Seasons { get; set; } = ClothingSeason.All;
    public short? GarmentTypeId { get; set; }
    public string? Notes { get; set; }
    public IFormFile? Photo { get; set; }
}

public class UpdateItemForm
{
    public string Name { get; set; } = string.Empty;
    public short CategoryId { get; set; }
    public short PrimaryColorId { get; set; }
    public List<short>? SecondaryColorIds { get; set; }
    public ClothingStyle Style { get; set; } = ClothingStyle.Casual;
    public ClothingSeason Seasons { get; set; } = ClothingSeason.All;
    public short? GarmentTypeId { get; set; }
    public string? Notes { get; set; }
    public IFormFile? NewPhoto { get; set; }
}

public class AnalyzeItemPhotoForm
{
    public IFormFile? Photo { get; set; }
}
