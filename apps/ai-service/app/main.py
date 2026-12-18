from contextlib import asynccontextmanager
import os
import threading

from fastapi import FastAPI

from app.routers.classification import router as classification_router
from app.routers.images import router as images_router
from app.schemas import HealthResponse
from app.services.classifier import warmup_classifier
from app.services.cutout import get_rembg_session

APP_VERSION = "0.1.0"


def _warmup_models() -> None:
    try:
        get_rembg_session()
    except Exception:
        pass
    try:
        warmup_classifier()
    except Exception:
        pass


@asynccontextmanager
async def lifespan(_app: FastAPI):
    if os.getenv("AI_WARMUP_ON_STARTUP", "true").lower() == "true":
        threading.Thread(target=_warmup_models, daemon=True).start()
    yield


app = FastAPI(
    title="Virtual Wardrobe AI Service",
    version=APP_VERSION,
    lifespan=lifespan,
)

app.include_router(images_router)
app.include_router(classification_router)


@app.get("/health", response_model=HealthResponse)
async def health_check() -> HealthResponse:
    return HealthResponse(
        status="Healthy",
        service="wardrobe-ai-service",
        version=APP_VERSION,
    )
