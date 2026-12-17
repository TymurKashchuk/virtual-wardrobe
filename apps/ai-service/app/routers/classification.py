from fastapi import APIRouter, File, HTTPException, UploadFile

from app.schemas import GarmentClassificationResponse
from app.services.classifier import classify_garment
from app.services.cutout import (
    InvalidImageError,
    open_image_from_bytes,
    remove_background,
)

router = APIRouter(prefix="/api/v1", tags=["classification"])


@router.post("/classify", response_model=GarmentClassificationResponse)
async def classify_item_photo(
    file: UploadFile = File(...),
) -> GarmentClassificationResponse:
    raw_bytes = await file.read()
    try:
        image = open_image_from_bytes(raw_bytes)
    except InvalidImageError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    cutout = remove_background(image)
    return classify_garment(cutout)
