/**
 * Configuration centralisée de l'API.
 * Modifiez REACT_APP_API_URL dans .env pour pointer vers le service FastAPI
 * sans modifier le code de l'application.
 */
const rawBaseUrl =
  import.meta.env.REACT_APP_API_URL || 'http://localhost:8000';

export const API_BASE_URL = rawBaseUrl.replace(/\/+$/, '');

export const ENDPOINTS = {
  PREDICT: `${API_BASE_URL}/predict`,
  AUTH_LOGIN: `${API_BASE_URL}/auth/login`,
  AUTH_LOGOUT: `${API_BASE_URL}/auth/logout`,
  AUTH_ME: `${API_BASE_URL}/auth/me`,
};

export const MODEL_INFO = {
  name: 'EfficientNetB0 (fine-tuned)',
  architecture: 'EfficientNetB0 (ImageNet) + Dropout(0.3) + Dense(5, softmax)',
  inputShape: '224 x 224 x 3 RVB (preprocess_input)',
  outputClasses: 'ICDRSS 5 classes (Stades 0 à 4)',
  training: 'Transfer learning 2 phases (20 dernières couches, lr=1e-5)',
  dataset: 'APTOS 2019 Blindness Detection (3 662 images, 70/15/15)',
  metrics: {
    qwk: '0.7987',
    grade3Recall: '0.690',
    grade0Recall: '0.952',
    grade4Recall: '0.455',
  },
};
