from io import BytesIO

from fastapi.testclient import TestClient
from PIL import Image, ImageDraw

from app.main import app
from app.services.classifier import classify_garment
from app.services.colors import extract_palette_colors
from app.services.cutout import build_garment_texture, crop_to_content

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
    draw.rectangle([0, 0, 99, 59], fill=(238, 238, 234, 255))
    draw.rectangle([0, 60, 99, 99], fill=(224, 224, 220, 255))

    primary, _ = extract_palette_colors(image)
    assert primary == "white"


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
