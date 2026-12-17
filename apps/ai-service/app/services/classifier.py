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
    garment_type, garment_conf = classify_silhouette(cutout)
    category_code = GARMENT_CATEGORY_MAP.get(garment_type, "top")
    style_code, style_conf = infer_style(garment_type, primary_color)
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
