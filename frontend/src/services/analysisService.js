import { ENDPOINTS } from '../config/api';
import {
  classifyHttpError,
  createAnalysisError,
  normalizePredictionScores,
} from './predictionService';

function createValidationError(message, status = 0) {
  const err = new Error(message);
  err.status = status;
  return err;
}

async function extractErrorDetail(response) {
  try {
    const body = await response.json();
    if (typeof body?.detail === 'string') {
      return body.detail;
    }
    if (Array.isArray(body?.detail) && body.detail[0]?.msg) {
      return body.detail[0].msg;
    }
    return body?.message || '';
  } catch {
    return '';
  }
}

/**
 * Exécute l'analyse IA et enregistre l'examen dans le dossier du patient.
 * Endpoint : POST /analyses (multipart/form-data : patient_id + image)
 *
 * @param {number} patientId
 * @param {Blob|File} imageBlob
 * @param {string} [filename='fundus-processed.jpg']
 * @param {string} [token='']
 * @returns {Promise<{
 *   grade: number,
 *   confidence: number,
 *   scores: Array<{ grade: number, score: number }> | null,
 *   inferenceTime: number | null,
 *   analysis: {
 *     id: number,
 *     patient_id: number,
 *     analyzed_at: string,
 *     predicted_grade: number,
 *     confidence: number,
 *     validated_grade: number | null,
 *     validated_at: string | null,
 *     model_version: string,
 *     notes: string | null
 *   }
 * }>}
 */
export async function createPatientAnalysis(
  patientId,
  imageBlob,
  filename = 'fundus-processed.jpg',
  token = ''
) {
  if (!Number.isInteger(patientId) || patientId <= 0) {
    throw createAnalysisError({
      kind: 'invalid_patient',
      title: 'Patient non sélectionné',
      message:
        'Veuillez sélectionner un dossier patient valide avant de lancer une analyse enregistrée.',
      status: 422,
      canRetry: false,
    });
  }

  if (!imageBlob) {
    throw createAnalysisError({
      kind: 'invalid_file',
      title: 'Aucune image sélectionnée',
      message:
        "Veuillez sélectionner et préparer une image du fond d'œil avant de lancer l'analyse.",
      status: 0,
      canRetry: false,
    });
  }

  const formData = new FormData();
  const file =
    imageBlob instanceof File
      ? imageBlob
      : new File([imageBlob], filename, {
          type: imageBlob.type || 'image/jpeg',
        });

  formData.append('patient_id', String(patientId));
  formData.append('image', file);

  const headers = token ? { Authorization: `Bearer ${token}` } : {};

  let response;
  try {
    response = await fetch(ENDPOINTS.ANALYSES, {
      method: 'POST',
      headers,
      body: formData,
    });
  } catch {
    throw createAnalysisError({
      kind: 'network_error',
      title: 'Serveur injoignable',
      message: `Impossible de joindre le service d'enregistrement d'analyse (${ENDPOINTS.ANALYSES}). Vérifiez que le backend FastAPI est démarré puis réessayez.`,
      status: 0,
      canRetry: true,
    });
  }

  if (!response.ok) {
    let errorBody = null;
    try {
      errorBody = await response.json();
    } catch {
      // Ignorer un corps non JSON
    }

    if (response.status === 403) {
      throw createAnalysisError({
        kind: 'forbidden',
        title: 'Accès non autorisé',
        message:
          "Vous n'avez pas l'autorisation d'enregistrer un examen pour ce patient.",
        status: 403,
        canRetry: false,
      });
    }

    if (response.status === 404) {
      throw createAnalysisError({
        kind: 'not_found',
        title: 'Dossier patient introuvable',
        message:
          "Le dossier patient sélectionné est introuvable ou n'est plus accessible.",
        status: 404,
        canRetry: false,
      });
    }

    throw classifyHttpError(response.status, errorBody);
  }

  const data = await response.json();

  if (
    typeof data?.id !== 'number' ||
    typeof data?.predicted_grade !== 'number' ||
    typeof data?.confidence !== 'number'
  ) {
    throw createAnalysisError({
      kind: 'server_error',
      title: 'Réponse inattendue du serveur',
      message:
        "Format de réponse inattendu lors de l'enregistrement de l'examen.",
      status: response.status,
      canRetry: true,
    });
  }

  const rawScores =
    data.scores ?? data.probabilities ?? data.class_scores ?? null;
  const scores = normalizePredictionScores(rawScores);

  return {
    grade: data.predicted_grade,
    confidence: data.confidence,
    scores,
    inferenceTime: null,
    analysis: data,
  };
}

/**
 * Valide ou corrige médicalement le stade d'un examen existant (SCRUM-71 / US20).
 * Endpoint : PATCH /analyses/{analysis_id}/validation
 *
 * Règles d'intégration backend :
 * - validated_grade doit être un entier strict entre 0 et 4 (0 est valide ; null = non validé).
 * - Omettre `notes` (undefined) conserve les observations existantes.
 * - Passer `notes: null` efface les observations existantes.
 * - Attendre HTTP 200 avant d'afficher l'examen comme validé.
 *
 * @param {number} analysisId
 * @param {{ validatedGrade: number, notes?: string | null }} payload
 * @param {string} token
 * @returns {Promise<{
 *   id: number,
 *   patient_id: number,
 *   analyzed_at: string,
 *   predicted_grade: number,
 *   confidence: number,
 *   validated_grade: number,
 *   validated_at: string,
 *   model_version: string,
 *   notes: string | null
 * }>}
 */
export async function validateAnalysisGrade(
  analysisId,
  { validatedGrade, notes },
  token
) {
  if (!Number.isInteger(analysisId) || analysisId <= 0) {
    throw createValidationError("Identifiant d'examen invalide.", 422);
  }

  if (
    !Number.isInteger(validatedGrade) ||
    validatedGrade < 0 ||
    validatedGrade > 4
  ) {
    throw createValidationError(
      'Le stade validé doit être un entier compris entre 0 et 4.',
      422
    );
  }

  const body = {
    validated_grade: validatedGrade,
  };

  if (notes !== undefined) {
    if (notes === null) {
      body.notes = null;
    } else {
      const text = String(notes);
      if (text.length > 2000) {
        throw createValidationError(
          'Les observations médicales ne doivent pas dépasser 2 000 caractères.',
          422
        );
      }
      body.notes = text;
    }
  }

  let response;
  try {
    response = await fetch(ENDPOINTS.ANALYSIS_VALIDATION(analysisId), {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
    });
  } catch {
    throw createValidationError(
      'Impossible de joindre le service de validation médicale. Vérifiez que le backend FastAPI est démarré.',
      0
    );
  }

  if (response.status !== 200) {
    if (response.status === 401) {
      throw createValidationError(
        'Votre session a expiré. Veuillez vous reconnecter.',
        401
      );
    }
    if (response.status === 403) {
      throw createValidationError(
        "Ce compte n'est pas autorisé à valider un examen (seul un compte médecin actif peut valider un stade).",
        403
      );
    }
    if (response.status === 404) {
      throw createValidationError(
        "Examen introuvable ou non associé à votre compte médecin.",
        404
      );
    }
    if (response.status === 409) {
      throw createValidationError(
        "Cet examen est déjà lié à une ordonnance et sa validation médicale ne peut plus être modifiée.",
        409
      );
    }
    if (response.status === 422) {
      const detail = await extractErrorDetail(response);
      throw createValidationError(
        detail ||
          'Données de validation invalides (stade attendu : entier de 0 à 4).',
        422
      );
    }

    const detail = await extractErrorDetail(response);
    throw createValidationError(
      detail ||
        `Erreur lors de la validation médicale (HTTP ${response.status}).`,
      response.status
    );
  }

  return response.json();
}

/**
 * Récupère les détails complets d'un examen, y compris ses documents/ordonnances associés.
 * Endpoint : GET /analyses/{analysis_id}
 *
 * @param {number} analysisId
 * @param {string} token
 * @returns {Promise<{
 *   id: number,
 *   patient_id: number,
 *   scores: number[] | null,
 *   prescriptions: Array<{ id: number, reference: string, status: string, created_at: string }>
 * }>}
 */
export async function getAnalysisDetail(analysisId, token) {
  let response;
  try {
    response = await fetch(ENDPOINTS.ANALYSIS_BY_ID(analysisId), {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
  } catch {
    throw createValidationError(
      "Impossible de joindre le serveur backend pour charger les détails de l'examen.",
      0
    );
  }

  if (!response.ok) {
    if (response.status === 401) {
      throw createValidationError(
        'Votre session a expiré. Veuillez vous reconnecter.',
        401
      );
    }
    const detail = await extractErrorDetail(response);
    throw createValidationError(
      detail ||
        `Impossible de charger les détails de l'examen (HTTP ${response.status}).`,
      response.status
    );
  }

  return response.json();
}
