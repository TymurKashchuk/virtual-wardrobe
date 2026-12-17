from fastapi import FastAPI, File, HTTPException, Response, UploadFile

from app.schemas import HealthResponse
from app.services.cutout import (
    InvalidImageError,
    build_garment_texture,
    encode_webp,
    open_image_from_bytes,
    remove_background,
)

APP_VERSION = "0.1.0"

app = FastAPI(
    title="Virtual Wardrobe AI Service",
    version=APP_VERSION,
)


@app.get("/health", response_model=HealthResponse)
async def health_check() -> HealthResponse:
    return HealthResponse(
        status="Healthy",
        service="wardrobe-ai-service",
        version=APP_VERSION,
    )


@app.post("/api/v1/cutout")
async def create_cutout(file: UploadFile = File(...)) -> Response:
    raw_bytes = await file.read()
    try:
        image = open_image_from_bytes(raw_bytes)
    except InvalidImageError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    cutout = remove_background(image)
    webp_bytes = encode_webp(cutout)
    return Response(content=webp_bytes, media_type="image/webp")


@app.post("/api/v1/texture")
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
