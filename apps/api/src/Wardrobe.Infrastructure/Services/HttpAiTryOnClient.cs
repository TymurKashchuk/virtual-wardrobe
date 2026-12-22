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

    public async Task<AiTryOnProviderResult> GenerateTryOnAsync(
        byte[] garmentBytes,
        byte[]? personBytes,
        string bodyType,
        string appearance,
        string categoryCode,
        string garmentDescription,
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

            var garmentContent = new ByteArrayContent(garmentBytes);
            garmentContent.Headers.ContentType = new MediaTypeHeaderValue("image/webp");
            content.Add(garmentContent, "garment_file", "garment.webp");

            if (personBytes is { Length: > 0 })
            {
                var personContent = new ByteArrayContent(personBytes);
                personContent.Headers.ContentType = new MediaTypeHeaderValue("image/webp");
                content.Add(personContent, "person_file", "person.webp");
            }

            content.Add(new StringContent(bodyType), "body_type");
            content.Add(new StringContent(appearance), "appearance");
            content.Add(new StringContent(categoryCode), "category_code");
            content.Add(new StringContent(garmentDescription), "garment_description");

            using var response = await client.PostAsync("/api/v1/try-on", content, cancellationToken);

            if (response.StatusCode == HttpStatusCode.TooManyRequests)
            {
                return new AiTryOnProviderResult(
                    "quota_exceeded",
                    "huggingface",
                    null,
                    "Вичерпано безкоштовну денну квоту Hugging Face ZeroGPU. Спробуйте пізніше або використайте 3D-огляд.");
            }

            if (!response.IsSuccessStatusCode)
            {
                _logger.LogWarning(
                    "AI try-on service returned status {StatusCode}.",
                    (int)response.StatusCode);
                return new AiTryOnProviderResult(
                    "provider_busy",
                    "huggingface",
                    null,
                    "Сервіс AI-примірки зараз перевантажений або прокидається. Спробуйте ще раз через хвилину.");
            }

            var bytes = await response.Content.ReadAsByteArrayAsync(cancellationToken);
            return new AiTryOnProviderResult("ok", "huggingface", bytes, null);
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            return new AiTryOnProviderResult(
                "timeout",
                "huggingface",
                null,
                "Перевищено час очікування AI-примірки. Спробуйте ще раз трохи пізніше.");
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "AI try-on request failed.");
            return new AiTryOnProviderResult(
                "provider_busy",
                "huggingface",
                null,
                "Не вдалося з'єднатися з AI-сервісом примірки. Перевірте, що контейнер ai-service запущений.");
        }
    }
}
