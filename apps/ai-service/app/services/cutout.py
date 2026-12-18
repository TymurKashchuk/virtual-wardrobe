from io import BytesIO
import os

import numpy as np
from PIL import Image, ImageOps, UnidentifiedImageError
from rembg import new_session, remove

MAX_IMAGE_BYTES = 10 * 1024 * 1024
MAX_PROCESSING_SIDE = 1600
DEFAULT_REMBG_MODEL = "u2netp"

_rembg_session = None


class InvalidImageError(ValueError):
    pass


def get_rembg_session():
    global _rembg_session
    if _rembg_session is None:
        model_name = os.getenv("REMBG_MODEL", DEFAULT_REMBG_MODEL)
        _rembg_session = new_session(model_name)
    return _rembg_session


def open_image_from_bytes(data: bytes) -> Image.Image:
    if not data:
        raise InvalidImageError("Image file is empty.")
    if len(data) > MAX_IMAGE_BYTES:
        raise InvalidImageError("Image file exceeds the 10 MB limit.")

    try:
        image = Image.open(BytesIO(data))
        image = ImageOps.exif_transpose(image)
        return image.convert("RGBA")
    except (UnidentifiedImageError, OSError) as exc:
        raise InvalidImageError("Unsupported or corrupted image file.") from exc


def crop_to_content(image: Image.Image, padding: int = 16) -> Image.Image:
    alpha = image.getchannel("A")
    bbox = alpha.getbbox()
    if bbox is None:
        return image

    left = max(0, bbox[0] - padding)
    top = max(0, bbox[1] - padding)
    right = min(image.width, bbox[2] + padding)
    bottom = min(image.height, bbox[3] + padding)
    return image.crop((left, top, right, bottom))


def remove_background(image: Image.Image) -> Image.Image:
    working = image.copy()
    if max(working.width, working.height) > MAX_PROCESSING_SIDE:
        working.thumbnail((MAX_PROCESSING_SIDE, MAX_PROCESSING_SIDE), Image.Resampling.LANCZOS)

    result = remove(working, session=get_rembg_session())
    if not isinstance(result, Image.Image):
        result = Image.open(BytesIO(result))

    rgba = result.convert("RGBA")
    if rgba.getchannel("A").getbbox() is None:
        return working

    return crop_to_content(rgba)


def warmup_cutout() -> None:
    dummy = Image.new("RGBA", (64, 64), (200, 200, 200, 255))
    remove_background(dummy)


def get_base_fabric_rgb(cutout: Image.Image) -> tuple[int, int, int]:
    pixels = np.asarray(cutout.convert("RGBA"))
    opaque_mask = pixels[:, :, 3] > 200
    opaque_rgb = pixels[:, :, :3][opaque_mask]

    if opaque_rgb.size == 0:
        return (220, 220, 220)

    median_rgb = np.median(opaque_rgb, axis=0)
    return (int(median_rgb[0]), int(median_rgb[1]), int(median_rgb[2]))


def build_garment_texture(cutout: Image.Image, size: int = 512) -> Image.Image:
    base_rgb = get_base_fabric_rgb(cutout)
    canvas = Image.new("RGBA", (size, size), (*base_rgb, 255))

    foreground = cutout.copy()
    target_box = int(size * 0.86)
    foreground.thumbnail((target_box, target_box), Image.Resampling.LANCZOS)

    offset_x = (size - foreground.width) // 2
    offset_y = (size - foreground.height) // 2
    canvas.alpha_composite(foreground, (offset_x, offset_y))

    return canvas.convert("RGB")


def encode_webp(image: Image.Image, quality: int = 85) -> bytes:
    buffer = BytesIO()
    image.save(buffer, format="WEBP", quality=quality)
    return buffer.getvalue()
