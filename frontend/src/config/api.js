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
  ANALYSES: `${API_BASE_URL}/analyses`,
  ANALYSIS_BY_ID: (analysisId) =>
    `${API_BASE_URL}/analyses/${encodeURIComponent(analysisId)}`,
  ANALYSIS_VALIDATION: (analysisId) =>
    `${API_BASE_URL}/analyses/${encodeURIComponent(analysisId)}/validation`,
  AUTH_LOGIN: `${API_BASE_URL}/auth/login`,
  AUTH_LOGOUT: `${API_BASE_URL}/auth/logout`,
  AUTH_ME: `${API_BASE_URL}/auth/me`,
  PATIENTS: `${API_BASE_URL}/patients`,
  PATIENT_BY_CIN: (cin) =>
    `${API_BASE_URL}/patients/by-cin/${encodeURIComponent(cin)}`,
  PATIENT_ANALYSES: (cin) =>
    `${API_BASE_URL}/patients/${encodeURIComponent(cin)}/analyses`,
  DOCUMENTS: `${API_BASE_URL}/documents`,
  DOCUMENTS_LIST: (cin = '') =>
    cin
      ? `${API_BASE_URL}/documents?cin=${encodeURIComponent(cin)}`
      : `${API_BASE_URL}/documents`,
  DOCUMENT_DETAIL_VIEW: (documentId) =>
    `${API_BASE_URL}/documents/detail/${encodeURIComponent(documentId)}`,
  DOCUMENT_PREVIEW: `${API_BASE_URL}/documents/preview`,
  DOCUMENT_BY_ID: (documentId) =>
    `${API_BASE_URL}/documents/${encodeURIComponent(documentId)}`,
  DOCUMENT_PDF: (documentId) =>
    `${API_BASE_URL}/documents/${encodeURIComponent(documentId)}/pdf`,
  DASHBOARD_STATS: `${API_BASE_URL}/dashboard/stats`,
};

export const MODEL_INFO = {
  name: 'EfficientNetB0 (fine-tuned)',
  displayName: 'Retinal Triage EfficientNet-B0',
  source: 'manudaza/retinal-triage-efficientnetb0 (Hugging Face)',
  sourceUrl: 'https://huggingface.co/manudaza/retinal-triage-efficientnetb0',
  version: 'v1.0 — révision 69e8cfc (efficientnetb0_finetuned_patched.keras)',
  license: 'CC BY-NC 4.0 (usage académique non commercial)',
  framework: 'TensorFlow 2.21 / Keras 3',
  retinalFilter:
    'MobileNetV2 (filtrage pré-analyse : rétinienne / incertaine / non rétinienne)',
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
  externalEvaluation: {
    dataset: 'IDRiD (évaluation externe initiale : 15 images, 3 par stade)',
    qwk: '0.8533',
    accuracyWithinOneGrade: '93,3 %',
    avgInferenceTime: '0,34 s (CPU)',
  },
};
