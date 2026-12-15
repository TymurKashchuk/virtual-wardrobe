using Wardrobe.Domain.Enums;

namespace Wardrobe.Application.Items.Models;

public record UpdateItemAvailabilityRequest(
    ItemAvailabilityStatus Status
);
