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

GARMENT_PROMPTS: list[tuple[str, tuple[str, ...]]] = [
    (
        "jacket",
        (
            "a studio photo of a jacket, bomber jacket, denim jacket, or leather jacket",
            "a studio photo of a puffer jacket, fleece jacket, sherpa jacket, or zip-up windbreaker",
        ),
    ),
    (
        "coat",
        (
            "a studio photo of a long wool coat, trench coat, or winter overcoat",
            "a studio photo of a long parka or outerwear coat",
        ),
    ),
    (
        "dress",
        (
            "a studio photo of a woman's dress, mini dress, midi dress, or sundress",
            "a studio photo of an evening gown, cocktail dress, or sleeveless dress",
        ),
    ),
    (
        "tshirt",
        (
            "a studio photo of a short-sleeve t-shirt, tee, or polo shirt",
            "a studio photo of a sleeveless tank top or casual summer top",
        ),
    ),
    (
        "sweater",
        (
            "a studio photo of a knitted sweater, crewneck pullover, or cardigan without a hood",
            "a studio photo of a wool jumper or crewneck sweatshirt without a hood",
        ),
    ),
    (
        "hoodie",
        (
            "a studio photo of a hoodie sweatshirt with a hood and drawstring",
            "a studio photo of a pullover hoodie or zip-up hooded sweatshirt",
        ),
    ),
    (
        "shirt",
        (
            "a studio photo of a button-up collared shirt or dress shirt",
            "a studio photo of a blouse or long-sleeve flannel shirt",
        ),
    ),
    (
        "pants",
        (
            "a studio photo of long pants, trousers, or chinos",
            "a studio photo of denim jeans, cargo pants, or sweatpants",
        ),
    ),
    (
        "shorts",
        (
            "a studio photo of denim shorts, casual shorts, or athletic shorts",
        ),
    ),
    (
        "skirt",
        (
            "a studio photo of a mini skirt, midi skirt, or pleated skirt",
        ),
    ),
    (
        "sneakers",
        (
            "a studio photo of athletic sneakers, trainers, or running shoes",
            "a studio photo of casual leather sneakers or sport shoes",
        ),
    ),
    (
        "shoes",
        (
            "a studio photo of formal dress shoes, loafers, oxfords, or heels",
            "a studio photo of leather boots, ankle boots, or sandals",
        ),
    ),
    (
        "headwear",
        (
            "a studio photo of a baseball cap, beanie, or winter hat",
        ),
    ),
    (
        "eyewear",
        (
            "a studio photo of sunglasses or eyeglasses",
        ),
    ),
    (
        "bag",
        (
            "a studio photo of a handbag, tote bag, shoulder bag, or crossbody bag",
            "a studio photo of a backpack or duffle bag",
        ),
    ),
]

STYLE_PROMPTS: list[tuple[str, tuple[str, ...]]] = [
    ("casual", ("everyday casual street style clothing",)),
    ("sport", ("athletic sportswear gym activewear clothing",)),
    ("business", ("formal office business smart classic clothing",)),
    ("evening", ("elegant evening party cocktail formal wear",)),
]

SEASON_PROMPTS: list[tuple[str, tuple[str, ...]]] = [
    (
        "summer_only",
        (
            "lightweight hot summer clothing, sleeveless sundress, tank top, or beachwear",
            "thin breathable summer garment for warm sunny weather",
        ),
    ),
    (
        "warm_seasons",
        (
            "light everyday clothing for spring, summer, and early autumn",
        ),
    ),
    (
        "cool_seasons",
        (
            "warm cool-weather clothing, fleece, knitwear, or mid-season jacket for autumn, winter, and spring",
        ),
    ),
    (
        "winter_heavy",
        (
            "heavy insulated winter puffer jacket, thick down coat, or fur outerwear for freezing cold winter",
        ),
    ),
]

FIXED_SEASON_GARMENTS: set[str] = {"shorts", "eyewear", "bag", "pants", "shirt"}
SEASON_CLIP_MIN_CONFIDENCE = 0.40

_clip_bundle = None
_clip_unavailable = False


def _encode_prompt_groups(
    torch,
    model,
    tokenizer,
    groups: list[tuple[str, tuple[str, ...]]],
):
    codes: list[str] = []
    vectors = []
    with torch.no_grad():
        for code, prompts in groups:
            tokens = tokenizer(list(prompts))
            features = model.encode_text(tokens)
            features = features / features.norm(dim=-1, keepdim=True)
            averaged = features.mean(dim=0)
            averaged = averaged / averaged.norm(dim=-1, keepdim=True)
            codes.append(code)
            vectors.append(averaged)
    return codes, torch.stack(vectors, dim=0)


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

        garment_codes, garment_features = _encode_prompt_groups(
            torch, model, tokenizer, GARMENT_PROMPTS
        )
        style_codes, style_features = _encode_prompt_groups(
            torch, model, tokenizer, STYLE_PROMPTS
        )
        season_codes, season_features = _encode_prompt_groups(
            torch, model, tokenizer, SEASON_PROMPTS
        )

        _clip_bundle = (
            torch,
            model,
            preprocess,
            garment_codes,
            garment_features,
            style_codes,
            style_features,
            season_codes,
            season_features,
        )
        return _clip_bundle
    except Exception:
        _clip_unavailable = True
        return None


def warmup_classifier() -> None:
    bundle = _get_clip_bundle()
    if bundle is None:
        return
    dummy = Image.new("RGBA", (64, 64), (200, 200, 200, 255))
    _classify_with_clip(dummy)


def _classify_with_clip(
    cutout: Image.Image,
) -> tuple[str, float, str, float, str, float] | None:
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
        season_codes,
        season_features,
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

        season_logits = (100.0 * image_features @ season_features.T).softmax(dim=-1)[0]
        season_idx = int(torch.argmax(season_logits).item())
        season_code = season_codes[season_idx]
        season_conf = float(season_logits[season_idx].item())

    return garment_code, garment_conf, style_code, style_conf, season_code, season_conf


def resolve_seasons_mask(
    garment_type: str,
    season_profile: str | None,
    season_conf: float,
) -> tuple[int, float]:
    fallback = GARMENT_DEFAULT_SEASONS.get(garment_type, SEASON_ALL)
    if (
        season_profile is None
        or garment_type in FIXED_SEASON_GARMENTS
        or season_conf < SEASON_CLIP_MIN_CONFIDENCE
    ):
        return fallback, 0.65

    if season_profile == "summer_only":
        if garment_type in ("jacket", "coat", "sweater", "hoodie"):
            return fallback, 0.65
        mask = SEASON_SUMMER if season_conf >= 0.65 else (SEASON_SPRING | SEASON_SUMMER)
        return mask, max(0.65, season_conf)

    if season_profile == "warm_seasons":
        return SEASON_SPRING | SEASON_SUMMER | SEASON_AUTUMN, max(0.65, season_conf)

    if season_profile == "cool_seasons":
        return SEASON_WINTER | SEASON_SPRING | SEASON_AUTUMN, max(0.65, season_conf)

    if season_profile == "winter_heavy":
        mask = SEASON_WINTER if season_conf >= 0.70 else (SEASON_WINTER | SEASON_AUTUMN)
        return mask, max(0.65, season_conf)

    return fallback, 0.65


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
        (
            garment_type,
            garment_conf,
            style_code,
            style_conf,
            season_profile,
            season_conf,
        ) = clip_result
    else:
        garment_type, garment_conf = classify_silhouette(cutout)
        style_code, style_conf = infer_style(garment_type, primary_color)
        season_profile, season_conf = None, 0.0

    category_code = GARMENT_CATEGORY_MAP.get(garment_type, "top")
    seasons_mask, seasons_confidence = resolve_seasons_mask(
        garment_type, season_profile, season_conf
    )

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
        seasons_confidence=seasons_confidence,
    )
