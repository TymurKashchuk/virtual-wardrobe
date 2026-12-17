from fastapi import FastAPI

from app.routers.classification import router as classification_router
from app.routers.images import router as images_router
from app.schemas import HealthResponse

APP_VERSION = "0.1.0"

app = FastAPI(
    title="Virtual Wardrobe AI Service",
    version=APP_VERSION,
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
