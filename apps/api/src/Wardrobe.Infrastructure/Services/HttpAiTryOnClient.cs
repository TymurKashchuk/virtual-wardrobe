using System.Net;
using System.Net.Http.Headers;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Wardrobe.Application.Common.Interfaces;
using Wardrobe.Application.Common.Options;

namespace Wardrobe.Infrastructure.Services;

public class HttpAiTryOnClient : IAiTryOnClient
{
    public const string HttpClientName = "AiTryOn";

    private readonly IHttpClientFactory _httpClientFactory;
    private readonly TryOnOptions _options;
    private readonly ILogger<HttpAiTryOnClient> _logger;

    public HttpAiTryOnClient(
        IHttpClientFactory httpClientFactory,
        IOptions<TryOnOptions> options,
        ILogger<HttpAiTryOnClient> logger)
    {
        _httpClientFactory = httpClientFactory;
        _options = options.Value;
        _logger = logger;
    }

    public async Task<AiTryOnProviderResult> GenerateOutfitTryOnAsync(
        IReadOnlyList<TryOnGarmentInput> garments,
        string bodyType,
        string appearance,
        CancellationToken cancellationToken = default)
    {
        if (!_options.Enabled)
        {
            return new AiTryOnProviderResult(
                "not_configured",
                "disabled",
                null,
                "AI-примірка вимкнена в конфігурації сервера.");
        }

        try
        {
            var client = _httpClientFactory.CreateClient(HttpClientName);
            using var content = new MultipartFormDataContent();

            for (var i = 0; i < garments.Count; i++)
            {
                var garment = garments[i];
                var fileContent = new ByteArrayContent(garment.ImageBytes);
                fileContent.Headers.ContentType = new MediaTypeHeaderValue("image/webp");
                content.Add(fileContent, "garment_files", $"garment_{i}.webp");
                content.Add(new StringContent(garment.CategoryCode), "category_codes");
                content.Add(new StringContent(garment.Description), "garment_descriptions");
            }

            content.Add(new StringContent(bodyType), "body_type");
            content.Add(new StringContent(appearance), "appearance");

            using var response = await client.PostAsync("/api/v1/try-on/outfit", content, cancellationToken);

            var provider = response.Headers.TryGetValues("X-TryOn-Provider", out var values)
                ? values.FirstOrDefault() ?? "ai-service"
                : "ai-service";

            if (response.StatusCode == HttpStatusCode.TooManyRequests)
            {
                return new AiTryOnProviderResult(
                    "quota_exceeded",
                    provider,
                    null,
                    "Вичерпано безкоштовну денну квоту AI-примірки. Спробуйте пізніше або використайте 3D-огляд.");
            }

            if (!response.IsSuccessStatusCode)
            {
                _logger.LogWarning(
                    "AI try-on service returned status {StatusCode}.",
                    (int)response.StatusCode);
                return new AiTryOnProviderResult(
                    "provider_busy",
                    provider,
                    null,
                    "Сервіс AI-примірки зараз перевантажений або прокидається. Спробуйте ще раз через хвилину.");
            }

            var bytes = await response.Content.ReadAsByteArrayAsync(cancellationToken);
            return new AiTryOnProviderResult("ok", provider, bytes, null);
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            return new AiTryOnProviderResult(
                "timeout",
                "ai-service",
                null,
                "Перевищено час очікування AI-примірки. Спробуйте ще раз трохи пізніше.");
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "AI try-on request failed.");
            return new AiTryOnProviderResult(
                "provider_busy",
                "ai-service",
                null,
                "Не вдалося з'єднатися з AI-сервісом примірки. Перевірте, що контейнер ai-service запущений.");
        }
    }
}
