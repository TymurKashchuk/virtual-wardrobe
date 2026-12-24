import base64
from io import BytesIO
import json
import os
from pathlib import Path
import tempfile

import httpx
from PIL import Image, ImageDraw

DEFAULT_TRYON_SPACE = "yisol/IDM-VTON"
DEFAULT_GEMINI_TRYON_MODEL = "gemini-2.5-flash-image"
DEFAULT_VERTEX_KEY_PATH = "/credentials/vertex-key.json"
MANNEQUIN_ASSETS_DIR = Path(__file__).resolve().parent.parent / "assets" / "mannequins"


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
    body_key = "male" if body_type.strip().lower() == "male" else "female"
    app_key = "dark" if appearance.strip().lower() == "dark" else "light"

    candidates = [
        MANNEQUIN_ASSETS_DIR / f"{body_key}_{app_key}.jpg",
        MANNEQUIN_ASSETS_DIR / f"{body_key}_light.jpg",
        MANNEQUIN_ASSETS_DIR / "female_light.jpg",
    ]
    for asset_path in candidates:
        if asset_path.exists():
            with Image.open(asset_path) as img:
                return img.convert("RGB").resize((768, 1024), Image.Resampling.LANCZOS)

    is_dark = app_key == "dark"
    is_male = body_key == "male"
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


def _image_to_base64_jpeg(image: Image.Image, max_side: int = 1024) -> str:
    working = image.convert("RGB").copy()
    if max(working.width, working.height) > max_side:
        working.thumbnail((max_side, max_side), Image.Resampling.LANCZOS)
    buf = BytesIO()
    working.save(buf, format="JPEG", quality=90)
    return base64.b64encode(buf.getvalue()).decode("ascii")


def _build_gemini_tryon_payload(
    person_image: Image.Image,
    garment_images: list[Image.Image],
    garment_descriptions: list[str],
) -> dict:
    items_summary = ", ".join(desc for desc in garment_descriptions if desc.strip()) or "clothing items"

    prompt = (
        "You are a professional fashion e-commerce studio photographer. "
        "Dress the exact faceless boutique mannequin from the first image in ALL of the exact garments "
        f"and footwear shown in the following reference images ({items_summary}). "
        "Keep the exact mannequin body proportions, matte faceless head and hands, relaxed standing front-facing pose, "
        "and clean solid light-grey studio background. "
        "Accurately preserve every garment's exact color, fit and cut (e.g., relaxed/baggy joggers or jeans, oversized hoodie, jacket, sneakers), "
        "fabric texture, graphics, and prints. "
        "Show the full body from head to shoes in one clean, photorealistic studio photograph with natural fabric folds."
    )

    parts: list[dict] = [
        {"text": prompt},
        {
            "inlineData": {
                "mimeType": "image/jpeg",
                "data": _image_to_base64_jpeg(person_image, max_side=1024),
            }
        },
    ]

    for garment in garment_images[:6]:
        parts.append(
            {
                "inlineData": {
                    "mimeType": "image/jpeg",
                    "data": _image_to_base64_jpeg(garment, max_side=768),
                }
            }
        )

    return {
        "contents": [{"role": "user", "parts": parts}],
        "generationConfig": {"responseModalities": ["IMAGE"]},
    }


def _parse_gemini_image_response(response: httpx.Response, provider_label: str) -> Image.Image:
    if response.status_code in (402, 429):
        raise TryOnQuotaExceededError(
            f"Вичерпано квоту {provider_label}. Спробуйте пізніше."
        )
    if response.status_code >= 400:
        detail = response.text[:300]
        if "quota" in detail.lower() or "resource_exhausted" in detail.lower():
            raise TryOnQuotaExceededError(
                f"Вичерпано квоту {provider_label}. Спробуйте пізніше."
            )
        raise TryOnProviderBusyError(f"{provider_label} error ({response.status_code}): {detail}")

    data = response.json()
    for candidate in data.get("candidates", []):
        for part in candidate.get("content", {}).get("parts", []):
            inline = part.get("inlineData") or part.get("inline_data")
            if inline and inline.get("data"):
                raw_bytes = base64.b64decode(inline["data"])
                with Image.open(BytesIO(raw_bytes)) as generated:
                    return generated.convert("RGB").copy()

    raise TryOnProviderBusyError(f"{provider_label} не повернув зображення.")


def _get_vertex_key_path() -> Path | None:
    configured = os.getenv("VERTEX_KEY_PATH", DEFAULT_VERTEX_KEY_PATH).strip()
    if not configured:
        return None
    path = Path(configured)
    return path if path.is_file() else None


def generate_outfit_with_vertex(
    person_image: Image.Image,
    garment_images: list[Image.Image],
    garment_descriptions: list[str],
) -> Image.Image:
    key_path = _get_vertex_key_path()
    if key_path is None:
        raise TryOnProviderBusyError("Vertex AI service account key is not configured.")

    try:
        from google.auth.transport.requests import Request
        from google.oauth2 import service_account
    except ImportError as exc:
        raise TryOnProviderBusyError("google-auth is not installed.") from exc

    try:
        key_data = json.loads(key_path.read_text(encoding="utf-8"))
        project_id = os.getenv("VERTEX_PROJECT_ID", "").strip() or key_data.get("project_id", "")
        if not project_id:
            raise TryOnProviderBusyError("project_id is missing in vertex-key.json.")

        creds = service_account.Credentials.from_service_account_file(
            str(key_path),
            scopes=["https://www.googleapis.com/auth/cloud-platform"],
        )
        creds.refresh(Request())
        token = creds.token
    except TryOnProviderBusyError:
        raise
    except Exception as exc:
        raise TryOnProviderBusyError(f"Vertex AI auth error: {exc}") from exc

    location = os.getenv("VERTEX_LOCATION", "global").strip() or "global"
    model = os.getenv("GEMINI_TRYON_MODEL", DEFAULT_GEMINI_TRYON_MODEL).strip() or DEFAULT_GEMINI_TRYON_MODEL
    host = "aiplatform.googleapis.com" if location == "global" else f"{location}-aiplatform.googleapis.com"
    url = (
        f"https://{host}/v1/projects/{project_id}/locations/{location}"
        f"/publishers/google/models/{model}:generateContent"
    )
    payload = _build_gemini_tryon_payload(person_image, garment_images, garment_descriptions)

    try:
        with httpx.Client(timeout=90.0) as client:
            response = client.post(
                url,
                headers={"Authorization": f"Bearer {token}"},
                json=payload,
            )
    except httpx.TimeoutException as exc:
        raise TryOnProviderBusyError("Vertex AI timed out.") from exc
    except Exception as exc:
        raise TryOnProviderBusyError(f"Vertex AI connection error: {exc}") from exc

    return _parse_gemini_image_response(response, "Vertex AI")


def generate_outfit_with_gemini(
    person_image: Image.Image,
    garment_images: list[Image.Image],
    garment_descriptions: list[str],
) -> Image.Image:
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        raise TryOnProviderBusyError("GEMINI_API_KEY is not configured.")

    model = os.getenv("GEMINI_TRYON_MODEL", DEFAULT_GEMINI_TRYON_MODEL).strip() or DEFAULT_GEMINI_TRYON_MODEL
    # Vertex AI Express Mode keys start with "AQ." and target aiplatform.googleapis.com
    if api_key.startswith("AQ."):
        url = f"https://aiplatform.googleapis.com/v1/publishers/google/models/{model}:generateContent"
        provider_label = "Vertex AI Express"
    else:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
        provider_label = "Gemini API"

    payload = _build_gemini_tryon_payload(person_image, garment_images, garment_descriptions)

    try:
        with httpx.Client(timeout=90.0) as client:
            response = client.post(url, params={"key": api_key}, json=payload)
    except httpx.TimeoutException as exc:
        raise TryOnProviderBusyError(f"{provider_label} timed out.") from exc
    except Exception as exc:
        raise TryOnProviderBusyError(f"{provider_label} connection error: {exc}") from exc

    return _parse_gemini_image_response(response, provider_label)


def generate_full_outfit_tryon(
    person_image: Image.Image,
    garment_images: list[Image.Image],
    garment_descriptions: list[str],
    category_codes: list[str],
) -> tuple[Image.Image, str]:
    if _get_vertex_key_path() is not None:
        try:
            image = generate_outfit_with_vertex(
                person_image=person_image,
                garment_images=garment_images,
                garment_descriptions=garment_descriptions,
            )
            return image, "vertex-gemini"
        except (TryOnQuotaExceededError, TryOnProviderBusyError):
            if not os.getenv("GEMINI_API_KEY", "").strip() and not os.getenv("HF_TOKEN", "").strip():
                raise

    if os.getenv("GEMINI_API_KEY", "").strip():
        try:
            image = generate_outfit_with_gemini(
                person_image=person_image,
                garment_images=garment_images,
                garment_descriptions=garment_descriptions,
            )
            return image, "gemini"
        except (TryOnQuotaExceededError, TryOnProviderBusyError):
            if not os.getenv("HF_TOKEN", "").strip():
                raise

    primary_idx = 0
    for idx, code in enumerate(category_codes):
        if code.strip().lower() in ("dress", "outerwear", "top"):
            primary_idx = idx
            break

    image = generate_tryon_image(
        person_image=person_image,
        garment_image=garment_images[primary_idx],
        garment_description=garment_descriptions[primary_idx] if primary_idx < len(garment_descriptions) else "clothing item",
        category_code=category_codes[primary_idx] if primary_idx < len(category_codes) else "top",
    )
    return image, "huggingface"
