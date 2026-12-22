from io import BytesIO

from fastapi.testclient import TestClient
from PIL import Image, ImageDraw

from app.main import _warmup_models, app
from app.services.classifier import (
    SEASON_AUTUMN,
    SEASON_SPRING,
    SEASON_SUMMER,
    SEASON_WINTER,
    classify_garment,
    resolve_seasons_mask,
)
from app.services.colors import extract_palette_colors
from app.services.cutout import build_garment_texture, crop_to_content
from app.services.tryon import (
    TryOnProviderBusyError,
    TryOnQuotaExceededError,
    map_category_to_vton,
)

client = TestClient(app)


def make_png_bytes(image: Image.Image) -> bytes:
    buffer = BytesIO()
    image.save(buffer, format="PNG")
    return buffer.getvalue()


def test_health_returns_ok():
    response = client.get("/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "Healthy"
    assert body["service"] == "wardrobe-ai-service"


def test_crop_to_content_trims_transparent_margins():
    canvas = Image.new("RGBA", (200, 200), (0, 0, 0, 0))
    draw = ImageDraw.Draw(canvas)
    draw.rectangle([80, 70, 120, 130], fill=(229, 57, 53, 255))

    cropped = crop_to_content(canvas, padding=10)
    assert cropped.width < 200
    assert cropped.height < 200


def test_build_garment_texture_produces_square_rgb_image():
    cutout = Image.new("RGBA", (120, 180), (0, 0, 0, 0))
    draw = ImageDraw.Draw(cutout)
    draw.rectangle([20, 20, 100, 160], fill=(30, 136, 229, 255))

    texture = build_garment_texture(cutout, size=256)
    assert texture.size == (256, 256)
    assert texture.mode == "RGB"


def test_extract_palette_colors_detects_primary_and_secondary():
    image = Image.new("RGBA", (100, 100), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    draw.rectangle([0, 0, 99, 69], fill=(30, 136, 229, 255))
    draw.rectangle([0, 70, 99, 99], fill=(229, 57, 53, 255))

    primary, secondary = extract_palette_colors(image)
    assert primary == "blue"
    assert "red" in secondary


def test_extract_palette_colors_keeps_shadowed_red_as_red():
    image = Image.new("RGBA", (100, 100), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    draw.rectangle([0, 0, 99, 59], fill=(198, 40, 40, 255))
    draw.rectangle([0, 60, 99, 99], fill=(154, 20, 20, 255))

    primary, _ = extract_palette_colors(image)
    assert primary == "red"


def test_extract_palette_colors_keeps_off_white_fabric_as_white():
    image = Image.new("RGBA", (100, 100), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    draw.rectangle([0, 0, 99, 59], fill=(220, 218, 214, 255))
    draw.rectangle([0, 60, 99, 99], fill=(188, 186, 182, 255))

    primary, _ = extract_palette_colors(image)
    assert primary == "white"


def test_extract_palette_colors_detects_charcoal_as_grey():
    image = Image.new("RGBA", (100, 100), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    draw.rectangle([0, 0, 99, 59], fill=(68, 68, 70, 255))
    draw.rectangle([0, 60, 99, 99], fill=(56, 56, 58, 255))

    primary, _ = extract_palette_colors(image)
    assert primary == "grey"


def test_extract_palette_colors_detects_cream_fleece_as_beige():
    image = Image.new("RGBA", (100, 100), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    draw.rectangle([0, 0, 99, 79], fill=(228, 214, 192, 255))
    draw.rectangle([0, 80, 99, 99], fill=(20, 20, 20, 255))

    primary, secondary = extract_palette_colors(image)
    assert primary == "beige"
    assert "black" in secondary


def test_classify_garment_detects_pants_silhouette():
    image = Image.new("RGBA", (120, 200), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    draw.rectangle([20, 10, 100, 95], fill=(20, 20, 20, 255))
    draw.rectangle([20, 95, 50, 195], fill=(20, 20, 20, 255))
    draw.rectangle([70, 95, 100, 195], fill=(20, 20, 20, 255))

    result = classify_garment(image)
    assert result.garment_type_code == "pants"
    assert result.category_code == "bottom"
    assert result.primary_color_code == "black"


def test_classify_garment_detects_sneakers_silhouette():
    image = Image.new("RGBA", (200, 110), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    draw.rectangle([10, 15, 190, 100], fill=(250, 250, 250, 255))

    result = classify_garment(image)
    assert result.garment_type_code == "sneakers"
    assert result.category_code == "shoes"
    assert result.primary_color_code == "white"


def test_resolve_seasons_mask_uses_clip_profile_for_summer_dress():
    mask, conf = resolve_seasons_mask("dress", "summer_only", 0.78)
    assert mask == SEASON_SUMMER
    assert conf == 0.78


def test_resolve_seasons_mask_uses_clip_profile_for_heavy_winter_jacket():
    mask, conf = resolve_seasons_mask("jacket", "winter_heavy", 0.75)
    assert mask == SEASON_WINTER
    assert conf == 0.75

    autumn_winter_mask, _ = resolve_seasons_mask("jacket", "winter_heavy", 0.55)
    assert autumn_winter_mask == (SEASON_WINTER | SEASON_AUTUMN)


def test_resolve_seasons_mask_falls_back_on_low_confidence_or_fixed_garment():
    low_conf_mask, low_conf = resolve_seasons_mask("dress", "summer_only", 0.25)
    assert low_conf_mask == (SEASON_SPRING | SEASON_SUMMER | SEASON_AUTUMN)
    assert low_conf == 0.65

    shorts_mask, _ = resolve_seasons_mask("shorts", "winter_heavy", 0.90)
    assert shorts_mask == SEASON_SUMMER


def test_cutout_endpoint_rejects_invalid_bytes():
    response = client.post(
        "/api/v1/cutout",
        files={"file": ("broken.png", b"not-an-image", "image/png")},
    )
    assert response.status_code == 400


def test_classify_endpoint_returns_json_with_mocked_rembg(monkeypatch):
    sample = Image.new("RGBA", (120, 120), (229, 57, 53, 255))
    monkeypatch.setattr(
        "app.routers.classification.remove_background",
        lambda img: img,
    )

    response = client.post(
        "/api/v1/classify",
        files={"file": ("shirt.png", make_png_bytes(sample), "image/png")},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["primary_color_code"] == "red"
    assert body["category_code"] == "top"


def test_warmup_models_invokes_cutout_and_classifier(monkeypatch):
    called: list[str] = []
    monkeypatch.setattr("app.main.warmup_cutout", lambda: called.append("cutout"))
    monkeypatch.setattr("app.main.warmup_classifier", lambda: called.append("classifier"))

    _warmup_models()
    assert called == ["cutout", "classifier"]


def test_map_category_to_vton():
    assert map_category_to_vton("dress") == "dresses"
    assert map_category_to_vton("bottom") == "lower_body"
    assert map_category_to_vton("top") == "upper_body"
    assert map_category_to_vton("outerwear") == "upper_body"


def test_tryon_endpoint_returns_webp_with_mocked_provider(monkeypatch):
    garment = Image.new("RGBA", (120, 120), (30, 136, 229, 255))
    rendered = Image.new("RGB", (256, 384), (240, 240, 240))
    monkeypatch.setattr(
        "app.routers.tryon.generate_tryon_image",
        lambda **kwargs: rendered,
    )

    response = client.post(
        "/api/v1/try-on",
        files={"garment_file": ("shirt.png", make_png_bytes(garment), "image/png")},
        data={
            "body_type": "female",
            "appearance": "light",
            "category_code": "top",
            "garment_description": "blue shirt",
        },
    )
    assert response.status_code == 200
    assert response.headers["content-type"] == "image/webp"
    assert len(response.content) > 0


def test_tryon_endpoint_maps_quota_and_busy_errors(monkeypatch):
    garment = Image.new("RGBA", (80, 80), (229, 57, 53, 255))

    def raise_quota(**kwargs):
        raise TryOnQuotaExceededError("Quota exceeded")

    monkeypatch.setattr("app.routers.tryon.generate_tryon_image", raise_quota)
    quota_res = client.post(
        "/api/v1/try-on",
        files={"garment_file": ("dress.png", make_png_bytes(garment), "image/png")},
    )
    assert quota_res.status_code == 429

    def raise_busy(**kwargs):
        raise TryOnProviderBusyError("Busy")

    monkeypatch.setattr("app.routers.tryon.generate_tryon_image", raise_busy)
    busy_res = client.post(
        "/api/v1/try-on",
        files={"garment_file": ("dress.png", make_png_bytes(garment), "image/png")},
    )
    assert busy_res.status_code == 503
