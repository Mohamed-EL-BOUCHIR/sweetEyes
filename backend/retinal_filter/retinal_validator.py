"""SweetEyes fundus input filter. Call only after technical upload validation."""
import hashlib
import json
import math
from pathlib import Path
from threading import Lock

import tensorflow as tf
from tensorflow import keras

ROOT = Path(__file__).resolve().parent
MODEL_PATH = ROOT / 'mobilenetv2_filter.keras'
CONFIG_PATH = ROOT / 'filter_thresholds.json'


def decide(score: float, low: float, high: float) -> str:
    if not math.isfinite(score) or not 0 <= score <= 1:
        raise ValueError('Invalid retinal model score')
    if score >= high:
        return 'retinal'
    if score <= low:
        return 'non_retinal'
    return 'uncertain'


class RetinalValidator:
    def __init__(self, model_path=MODEL_PATH, config_path=CONFIG_PATH):
        model_path, config_path = Path(model_path), Path(config_path)
        config = json.loads(config_path.read_text(encoding='utf-8'))
        fingerprint = hashlib.sha256(model_path.read_bytes()).hexdigest()
        if fingerprint != config['model_sha256']:
            raise ValueError('Model fingerprint does not match threshold configuration')
        self.low, self.high = float(config['low']), float(config['high'])
        if not 0 <= self.low < self.high <= 1:
            raise ValueError('Invalid retinal filter thresholds')
        self.model = keras.models.load_model(model_path, compile=False)
        if self.model.input_shape != (None, 224, 224, 3) or self.model.output_shape != (None, 1):
            raise ValueError('Unexpected retinal model input/output shape')

    def validate(self, image_bytes: bytes) -> dict:
        # The backend must enforce upload limits, format and decoded dimensions first.
        if not isinstance(image_bytes, bytes) or not image_bytes:
            raise ValueError('Expected non-empty encoded image bytes')
        image = tf.io.decode_image(image_bytes, channels=3, expand_animations=False)
        image = tf.image.resize(image, (224, 224), method='bilinear', antialias=False)
        batch = tf.expand_dims(image, axis=0)
        # Input remains in [0,255]; normalization is already inside the model.
        output = self.model(batch, training=False).numpy()
        if output.shape != (1, 1):
            raise ValueError('Unexpected retinal model output shape')
        score = float(output[0, 0])
        print(f"Retinal score: {score:.6f}")
        print(f"Thresholds: low={self.low}, high={self.high}")
        print(f"Decision: {decide(score, self.low, self.high)}")
        return {'status': decide(score, self.low, self.high), 'retinal_score': score}


_validator = None
_load_lock = Lock()


def load_validator() -> RetinalValidator:
    """Load once per process; call on FastAPI startup to fail early."""
    global _validator
    with _load_lock:
        if _validator is None:
            _validator = RetinalValidator()
        return _validator


def validate_retinal_image(image_bytes: bytes) -> dict:
    return load_validator().validate(image_bytes)
