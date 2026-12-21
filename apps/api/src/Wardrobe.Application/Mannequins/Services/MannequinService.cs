using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Wardrobe.Application.Common.Interfaces;
using Wardrobe.Application.Common.Options;
using Wardrobe.Application.Mannequins.Models;
using Wardrobe.Domain.Entities;

namespace Wardrobe.Application.Mannequins.Services;

public class MannequinService : IMannequinService
{
    private readonly IWardrobeDbContext _dbContext;
    private readonly MannequinOptions _options;

    public MannequinService(
        IWardrobeDbContext dbContext,
        IOptions<MannequinOptions> options)
    {
        _dbContext = dbContext;
        _options = options.Value;
    }

    public async Task<MannequinListResponse> GetMannequinsAsync(
        Guid userId,
        CancellationToken cancellationToken = default)
    {
        var mannequins = await _dbContext.Mannequins
            .AsNoTracking()
            .Where(m => m.UserId == userId)
            .OrderByDescending(m => m.IsDefault)
            .ThenBy(m => m.CreatedAt)
            .ToListAsync(cancellationToken);

        return new MannequinListResponse(
            mannequins.Select(MapToDto).ToList(),
            _options.MaxPerUser
        );
    }

    public async Task<MannequinDto?> GetMannequinByIdAsync(
        Guid userId,
        Guid mannequinId,
        CancellationToken cancellationToken = default)
    {
        var mannequin = await _dbContext.Mannequins
            .AsNoTracking()
            .FirstOrDefaultAsync(m => m.Id == mannequinId && m.UserId == userId, cancellationToken);

        return mannequin is null ? null : MapToDto(mannequin);
    }

    public async Task<MannequinDto> CreateMannequinAsync(
        Guid userId,
        CreateMannequinRequest request,
        CancellationToken cancellationToken = default)
    {
        var existing = await _dbContext.Mannequins
            .Where(m => m.UserId == userId)
            .ToListAsync(cancellationToken);

        if (existing.Count >= _options.MaxPerUser)
        {
            throw new InvalidOperationException(
                $"Досягнуто ліміт манекенів ({_options.MaxPerUser}). Видаліть один із наявних, щоб створити новий.");
        }

        var shouldBeDefault = existing.Count == 0 || request.SetAsDefault;
        if (shouldBeDefault)
        {
            foreach (var item in existing.Where(m => m.IsDefault))
            {
                item.IsDefault = false;
            }
        }

        var now = DateTimeOffset.UtcNow;
        var mannequin = new Mannequin
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            Name = request.Name.Trim(),
            BodyType = request.BodyType,
            Appearance = request.Appearance,
            Height = request.Height,
            Weight = request.Weight,
            Shoulders = request.Shoulders,
            Waist = request.Waist,
            Hips = request.Hips,
            IsDefault = shouldBeDefault,
            CreatedAt = now,
            UpdatedAt = now
        };

        _dbContext.Mannequins.Add(mannequin);
        await _dbContext.SaveChangesAsync(cancellationToken);

        return MapToDto(mannequin);
    }

    public async Task<MannequinDto> UpdateMannequinAsync(
        Guid userId,
        Guid mannequinId,
        UpdateMannequinRequest request,
        CancellationToken cancellationToken = default)
    {
        var mannequin = await _dbContext.Mannequins
            .FirstOrDefaultAsync(m => m.Id == mannequinId && m.UserId == userId, cancellationToken);

        if (mannequin is null)
        {
            throw new KeyNotFoundException($"Mannequin {mannequinId} not found.");
        }

        mannequin.Name = request.Name.Trim();
        mannequin.BodyType = request.BodyType;
        mannequin.Appearance = request.Appearance;
        mannequin.Height = request.Height;
        mannequin.Weight = request.Weight;
        mannequin.Shoulders = request.Shoulders;
        mannequin.Waist = request.Waist;
        mannequin.Hips = request.Hips;
        mannequin.UpdatedAt = DateTimeOffset.UtcNow;

        await _dbContext.SaveChangesAsync(cancellationToken);

        return MapToDto(mannequin);
    }

    public async Task<bool> DeleteMannequinAsync(
        Guid userId,
        Guid mannequinId,
        CancellationToken cancellationToken = default)
    {
        var mannequin = await _dbContext.Mannequins
            .FirstOrDefaultAsync(m => m.Id == mannequinId && m.UserId == userId, cancellationToken);

        if (mannequin is null)
        {
            return false;
        }

        var wasDefault = mannequin.IsDefault;
        _dbContext.Mannequins.Remove(mannequin);

        if (wasDefault)
        {
            var replacement = await _dbContext.Mannequins
                .Where(m => m.UserId == userId && m.Id != mannequinId)
                .OrderByDescending(m => m.UpdatedAt)
                .FirstOrDefaultAsync(cancellationToken);

            if (replacement is not null)
            {
                replacement.IsDefault = true;
            }
        }

        await _dbContext.SaveChangesAsync(cancellationToken);
        return true;
    }

    public async Task<MannequinDto> SetDefaultMannequinAsync(
        Guid userId,
        Guid mannequinId,
        CancellationToken cancellationToken = default)
    {
        var mannequins = await _dbContext.Mannequins
            .Where(m => m.UserId == userId)
            .ToListAsync(cancellationToken);

        var target = mannequins.FirstOrDefault(m => m.Id == mannequinId);
        if (target is null)
        {
            throw new KeyNotFoundException($"Mannequin {mannequinId} not found.");
        }

        foreach (var item in mannequins)
        {
            item.IsDefault = item.Id == mannequinId;
        }

        await _dbContext.SaveChangesAsync(cancellationToken);

        return MapToDto(target);
    }

    private static MannequinDto MapToDto(Mannequin mannequin) =>
        new(
            mannequin.Id,
            mannequin.Name,
            mannequin.BodyType,
            mannequin.Appearance,
            mannequin.Height,
            mannequin.Weight,
            mannequin.Shoulders,
            mannequin.Waist,
            mannequin.Hips,
            mannequin.IsDefault,
            mannequin.CreatedAt,
            mannequin.UpdatedAt
        );
}
