import os
from pathlib import Path
import tempfile

from PIL import Image, ImageDraw

DEFAULT_TRYON_SPACE = "yisol/IDM-VTON"


class TryOnQuotaExceededError(RuntimeError):
    pass


class TryOnProviderBusyError(RuntimeError):
    pass


def map_category_to_vton(category_code: str) -> str:
    normalized = (category_code or "").strip().lower()
    if normalized == "dress":
        return "dresses"
    if normalized == "bottom":
        return "lower_body"
    return "upper_body"


def build_default_mannequin_image(
    body_type: str = "female",
    appearance: str = "light",
) -> Image.Image:
    is_dark = appearance.strip().lower() == "dark"
    is_male = body_type.strip().lower() == "male"
    bg_color = (241, 245, 249)
    body_color = (30, 41, 59) if is_dark else (226, 232, 240)
    outline_color = (15, 23, 42) if is_dark else (203, 213, 225)

    canvas = Image.new("RGB", (768, 1024), bg_color)
    draw = ImageDraw.Draw(canvas)

    draw.ellipse([334, 80, 434, 196], fill=body_color, outline=outline_color, width=2)
    draw.rectangle([362, 188, 406, 235], fill=body_color)

    shoulder_half = 128 if is_male else 108
    waist_half = 88 if is_male else 72
    hip_half = 96 if is_male else 108

    torso_polygon = [
        (384 - shoulder_half, 238),
        (384 + shoulder_half, 238),
        (384 + waist_half, 465),
        (384 + hip_half, 570),
        (384 - hip_half, 570),
        (384 - waist_half, 465),
    ]
    draw.polygon(torso_polygon, fill=body_color, outline=outline_color)

    draw.rounded_rectangle(
        [384 - shoulder_half - 42, 242, 384 - shoulder_half + 4, 565],
        radius=20,
        fill=body_color,
    )
    draw.rounded_rectangle(
        [384 + shoulder_half - 4, 242, 384 + shoulder_half + 42, 565],
        radius=20,
        fill=body_color,
    )

    leg_gap = 12
    leg_width = 76
    draw.rounded_rectangle(
        [384 - leg_gap - leg_width, 558, 384 - leg_gap, 940],
        radius=28,
        fill=body_color,
    )
    draw.rounded_rectangle(
        [384 + leg_gap, 558, 384 + leg_gap + leg_width, 940],
        radius=28,
        fill=body_color,
    )

    return canvas


def _extract_result_path(result) -> str | None:
    if isinstance(result, str):
        return result
    if isinstance(result, (list, tuple)) and len(result) > 0:
        first = result[0]
        if isinstance(first, str):
            return first
        if isinstance(first, dict):
            return first.get("path") or first.get("url")
    if isinstance(result, dict):
        return result.get("path") or result.get("url")
    return None


def generate_tryon_image(
    person_image: Image.Image,
    garment_image: Image.Image,
    garment_description: str,
    category_code: str,
) -> Image.Image:
    space_id = os.getenv("TRYON_SPACE", DEFAULT_TRYON_SPACE).strip() or DEFAULT_TRYON_SPACE
    hf_token = os.getenv("HF_TOKEN", "").strip() or None
    vton_category = map_category_to_vton(category_code)

    try:
        from gradio_client import Client, handle_file
    except ImportError as exc:
        raise TryOnProviderBusyError("gradio_client is not installed.") from exc

    with tempfile.TemporaryDirectory() as tmp_dir:
        person_path = Path(tmp_dir) / "person.png"
        garment_path = Path(tmp_dir) / "garment.png"

        person_image.convert("RGB").save(person_path, format="PNG")
        garment_image.convert("RGB").save(garment_path, format="PNG")

        try:
            client = Client(space_id, hf_token=hf_token)
            result = client.predict(
                dict={"background": handle_file(str(person_path)), "layers": [], "composite": None},
                garm_img=handle_file(str(garment_path)),
                garment_des=garment_description or f"{vton_category} clothing item",
                is_checked=True,
                is_checked_crop=False,
                denoise_steps=25,
                seed=42,
                api_name="/tryon",
            )
        except Exception as exc:
            message = str(exc).lower()
            if "quota" in message or "zerogpu" in message or "429" in message or "limit" in message:
                raise TryOnQuotaExceededError(
                    "Вичерпано безкоштовну денну квоту Hugging Face ZeroGPU. Спробуйте пізніше."
                ) from exc
            raise TryOnProviderBusyError(
                f"Провайдер AI-примірки тимчасово недоступний: {exc}"
            ) from exc

        output_path = _extract_result_path(result)
        if not output_path or not Path(output_path).exists():
            raise TryOnProviderBusyError("Провайдер повернув порожній результат примірки.")

        with Image.open(output_path) as generated:
            return generated.convert("RGB").copy()
