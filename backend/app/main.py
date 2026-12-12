from contextlib import asynccontextmanager
import logging

from fastapi import FastAPI, UploadFile, File, Depends
from fastapi.middleware.cors import CORSMiddleware
from starlette.concurrency import run_in_threadpool

from app.core.dependencies import get_current_doctor
from app.db.database import init_db
from app.models.efficientnet_model import EfficientNetModel
from app.routers.auth import router as auth_router
from app.schemas.auth import DoctorProfile
from app.schemas.prediction import PredictionResponse
from app.services.image_service import validate_image
from app.services.prediction_service import PredictionService


logger = logging.getLogger(__name__)

prediction_service = PredictionService()


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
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
        prediction_service.model = None
        logger.info("AI model released")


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

    return await run_in_threadpool(
        service.predict,
        validated_image
    )