from fastapi import APIRouter, File, Form, HTTPException, Response, UploadFile

from app.services.cutout import InvalidImageError, encode_webp, open_image_from_bytes
from app.services.tryon import (
    TryOnProviderBusyError,
    TryOnQuotaExceededError,
    build_default_mannequin_image,
    generate_full_outfit_tryon,
    generate_tryon_image,
)

router = APIRouter(prefix="/api/v1", tags=["tryon"])


@router.post("/try-on")
async def generate_virtual_tryon(
    garment_file: UploadFile = File(...),
    person_file: UploadFile | None = File(None),
    body_type: str = Form("female"),
    appearance: str = Form("light"),
    category_code: str = Form("top"),
    garment_description: str = Form("clothing item"),
) -> Response:
    garment_bytes = await garment_file.read()
    try:
        garment_image = open_image_from_bytes(garment_bytes)
    except InvalidImageError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    if person_file is not None:
        person_bytes = await person_file.read()
        try:
            person_image = open_image_from_bytes(person_bytes)
        except InvalidImageError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
    else:
        person_image = build_default_mannequin_image(body_type, appearance)

    try:
        result_image = generate_tryon_image(
            person_image=person_image,
            garment_image=garment_image,
            garment_description=garment_description,
            category_code=category_code,
        )
    except TryOnQuotaExceededError as exc:
        raise HTTPException(status_code=429, detail=str(exc)) from exc
    except TryOnProviderBusyError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    webp_bytes = encode_webp(result_image, quality=90)
    return Response(content=webp_bytes, media_type="image/webp")


@router.post("/try-on/outfit")
async def generate_full_outfit_tryon_endpoint(
    garment_files: list[UploadFile] = File(...),
    category_codes: list[str] = Form(...),
    garment_descriptions: list[str] = Form(...),
    body_type: str = Form("female"),
    appearance: str = Form("light"),
) -> Response:
    if not garment_files:
        raise HTTPException(status_code=400, detail="At least one garment image is required.")

    garment_images = []
    for upload in garment_files:
        raw = await upload.read()
        try:
            garment_images.append(open_image_from_bytes(raw))
        except InvalidImageError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    person_image = build_default_mannequin_image(body_type, appearance)

    try:
        result_image, provider = generate_full_outfit_tryon(
            person_image=person_image,
            garment_images=garment_images,
            garment_descriptions=garment_descriptions,
            category_codes=category_codes,
        )
    except TryOnQuotaExceededError as exc:
        raise HTTPException(status_code=429, detail=str(exc)) from exc
    except TryOnProviderBusyError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    webp_bytes = encode_webp(result_image, quality=90)
    return Response(
        content=webp_bytes,
        media_type="image/webp",
        headers={"X-TryOn-Provider": provider},
    )
