using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Wardrobe.Application.Common.Interfaces;

namespace Wardrobe.Api.Controllers;

[ApiController]
[Route("api/v1/garment-types")]
public class GarmentTypesController : ControllerBase
{
    private readonly IWardrobeDbContext _dbContext;

    public GarmentTypesController(IWardrobeDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    [HttpGet]
    public async Task<IActionResult> GetGarmentTypes(
        [FromQuery] short? categoryId,
        CancellationToken cancellationToken)
    {
        var query = _dbContext.GarmentTypes.AsNoTracking();

        if (categoryId.HasValue)
        {
            query = query.Where(g => g.CategoryId == categoryId.Value);
        }

        var garmentTypes = await query
            .OrderBy(g => g.SortOrder)
            .Select(g => new
            {
                g.Id,
                g.CategoryId,
                g.Code,
                g.NameUk,
                g.MeshKey,
                g.SortOrder
            })
            .ToListAsync(cancellationToken);

        return Ok(garmentTypes);
    }
}
