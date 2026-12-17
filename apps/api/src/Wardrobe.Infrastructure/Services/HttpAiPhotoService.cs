using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json.Serialization;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Wardrobe.Application.Common.Interfaces;
using Wardrobe.Application.Common.Models;
using Wardrobe.Application.Common.Options;

namespace Wardrobe.Infrastructure.Services;

public class HttpAiPhotoService : IBackgroundRemovalService, IGarmentClassifierService
{
    public const string HttpClientName = "AiService";

    private readonly IHttpClientFactory _httpClientFactory;
    private readonly AiServiceOptions _options;
    private readonly ILogger<HttpAiPhotoService> _logger;

    public HttpAiPhotoService(
        IHttpClientFactory httpClientFactory,
        IOptions<AiServiceOptions> options,
        ILogger<HttpAiPhotoService> logger)
    {
        _httpClientFactory = httpClientFactory;
        _options = options.Value;
        _logger = logger;
    }

    public Task<byte[]?> RemoveBackgroundAsync(
        byte[] imageBytes,
        string fileName,
        CancellationToken cancellationToken = default)
    {
        return PostImageForBytesAsync("/api/v1/cutout", imageBytes, fileName, cancellationToken);
    }

    public Task<byte[]?> BuildGarmentTextureAsync(
        byte[] imageBytes,
        string fileName,
        CancellationToken cancellationToken = default)
    {
        return PostImageForBytesAsync("/api/v1/texture", imageBytes, fileName, cancellationToken);
    }

    public async Task<GarmentClassificationResult?> ClassifyAsync(
        byte[] imageBytes,
        string fileName,
        CancellationToken cancellationToken = default)
    {
        if (!_options.Enabled || imageBytes.Length == 0)
        {
            return null;
        }

        try
        {
            var client = _httpClientFactory.CreateClient(HttpClientName);
            using var content = CreateImageMultipartContent(imageBytes, fileName);
            using var response = await client.PostAsync("/api/v1/classify", content, cancellationToken);

            if (!response.IsSuccessStatusCode)
            {
                _logger.LogWarning(
                    "AI service classify returned status {StatusCode}.",
                    (int)response.StatusCode);
                return null;
            }

            var payload = await response.Content.ReadFromJsonAsync<AiClassifyResponseDto>(
                cancellationToken: cancellationToken);

            if (payload == null)
            {
                return null;
            }

            return new GarmentClassificationResult(
                payload.CategoryCode,
                payload.GarmentTypeCode,
                payload.StyleCode,
                payload.SeasonsMask,
                payload.PrimaryColorCode,
                payload.SecondaryColorCodes ?? [],
                payload.CategoryConfidence,
                payload.GarmentTypeConfidence,
                payload.StyleConfidence,
                payload.SeasonsConfidence);
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            throw;
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "AI service classify request failed.");
            return null;
        }
    }

    private async Task<byte[]?> PostImageForBytesAsync(
        string endpoint,
        byte[] imageBytes,
        string fileName,
        CancellationToken cancellationToken)
    {
        if (!_options.Enabled || imageBytes.Length == 0)
        {
            return null;
        }

        try
        {
            var client = _httpClientFactory.CreateClient(HttpClientName);
            using var content = CreateImageMultipartContent(imageBytes, fileName);
            using var response = await client.PostAsync(endpoint, content, cancellationToken);

            if (!response.IsSuccessStatusCode)
            {
                _logger.LogWarning(
                    "AI service endpoint {Endpoint} returned status {StatusCode}.",
                    endpoint,
                    (int)response.StatusCode);
                return null;
            }

            var bytes = await response.Content.ReadAsByteArrayAsync(cancellationToken);
            return bytes.Length > 0 ? bytes : null;
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            throw;
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "AI service endpoint {Endpoint} failed.", endpoint);
            return null;
        }
    }

    private static MultipartFormDataContent CreateImageMultipartContent(byte[] imageBytes, string fileName)
    {
        var form = new MultipartFormDataContent();
        var fileContent = new ByteArrayContent(imageBytes);
        fileContent.Headers.ContentType = new MediaTypeHeaderValue("image/webp");
        var safeName = string.IsNullOrWhiteSpace(fileName) ? "item.webp" : fileName;
        form.Add(fileContent, "file", safeName);
        return form;
    }

    private sealed class AiClassifyResponseDto
    {
        [JsonPropertyName("category_code")]
        public string? CategoryCode { get; set; }

        [JsonPropertyName("garment_type_code")]
        public string? GarmentTypeCode { get; set; }

        [JsonPropertyName("style_code")]
        public string? StyleCode { get; set; }

        [JsonPropertyName("seasons_mask")]
        public short? SeasonsMask { get; set; }

        [JsonPropertyName("primary_color_code")]
        public string? PrimaryColorCode { get; set; }

        [JsonPropertyName("secondary_color_codes")]
        public List<string>? SecondaryColorCodes { get; set; }

        [JsonPropertyName("category_confidence")]
        public double CategoryConfidence { get; set; }

        [JsonPropertyName("garment_type_confidence")]
        public double GarmentTypeConfidence { get; set; }

        [JsonPropertyName("style_confidence")]
        public double StyleConfidence { get; set; }

        [JsonPropertyName("seasons_confidence")]
        public double SeasonsConfidence { get; set; }
    }
}
