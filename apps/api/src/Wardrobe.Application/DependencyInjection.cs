using FluentValidation;
using Microsoft.Extensions.DependencyInjection;
using Wardrobe.Application.Auth.Services;
using Wardrobe.Application.Common.Interfaces;
using Wardrobe.Application.Items.Services;
using Wardrobe.Application.Mannequins.Services;
using Wardrobe.Application.Outfits.Services;
using Wardrobe.Application.Profile.Services;
using Wardrobe.Application.Recommendations.Services;

namespace Wardrobe.Application;

public static class DependencyInjection
{
    public static IServiceCollection AddApplicationServices(this IServiceCollection services)
    {
        services.AddValidatorsFromAssembly(typeof(DependencyInjection).Assembly);
        services.AddScoped<IAuthService, AuthService>();
        services.AddScoped<IItemService, ItemService>();
        services.AddScoped<IItemAutoFillService, ItemAutoFillService>();
        services.AddScoped<IMannequinService, MannequinService>();
        services.AddScoped<IVirtualTryOnService, CachedVirtualTryOnService>();
        services.AddScoped<IOutfitService, OutfitService>();
        services.AddScoped<IOutfitShareService, OutfitShareService>();
        services.AddScoped<IProfileService, ProfileService>();
        services.AddScoped<IRecommendationService, RecommendationService>();

        return services;
    }
}
