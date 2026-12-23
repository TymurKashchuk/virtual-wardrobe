using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Wardrobe.Application.Common.Interfaces;
using Wardrobe.Application.Common.Options;
using Wardrobe.Infrastructure.Persistence;
using Wardrobe.Infrastructure.Services;

namespace Wardrobe.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructureServices(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        var connectionString = configuration.GetConnectionString("DefaultConnection")
            ?? throw new InvalidOperationException("Connection string 'DefaultConnection' not found.");

        services.AddDbContext<WardrobeDbContext>(options =>
            options.UseNpgsql(connectionString));

        services.AddScoped<IWardrobeDbContext>(provider =>
            provider.GetRequiredService<WardrobeDbContext>());

        services.AddSingleton<IPasswordHasherService, PasswordHasherService>();
        services.AddScoped<IJwtTokenService, JwtTokenService>();
        services.AddScoped<IEmailSenderService, EmailSenderService>();
        services.AddScoped<IGoogleTokenValidator, GoogleTokenValidator>();

        services.AddSingleton<IFileStorageService, LocalFileStorageService>();
        services.AddSingleton<IImageProcessorService, SkiaImageProcessorService>();

        var aiOptions = configuration.GetSection(AiServiceOptions.SectionName).Get<AiServiceOptions>()
            ?? new AiServiceOptions();
        var tryOnOptions = configuration.GetSection(TryOnOptions.SectionName).Get<TryOnOptions>()
            ?? new TryOnOptions();

        services.AddHttpClient(HttpAiPhotoService.HttpClientName, client =>
        {
            if (Uri.TryCreate(aiOptions.BaseUrl, UriKind.Absolute, out var baseUri))
            {
                client.BaseAddress = baseUri;
            }
            client.Timeout = TimeSpan.FromSeconds(Math.Clamp(aiOptions.TimeoutSeconds, 1, 60));
        });

        services.AddHttpClient(HttpAiTryOnClient.HttpClientName, client =>
        {
            if (Uri.TryCreate(aiOptions.BaseUrl, UriKind.Absolute, out var baseUri))
            {
                client.BaseAddress = baseUri;
            }
            client.Timeout = TimeSpan.FromSeconds(Math.Clamp(tryOnOptions.TimeoutSeconds, 10, 180));
        });

        services.AddScoped<HttpAiPhotoService>();
        services.AddScoped<IBackgroundRemovalService>(sp => sp.GetRequiredService<HttpAiPhotoService>());
        services.AddScoped<IGarmentClassifierService>(sp => sp.GetRequiredService<HttpAiPhotoService>());
        services.AddScoped<IAiTryOnClient, HttpAiTryOnClient>();

        return services;
    }
}
