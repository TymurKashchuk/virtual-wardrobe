from fastapi import APIRouter, File, HTTPException, Response, UploadFile

from app.services.cutout import (
    InvalidImageError,
    build_garment_texture,
    encode_webp,
    open_image_from_bytes,
    remove_background,
)

router = APIRouter(prefix="/api/v1", tags=["images"])


@router.post("/cutout")
async def create_cutout(file: UploadFile = File(...)) -> Response:
    raw_bytes = await file.read()
    try:
        image = open_image_from_bytes(raw_bytes)
    except InvalidImageError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    cutout = remove_background(image)
    webp_bytes = encode_webp(cutout)
    return Response(content=webp_bytes, media_type="image/webp")


@router.post("/texture")
async def create_texture(file: UploadFile = File(...)) -> Response:
    raw_bytes = await file.read()
    try:
        image = open_image_from_bytes(raw_bytes)
    except InvalidImageError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    cutout = remove_background(image)
    texture = build_garment_texture(cutout)
    webp_bytes = encode_webp(texture)
    return Response(content=webp_bytes, media_type="image/webp")
