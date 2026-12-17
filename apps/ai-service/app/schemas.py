from pydantic import BaseModel, Field


class HealthResponse(BaseModel):
    status: str
    service: str
    version: str


class GarmentClassificationResponse(BaseModel):
    category_code: str | None = None
    garment_type_code: str | None = None
    style_code: str | None = None
    seasons_mask: int | None = None
    primary_color_code: str | None = None
    secondary_color_codes: list[str] = Field(default_factory=list)
    category_confidence: float = 0.0
    garment_type_confidence: float = 0.0
    style_confidence: float = 0.0
    seasons_confidence: float = 0.0
