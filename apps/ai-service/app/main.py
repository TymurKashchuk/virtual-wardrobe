from contextlib import asynccontextmanager
import logging
import os
import threading
import time

from fastapi import FastAPI

from app.routers.classification import router as classification_router
from app.routers.images import router as images_router
from app.routers.tryon import router as tryon_router
from app.schemas import HealthResponse
from app.services.classifier import warmup_classifier
from app.services.cutout import warmup_cutout

APP_VERSION = "0.1.0"
logger = logging.getLogger("uvicorn.error")


def _warmup_models() -> None:
    started = time.perf_counter()
    logger.info("AI models warmup started...")
    try:
        warmup_cutout()
    except Exception as exc:
        logger.warning("rembg warmup failed: %s", exc)
    try:
        warmup_classifier()
    except Exception as exc:
        logger.warning("OpenCLIP warmup failed: %s", exc)
    elapsed = time.perf_counter() - started
    logger.info("AI models warmup finished in %.2fs", elapsed)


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
app.include_router(tryon_router)


@app.get("/health", response_model=HealthResponse)
async def health_check() -> HealthResponse:
    return HealthResponse(
        status="Healthy",
        service="wardrobe-ai-service",
        version=APP_VERSION,
    )
