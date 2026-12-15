using Wardrobe.Domain.Enums;

namespace Wardrobe.Application.Items.Models;

public record ItemAvailabilityResponse(
    Guid Id,
    ItemAvailabilityStatus AvailabilityStatus
);
