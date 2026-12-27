from PIL import Image

from app.models.base_model import BaseModel
from app.schemas.prediction import PredictionResponse
from scripts.predict_image import load_model, predict


class EfficientNetModel(BaseModel):

    def __init__(self):
        self.model = load_model()

    def predict(self, image: Image.Image) -> PredictionResponse:

        result = predict(self.model, image)

        scores = result["scores"]
        grade = result["predicted_grade"]
        confidence = scores[grade]

        return PredictionResponse(
            grade=grade,
            confidence=confidence,
            scores=scores
        )