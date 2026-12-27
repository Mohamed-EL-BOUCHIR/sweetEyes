from contextlib import asynccontextmanager
from datetime import date
from typing import Literal
import logging

from fastapi import (
    FastAPI,
    UploadFile,
    File,
    Depends,
    HTTPException,
    Form,
    Query,
    Path
)

from fastapi.middleware.cors import CORSMiddleware
from starlette.concurrency import run_in_threadpool

from app.core.dependencies import get_current_doctor
from app.db.database import init_db
from app.models.efficientnet_model import EfficientNetModel

from app.routers.auth import router as auth_router
from app.routers.patients import router as patients_router
from app.routers.documents import router as documents_router
from app.routers.dashboard import router as dashboard_router

from app.schemas.auth import DoctorProfile
from app.schemas.prediction import PredictionResponse
from app.schemas.analysis import (
    AnalysisResponse,
    AnalysisListResponse,
    AnalysisDetailResponse,
    AnalysisValidationRequest,
    AnalysisCreateResponse
)

from app.services.image_service import validate_image
from app.services.prediction_service import PredictionService
from app.services.analysis_service import (
    verify_patient_access,
    save_analysis,
    list_analyses,
    get_analysis_by_id,
    validate_analysis
)

from retinal_filter.retinal_validator import (
    load_validator,
    validate_retinal_image
)


logger = logging.getLogger(__name__)

prediction_service = PredictionService()


# Application startup and shutdown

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


# Application configuration

app = FastAPI(
    title="SweetEyes API",
    version="1.0.0",
    lifespan=lifespan
)


# CORS configuration

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173"
    ],
    allow_methods=["GET", "POST", "PATCH"],
    allow_headers=["*"]
)


# Routers

app.include_router(auth_router)
app.include_router(patients_router)
app.include_router(documents_router)
app.include_router(dashboard_router)


# Dependencies

def get_prediction_service() -> PredictionService:
    return prediction_service


# Shared AI prediction pipeline

async def run_prediction(
    image: UploadFile,
    service: PredictionService
) -> PredictionResponse:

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


# Root endpoint

@app.get("/")
def root():
    return {"message": "SweetEyes API is running"}


# Standalone prediction endpoint

@app.post(
    "/predict",
    response_model=PredictionResponse
)
async def predict(
    image: UploadFile = File(...),
    service: PredictionService = Depends(get_prediction_service),
    current_doctor: DoctorProfile = Depends(get_current_doctor)
) -> PredictionResponse:

    return await run_prediction(
        image,
        service
    )


# Examination registration — SCRUM-74

@app.post(
    "/analyses",
    response_model=AnalysisCreateResponse,
    status_code=201,
    tags=["Analyses"]
)
async def create_analysis(
    patient_id: int = Form(..., gt=0),
    image: UploadFile = File(...),
    service: PredictionService = Depends(get_prediction_service),
    current_doctor: DoctorProfile = Depends(get_current_doctor)
) -> AnalysisCreateResponse:

    await run_in_threadpool(
        verify_patient_access,
        patient_id,
        current_doctor
    )

    prediction = await run_prediction(
        image,
        service
    )

    return await run_in_threadpool(
        save_analysis,
        patient_id,
        prediction,
        current_doctor
    )


# Examination history and filtering — SCRUM-74

@app.get(
    "/analyses",
    response_model=AnalysisListResponse,
    tags=["Analyses"]
)
def get_analyses(
    cin: str | None = None,
    date_from: date | None = None,
    date_to: date | None = None,

    predicted_grade: int | None = Query(
        default=None,
        ge=0,
        le=4
    ),

    validated_grade: int | None = Query(
        default=None,
        ge=0,
        le=4
    ),

    validation_status: Literal[
        "pending",
        "validated"
    ] | None = None,

    limit: int = Query(
        default=20,
        ge=1,
        le=100
    ),

    offset: int = Query(
        default=0,
        ge=0,
        le=1000000
    ),

    current_doctor: DoctorProfile = Depends(get_current_doctor)

) -> AnalysisListResponse:

    return list_analyses(
        current_doctor=current_doctor,
        cin=cin,
        date_from=date_from,
        date_to=date_to,
        predicted_grade=predicted_grade,
        validated_grade=validated_grade,
        validation_status=validation_status,
        limit=limit,
        offset=offset
    )

# Medical examination validation — SCRUM-71

@app.patch(
    "/analyses/{analysis_id}/validation",
    response_model=AnalysisResponse,
    status_code=200,
    tags=["Analyses"]
)
def update_analysis_validation(
    data: AnalysisValidationRequest,
    analysis_id: int = Path(..., gt=0),
    current_doctor: DoctorProfile = Depends(get_current_doctor)
) -> AnalysisResponse:

    return validate_analysis(
        analysis_id=analysis_id,
        data=data,
        current_doctor=current_doctor
    )

# Examination details — SCRUM-74

@app.get(
    "/analyses/{analysis_id}",
    response_model=AnalysisDetailResponse,
    tags=["Analyses"]
)
def get_analysis(
    analysis_id: int = Path(..., gt=0),
    current_doctor: DoctorProfile = Depends(get_current_doctor)
) -> AnalysisDetailResponse:

    return get_analysis_by_id(
        analysis_id,
        current_doctor
    )