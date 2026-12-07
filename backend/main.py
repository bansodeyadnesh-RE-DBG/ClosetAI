import os
from typing import Optional

from pydantic import BaseModel
from app.services.recommender import generate_outfits
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from app.services.vision import analyzer

app = FastAPI(
    title="ClosetAI API",
    description="AI-powered digital wardrobe and outfit recommendation system",
    version="1.0.0",
)

allowed_origins = os.getenv(
    "ALLOWED_ORIGINS",
    "http://localhost:5173",
).split(",")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in allowed_origins],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

ALLOWED_TYPES = {"image/jpeg", "image/png", "image/webp"}
MAX_FILE_SIZE = 5 * 1024 * 1024  # 5 MB


@app.get("/health")
def health_check():
    return {"status": "ok"}


@app.post("/api/analyze-clothing")
async def analyze_clothing(file: UploadFile = File(...)):
    if file.content_type not in ALLOWED_TYPES:
        raise HTTPException(
            status_code=400,
            detail="Only JPG, PNG, and WebP images are supported.",
        )

    image_bytes = await file.read()

    if len(image_bytes) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=400,
            detail="Image size must be 5 MB or less.",
        )

    try:
        result = analyzer.analyze(image_bytes)
        return result
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Analysis failed: {exc}")


class OutfitRequest(BaseModel):
    items: list[dict]
    occasion: str = "casual"
    weather: Optional[str] = None
    limit: int = 3


@app.post("/api/recommend-outfits")
def recommend_outfits(payload: OutfitRequest):
    if len(payload.items) < 2:
        raise HTTPException(
            status_code=400,
            detail="Add at least a top and bottom (or a dress) to generate outfits.",
        )

    outfits = generate_outfits(
        items=payload.items,
        occasion=payload.occasion,
        weather=payload.weather,
        limit=payload.limit,
    )

    if not outfits:
        raise HTTPException(
            status_code=400,
            detail="Need at least one top and one bottom (or a dress) in your wardrobe.",
        )

    return {"outfits": outfits}

   