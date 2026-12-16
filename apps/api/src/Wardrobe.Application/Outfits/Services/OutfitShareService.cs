using System.Security.Cryptography;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Wardrobe.Application.Common.Interfaces;
using Wardrobe.Application.Common.Options;
using Wardrobe.Application.Outfits.Models;
using Wardrobe.Domain.Entities;

namespace Wardrobe.Application.Outfits.Services;

public class OutfitShareService : IOutfitShareService
{
    private const int TokenByteLength = 32;

    private readonly IWardrobeDbContext _dbContext;
    private readonly AppOptions _appOptions;

    public OutfitShareService(
        IWardrobeDbContext dbContext,
        IOptions<AppOptions> appOptions)
    {
        _dbContext = dbContext;
        _appOptions = appOptions.Value;
    }

    public async Task<ShareLinkResponse> CreateOrRotateShareLinkAsync(
        Guid userId,
        Guid outfitId,
        CreateShareLinkRequest request,
        CancellationToken cancellationToken = default)
    {
        var outfitExists = await _dbContext.Outfits
            .AsNoTracking()
            .AnyAsync(o => o.Id == outfitId && o.UserId == userId, cancellationToken);

        if (!outfitExists)
        {
            throw new KeyNotFoundException($"Outfit with ID '{outfitId}' was not found.");
        }

        var now = DateTimeOffset.UtcNow;
        var rawToken = GenerateToken();
        var tokenHash = HashToken(rawToken);
        DateTimeOffset? expiresAt = request.ExpiresInHours.HasValue
            ? now.AddHours(request.ExpiresInHours.Value)
            : null;

        var existingLink = await _dbContext.OutfitShareLinks
            .FirstOrDefaultAsync(sl => sl.OutfitId == outfitId && sl.UserId == userId, cancellationToken);

        if (existingLink != null)
        {
            existingLink.TokenHash = tokenHash;
            existingLink.ExpiresAt = expiresAt;
            existingLink.RevokedAt = null;
            existingLink.CreatedAt = now;
        }
        else
        {
            var newLink = new OutfitShareLink
            {
                OutfitId = outfitId,
                UserId = userId,
                TokenHash = tokenHash,
                ExpiresAt = expiresAt,
                RevokedAt = null,
                CreatedAt = now
            };
            _dbContext.OutfitShareLinks.Add(newLink);
        }

        await _dbContext.SaveChangesAsync(cancellationToken);

        var baseUrl = (_appOptions.FrontendBaseUrl ?? "http://localhost:5173").TrimEnd('/');
        var shareUrl = $"{baseUrl}/shared/outfits/{rawToken}";

        return new ShareLinkResponse(rawToken, shareUrl, expiresAt);
    }

    public async Task<ShareLinkStatusResponse> GetShareStatusAsync(
        Guid userId,
        Guid outfitId,
        CancellationToken cancellationToken = default)
    {
        var outfitExists = await _dbContext.Outfits
            .AsNoTracking()
            .AnyAsync(o => o.Id == outfitId && o.UserId == userId, cancellationToken);

        if (!outfitExists)
        {
            throw new KeyNotFoundException($"Outfit with ID '{outfitId}' was not found.");
        }

        var link = await _dbContext.OutfitShareLinks
            .AsNoTracking()
            .FirstOrDefaultAsync(sl => sl.OutfitId == outfitId && sl.UserId == userId, cancellationToken);

        var now = DateTimeOffset.UtcNow;
        var isActive = link != null
            && link.RevokedAt == null
            && (link.ExpiresAt == null || link.ExpiresAt > now);

        return isActive
            ? new ShareLinkStatusResponse(true, link!.ExpiresAt, link.CreatedAt)
            : new ShareLinkStatusResponse(false, null, null);
    }

    public async Task RevokeShareLinkAsync(
        Guid userId,
        Guid outfitId,
        CancellationToken cancellationToken = default)
    {
        var outfitExists = await _dbContext.Outfits
            .AsNoTracking()
            .AnyAsync(o => o.Id == outfitId && o.UserId == userId, cancellationToken);

        if (!outfitExists)
        {
            throw new KeyNotFoundException($"Outfit with ID '{outfitId}' was not found.");
        }

        var link = await _dbContext.OutfitShareLinks
            .FirstOrDefaultAsync(sl => sl.OutfitId == outfitId && sl.UserId == userId, cancellationToken);

        if (link == null || link.RevokedAt != null)
        {
            return;
        }

        link.RevokedAt = DateTimeOffset.UtcNow;
        await _dbContext.SaveChangesAsync(cancellationToken);
    }

    public async Task<SharedOutfitDto?> GetSharedOutfitAsync(
        string token,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(token))
        {
            return null;
        }

        var trimmedToken = token.Trim();
        var tokenHash = HashToken(trimmedToken);
        var now = DateTimeOffset.UtcNow;

        var link = await _dbContext.OutfitShareLinks
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Include(sl => sl.User)
            .Include(sl => sl.Outfit)
                .ThenInclude(o => o!.OutfitItems)
                    .ThenInclude(oi => oi.Item)
                        .ThenInclude(i => i!.Category)
            .Include(sl => sl.Outfit)
                .ThenInclude(o => o!.OutfitItems)
                    .ThenInclude(oi => oi.Item)
                        .ThenInclude(i => i!.ItemColors)
                            .ThenInclude(ic => ic.Color)
            .FirstOrDefaultAsync(sl => sl.TokenHash == tokenHash, cancellationToken);

        if (link == null
            || link.RevokedAt != null
            || (link.ExpiresAt != null && link.ExpiresAt <= now)
            || link.Outfit == null)
        {
            return null;
        }

        var escapedToken = Uri.EscapeDataString(trimmedToken);
        var items = link.Outfit.OutfitItems
            .Where(oi => oi.Item != null)
            .OrderBy(oi => oi.Position)
            .Select(oi =>
            {
                var item = oi.Item!;
                var primaryColorHex = item.ItemColors
                    .FirstOrDefault(ic => ic.IsPrimary)?.Color?.Hex;

                return new SharedOutfitItemDto(
                    item.Id,
                    item.Name,
                    item.Category?.NameUk ?? string.Empty,
                    primaryColorHex,
                    $"/api/v1/shared/outfits/{escapedToken}/items/{item.Id}/thumb");
            })
            .ToList();

        var authorDisplayName = string.IsNullOrWhiteSpace(link.User?.DisplayName)
            ? null
            : link.User.DisplayName;

        return new SharedOutfitDto(
            link.Outfit.Name,
            link.Outfit.Style,
            authorDisplayName,
            items,
            link.ExpiresAt);
    }

    public async Task<string?> GetSharedItemThumbKeyAsync(
        string token,
        Guid itemId,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(token))
        {
            return null;
        }

        var tokenHash = HashToken(token.Trim());
        var now = DateTimeOffset.UtcNow;

        var thumbKey = await _dbContext.OutfitShareLinks
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(sl => sl.TokenHash == tokenHash
                && sl.RevokedAt == null
                && (sl.ExpiresAt == null || sl.ExpiresAt > now))
            .SelectMany(sl => sl.Outfit!.OutfitItems)
            .Where(oi => oi.ItemId == itemId)
            .Select(oi => oi.Item!.ThumbKey)
            .FirstOrDefaultAsync(cancellationToken);

        return string.IsNullOrWhiteSpace(thumbKey) ? null : thumbKey;
    }

    private static string GenerateToken()
    {
        var bytes = RandomNumberGenerator.GetBytes(TokenByteLength);
        return Convert.ToBase64String(bytes)
            .Replace('+', '-')
            .Replace('/', '_')
            .TrimEnd('=');
    }

    internal static string HashToken(string rawToken)
    {
        var hashBytes = SHA256.HashData(Encoding.UTF8.GetBytes(rawToken));
        return Convert.ToHexString(hashBytes).ToLowerInvariant();
    }
}
