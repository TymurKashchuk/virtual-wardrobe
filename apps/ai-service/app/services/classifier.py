import os

import numpy as np
from PIL import Image

from app.schemas import GarmentClassificationResponse
from app.services.colors import extract_palette_colors

SEASON_WINTER = 1
SEASON_SPRING = 2
SEASON_SUMMER = 4
SEASON_AUTUMN = 8
SEASON_ALL = 15

GARMENT_DEFAULT_SEASONS: dict[str, int] = {
    "tshirt": SEASON_SPRING | SEASON_SUMMER | SEASON_AUTUMN,
    "sweater": SEASON_WINTER | SEASON_SPRING | SEASON_AUTUMN,
    "hoodie": SEASON_WINTER | SEASON_SPRING | SEASON_AUTUMN,
    "shirt": SEASON_ALL,
    "pants": SEASON_ALL,
    "shorts": SEASON_SUMMER,
    "skirt": SEASON_SPRING | SEASON_SUMMER | SEASON_AUTUMN,
    "dress": SEASON_SPRING | SEASON_SUMMER | SEASON_AUTUMN,
    "jacket": SEASON_WINTER | SEASON_SPRING | SEASON_AUTUMN,
    "coat": SEASON_WINTER | SEASON_AUTUMN,
    "sneakers": SEASON_SPRING | SEASON_SUMMER | SEASON_AUTUMN,
    "shoes": SEASON_ALL,
    "headwear": SEASON_WINTER | SEASON_SPRING | SEASON_AUTUMN,
    "eyewear": SEASON_SPRING | SEASON_SUMMER,
    "bag": SEASON_ALL,
}

GARMENT_CATEGORY_MAP: dict[str, str] = {
    "tshirt": "top",
    "sweater": "top",
    "hoodie": "top",
    "shirt": "top",
    "pants": "bottom",
    "shorts": "bottom",
    "skirt": "bottom",
    "dress": "dress",
    "jacket": "outerwear",
    "coat": "outerwear",
    "sneakers": "shoes",
    "shoes": "shoes",
    "headwear": "accessories",
    "eyewear": "accessories",
    "bag": "accessories",
}

GARMENT_PROMPTS: list[tuple[str, str]] = [
    ("jacket", "a studio photo of a jacket, puffer jacket, leather jacket, or windbreaker"),
    ("coat", "a studio photo of a long coat, trench coat, or overcoat"),
    ("dress", "a studio photo of a woman's dress, mini dress, or sundress"),
    ("tshirt", "a studio photo of a short-sleeve t-shirt, tee, or polo shirt"),
    ("sweater", "a studio photo of a knitted sweater, jumper, or crewneck pullover without a hood"),
    ("hoodie", "a studio photo of a hoodie sweatshirt with a hood"),
    ("shirt", "a studio photo of a button-up collared shirt or blouse"),
    ("pants", "a studio photo of long pants, trousers, chinos, or denim jeans"),
    ("shorts", "a studio photo of short pants or denim shorts"),
    ("skirt", "a studio photo of a skirt"),
    ("sneakers", "a studio photo of athletic sneakers, trainers, or running shoes"),
    ("shoes", "a studio photo of formal shoes, loafers, boots, or heels"),
    ("headwear", "a studio photo of a baseball cap, beanie, or hat"),
    ("eyewear", "a studio photo of sunglasses or eyeglasses"),
    ("bag", "a studio photo of a handbag, backpack, shoulder bag, or tote bag"),
]

STYLE_PROMPTS: list[tuple[str, str]] = [
    ("casual", "everyday casual street style clothing"),
    ("sport", "athletic sportswear gym activewear clothing"),
    ("business", "formal office business smart classic clothing"),
    ("evening", "elegant evening party cocktail formal wear"),
]

_clip_bundle = None
_clip_unavailable = False


def _get_clip_bundle():
    global _clip_bundle, _clip_unavailable
    if _clip_bundle is not None:
        return _clip_bundle
    if _clip_unavailable or os.getenv("AI_CLASSIFIER_BACKEND", "auto") == "silhouette":
        return None

    try:
        import open_clip
        import torch

        model_name = os.getenv("CLIP_MODEL", "ViT-B-32")
        pretrained = os.getenv("CLIP_PRETRAINED", "laion2b_s34b_b79k")

        model, _, preprocess = open_clip.create_model_and_transforms(
            model_name,
            pretrained=pretrained,
        )
        model.eval()
        tokenizer = open_clip.get_tokenizer(model_name)

        garment_codes = [code for code, _ in GARMENT_PROMPTS]
        garment_texts = tokenizer([text for _, text in GARMENT_PROMPTS])
        style_codes = [code for code, _ in STYLE_PROMPTS]
        style_texts = tokenizer([text for _, text in STYLE_PROMPTS])

        with torch.no_grad():
            garment_features = model.encode_text(garment_texts)
            garment_features = garment_features / garment_features.norm(dim=-1, keepdim=True)

            style_features = model.encode_text(style_texts)
            style_features = style_features / style_features.norm(dim=-1, keepdim=True)

        _clip_bundle = (
            torch,
            model,
            preprocess,
            garment_codes,
            garment_features,
            style_codes,
            style_features,
        )
        return _clip_bundle
    except Exception:
        _clip_unavailable = True
        return None


def warmup_classifier() -> None:
    _get_clip_bundle()


def _classify_with_clip(cutout: Image.Image) -> tuple[str, float, str, float] | None:
    bundle = _get_clip_bundle()
    if bundle is None:
        return None

    (
        torch,
        model,
        preprocess,
        garment_codes,
        garment_features,
        style_codes,
        style_features,
    ) = bundle

    white_bg = Image.new("RGBA", cutout.size, (255, 255, 255, 255))
    white_bg.alpha_composite(cutout.convert("RGBA"))
    rgb_image = white_bg.convert("RGB")

    image_tensor = preprocess(rgb_image).unsqueeze(0)

    with torch.no_grad():
        image_features = model.encode_image(image_tensor)
        image_features = image_features / image_features.norm(dim=-1, keepdim=True)

        garment_logits = (100.0 * image_features @ garment_features.T).softmax(dim=-1)[0]
        garment_idx = int(torch.argmax(garment_logits).item())
        garment_code = garment_codes[garment_idx]
        garment_conf = float(garment_logits[garment_idx].item())

        style_logits = (100.0 * image_features @ style_features.T).softmax(dim=-1)[0]
        style_idx = int(torch.argmax(style_logits).item())
        style_code = style_codes[style_idx]
        style_conf = float(style_logits[style_idx].item())

    return garment_code, garment_conf, style_code, style_conf


def compute_lower_center_gap(alpha_mask: np.ndarray) -> float:
    height, width = alpha_mask.shape
    if height < 10 or width < 10:
        return 0.0

    lower_slice = alpha_mask[int(height * 0.55) : int(height * 0.92), :]
    center_slice = lower_slice[:, int(width * 0.42) : int(width * 0.58)]
    side_left = lower_slice[:, int(width * 0.15) : int(width * 0.38)]
    side_right = lower_slice[:, int(width * 0.62) : int(width * 0.85)]

    side_density = float((side_left.mean() + side_right.mean()) / 2.0)
    center_density = float(center_slice.mean())
    if side_density < 0.20:
        return 0.0

    return max(0.0, side_density - center_density)


def classify_silhouette(cutout: Image.Image) -> tuple[str, float]:
    rgba = np.asarray(cutout.convert("RGBA"))
    alpha_mask = rgba[:, :, 3] > 128

    if not alpha_mask.any():
        return "tshirt", 0.35

    height, width = alpha_mask.shape
    aspect_ratio = height / max(1, width)
    lower_gap = compute_lower_center_gap(alpha_mask)

    if aspect_ratio < 0.48:
        return "eyewear", 0.55
    if aspect_ratio < 0.78:
        return "sneakers", 0.58
    if lower_gap > 0.25:
        if aspect_ratio > 1.25:
            return "pants", 0.68
        return "shorts", 0.62
    if aspect_ratio > 1.45:
        return "dress", 0.62
    if aspect_ratio > 1.15:
        return "jacket", 0.52
    return "tshirt", 0.56


def infer_style(garment_type: str, primary_color: str | None) -> tuple[str, float]:
    if garment_type in ("hoodie", "sneakers", "shorts"):
        return "sport", 0.55
    if garment_type in ("shirt", "coat", "shoes") and primary_color in ("black", "white", "grey", "beige", "blue"):
        return "business", 0.55
    if garment_type == "dress" and primary_color in ("black", "red", "burgundy", "purple"):
        return "evening", 0.55
    return "casual", 0.60


def classify_garment(cutout: Image.Image) -> GarmentClassificationResponse:
    primary_color, secondary_colors = extract_palette_colors(cutout)

    clip_result = _classify_with_clip(cutout)
    if clip_result is not None:
        garment_type, garment_conf, style_code, style_conf = clip_result
    else:
        garment_type, garment_conf = classify_silhouette(cutout)
        style_code, style_conf = infer_style(garment_type, primary_color)

    category_code = GARMENT_CATEGORY_MAP.get(garment_type, "top")
    seasons_mask = GARMENT_DEFAULT_SEASONS.get(garment_type, SEASON_ALL)

    return GarmentClassificationResponse(
        category_code=category_code,
        garment_type_code=garment_type,
        style_code=style_code,
        seasons_mask=seasons_mask,
        primary_color_code=primary_color,
        secondary_color_codes=secondary_colors,
        category_confidence=garment_conf,
        garment_type_confidence=garment_conf,
        style_confidence=style_conf,
        seasons_confidence=0.65,
    )
