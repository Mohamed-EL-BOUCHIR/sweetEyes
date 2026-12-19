from contextlib import asynccontextmanager
import logging

from fastapi import FastAPI, UploadFile, File, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from starlette.concurrency import run_in_threadpool

from app.core.dependencies import get_current_doctor
from app.db.database import init_db
from app.models.efficientnet_model import EfficientNetModel
from app.routers.auth import router as auth_router
from app.routers.patients import router as patients_router
from app.schemas.auth import DoctorProfile
from app.schemas.prediction import PredictionResponse
from app.services.image_service import validate_image
from app.services.prediction_service import PredictionService

from retinal_filter.retinal_validator import (
    load_validator,
    validate_retinal_image
)


logger = logging.getLogger(__name__)

prediction_service = PredictionService()


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()

    app.state.retinal_filter_ready = False

    try:
        logger.info("Loading retinal filter...")

        await run_in_threadpool(load_validator)

        app.state.retinal_filter_ready = True

        logger.info("Retinal filter loaded successfully")

    except Exception:
        logger.exception("Failed to load retinal filter")

    try:
        logger.info("Loading AI model...")

        prediction_service.model = await run_in_threadpool(
            EfficientNetModel
        )

        logger.info("AI model loaded successfully")

    except Exception:
        logger.exception("Failed to load AI model")
        prediction_service.model = None

    try:
        yield
    finally:
        app.state.retinal_filter_ready = False
        prediction_service.model = None
        logger.info("AI services stopped")


app = FastAPI(
    title="SweetEyes API",
    version="1.0.0",
    lifespan=lifespan
)


app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173"
    ],
    allow_methods=["GET", "POST"],
    allow_headers=["*"]
)


app.include_router(auth_router)
app.include_router(patients_router)


def get_prediction_service() -> PredictionService:
    return prediction_service


@app.get("/")
def root():
    return {"message": "SweetEyes API is running"}


@app.post("/predict", response_model=PredictionResponse)
async def predict(
    image: UploadFile = File(...),
    service: PredictionService = Depends(get_prediction_service),
    current_doctor: DoctorProfile = Depends(get_current_doctor),
):
    validated_image = await validate_image(image)


    if not getattr(app.state, "retinal_filter_ready", False):
        raise HTTPException(
            status_code=503,
            detail="Retinal filter unavailable"
        )

    try:
        validation = await run_in_threadpool(
            validate_retinal_image,
            validated_image.original_bytes
        )

        status = validation["status"]

    except Exception:
        logger.exception("Retinal image filtering failed")

        raise HTTPException(
            status_code=503,
            detail="Retinal filter failed"
        )

    if status == "non_retinal":
        raise HTTPException(
            status_code=422,
            detail="Non-retinal image detected"
        )

    if status == "uncertain":
        raise HTTPException(
            status_code=422,
            detail="Uncertain retinal image. Upload another image."
        )


    if status != "retinal":
        logger.error("Unexpected retinal filter status")

        raise HTTPException(
            status_code=503,
            detail="Invalid retinal filter response"
        )

    return await run_in_threadpool(
        service.predict,
        validated_image.image
    )