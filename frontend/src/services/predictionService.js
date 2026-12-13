import { ENDPOINTS } from '../config/api';

const NAMED_GRADE_KEYS = [
  ['0', 'no_dr', 'No DR', 'grade_0'],
  ['1', 'mild', 'Mild NPDR', 'grade_1'],
  ['2', 'moderate', 'Moderate NPDR', 'grade_2'],
  ['3', 'severe', 'Severe NPDR', 'grade_3'],
  ['4', 'proliferative', 'Proliferative DR', 'grade_4'],
];

/**
 * Normalise les scores des 5 classes renvoyés par le backend sous forme de
 * tableau [{ grade: 0..4, score: number }] quel que soit le format (tableau ou objet).
 * Retourne null si l'API n'expose pas encore la distribution complète.
 *
 * @param {unknown} rawScores
 * @returns {Array<{ grade: number, score: number }> | null}
 */
export function normalizePredictionScores(rawScores) {
  if (!rawScores) {
    return null;
  }

  if (Array.isArray(rawScores) && rawScores.length === 5) {
    const parsed = rawScores.map((val, idx) => ({
      grade: idx,
      score: Number(val),
    }));
    if (parsed.every((item) => Number.isFinite(item.score))) {
      return parsed;
    }
    return null;
  }

  if (typeof rawScores === 'object') {
    const parsed = NAMED_GRADE_KEYS.map((aliases, idx) => {
      const matchedKey = aliases.find((key) =>
        Object.prototype.hasOwnProperty.call(rawScores, key)
      );
      const value = matchedKey !== undefined ? Number(rawScores[matchedKey]) : NaN;
      return { grade: idx, score: value };
    });

    if (parsed.every((item) => Number.isFinite(item.score))) {
      return parsed;
    }
  }

  return null;
}

/**
 * Envoie une image du fond d'œil préparée vers l'endpoint FastAPI /predict.
 * Réponse JSON attendue : { grade: number, confidence: number, scores?: number[] | object }
 *
 * @param {Blob|File} imageBlob - Image recadrée et orientée prête pour l'inférence.
 * @param {string} [filename='fundus-processed.jpg'] - Nom du fichier pour l'envoi multipart.
 * @param {string} [token] - Jeton Bearer de session médecin.
 * @returns {Promise<{ grade: number, confidence: number, scores: Array<{ grade: number, score: number }> | null, inferenceTime: number | null }>}
 */
export async function predictRetinopathy(
  imageBlob,
  filename = 'fundus-processed.jpg',
  token = ''
) {
  if (!imageBlob) {
    throw new Error(
      "Veuillez sélectionner et préparer une image du fond d'œil avant de lancer l'analyse."
    );
  }

  const formData = new FormData();
  const file =
    imageBlob instanceof File
      ? imageBlob
      : new File([imageBlob], filename, {
          type: imageBlob.type || 'image/jpeg',
        });

  formData.append('image', file);

  const headers = token ? { Authorization: `Bearer ${token}` } : {};

  let response;
  try {
    response = await fetch(ENDPOINTS.PREDICT, {
      method: 'POST',
      headers,
      body: formData,
    });
  } catch {
    throw new Error(
      `Impossible de joindre le service d'analyse à l'adresse ${ENDPOINTS.PREDICT}. Veuillez vérifier que le backend FastAPI est démarré.`
    );
  }

  if (!response.ok) {
    if (response.status === 401) {
      const authErr = new Error(
        "Votre session a expiré ou n'est plus valide. Veuillez vous reconnecter."
      );
      authErr.status = 401;
      throw authErr;
    }
    let detail = '';
    try {
      const errorBody = await response.json();
      detail = errorBody?.detail || errorBody?.message || '';
    } catch {
      // Ignorer un corps de réponse non JSON
    }
    const err = new Error(
      detail
        ? `Échec de l'analyse (${response.status}) : ${detail}`
        : `Le service d'analyse a renvoyé une erreur (HTTP ${response.status}).`
    );
    err.status = response.status;
    throw err;
  }

  const data = await response.json();

  if (
    typeof data?.grade !== 'number' ||
    typeof data?.confidence !== 'number'
  ) {
    throw new Error(
      "Format de réponse inattendu du service d'analyse. Attendu : { grade, confidence }."
    );
  }

  const rawScores = data.scores ?? data.probabilities ?? data.class_scores ?? null;
  const scores = normalizePredictionScores(rawScores);

  const rawTime = data.inference_time ?? data.processing_time ?? null;
  const inferenceTime =
    typeof rawTime === 'number' && Number.isFinite(rawTime) ? rawTime : null;

  return {
    grade: data.grade,
    confidence: data.confidence,
    scores,
    inferenceTime,
  };
}
