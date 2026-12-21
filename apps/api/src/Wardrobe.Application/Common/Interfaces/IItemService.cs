using Wardrobe.Application.Common.Models;
using Wardrobe.Application.Items.Models;
using Wardrobe.Domain.Enums;

namespace Wardrobe.Application.Common.Interfaces;

public interface IItemService
{
    Task<ItemDto> CreateItemAsync(Guid userId, CreateItemRequest request, CancellationToken cancellationToken = default);
    Task<PagedResult<ItemDto>> GetItemsAsync(Guid userId, ItemFilterQuery query, CancellationToken cancellationToken = default);
    Task<WardrobeSummaryDto> GetSummaryAsync(Guid userId, CancellationToken cancellationToken = default);
    Task<ItemDto?> GetItemByIdAsync(Guid userId, Guid itemId, CancellationToken cancellationToken = default);
    Task<string?> GetItemCutoutKeyAsync(Guid userId, Guid itemId, CancellationToken cancellationToken = default);
    Task<string?> GetItemTextureKeyAsync(Guid userId, Guid itemId, CancellationToken cancellationToken = default);
    Task<ItemDto> UpdateItemAsync(Guid userId, Guid itemId, UpdateItemRequest request, CancellationToken cancellationToken = default);
    Task<ItemAvailabilityResponse> UpdateItemAvailabilityAsync(Guid userId, Guid itemId, ItemAvailabilityStatus status, CancellationToken cancellationToken = default);
    Task<ClearLaundryResponse> ClearLaundryAsync(Guid userId, CancellationToken cancellationToken = default);
    Task DeleteItemAsync(Guid userId, Guid itemId, CancellationToken cancellationToken = default);
}
