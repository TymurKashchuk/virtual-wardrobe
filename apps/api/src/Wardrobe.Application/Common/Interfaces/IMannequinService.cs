using Wardrobe.Application.Mannequins.Models;

namespace Wardrobe.Application.Common.Interfaces;

public interface IMannequinService
{
    Task<MannequinListResponse> GetMannequinsAsync(Guid userId, CancellationToken cancellationToken = default);
    Task<MannequinDto?> GetMannequinByIdAsync(Guid userId, Guid mannequinId, CancellationToken cancellationToken = default);
    Task<MannequinDto> CreateMannequinAsync(Guid userId, CreateMannequinRequest request, CancellationToken cancellationToken = default);
    Task<MannequinDto> UpdateMannequinAsync(Guid userId, Guid mannequinId, UpdateMannequinRequest request, CancellationToken cancellationToken = default);
    Task<bool> DeleteMannequinAsync(Guid userId, Guid mannequinId, CancellationToken cancellationToken = default);
    Task<MannequinDto> SetDefaultMannequinAsync(Guid userId, Guid mannequinId, CancellationToken cancellationToken = default);
}
