import { ENDPOINTS } from '../config/api';

const NAMED_GRADE_KEYS = [
  ['0', 'no_dr', 'No DR', 'grade_0'],
  ['1', 'mild', 'Mild NPDR', 'grade_1'],
  ['2', 'moderate', 'Moderate NPDR', 'grade_2'],
  ['3', 'severe', 'Severe NPDR', 'grade_3'],
  ['4', 'proliferative', 'Proliferative DR', 'grade_4'],
];

/**
 * Crée une erreur d'analyse structurée pour un affichage clair dans l'interface.
 */
export function createAnalysisError({
  kind,
  title,
  message,
  status = 0,
  canRetry = true,
}) {
  const err = new Error(message);
  err.kind = kind;
  err.title = title;
  err.status = status;
  err.canRetry = canRetry;
  return err;
}

/**
 * Classifie une réponse d'erreur HTTP du backend (/predict) en catégorie métier
 * compréhensible pour le médecin (non rétinienne, incertaine, fichier invalide, serveur...).
 */
export function classifyHttpError(status, errorBody) {
  const rawDetail =
    typeof errorBody?.detail === 'string'
      ? errorBody.detail
      : errorBody?.message || '';
  const detailLower = rawDetail.toLowerCase();

  const validationStatus = String(
    errorBody?.validation_status ??
      errorBody?.filter_status ??
      errorBody?.image_status ??
      errorBody?.status_code ??
      ''
  ).toLowerCase();
  const errorCode = String(errorBody?.error_code ?? errorBody?.code ?? '').toLowerCase();

  if (status === 401) {
    return createAnalysisError({
      kind: 'unauthorized',
      title: 'Session expirée',
      message:
        "Votre session a expiré ou n'est plus valide. Veuillez vous reconnecter.",
      status: 401,
      canRetry: false,
    });
  }

  const isNonRetinal =
    validationStatus === 'non_retinal' ||
    validationStatus === 'non-retinal' ||
    errorCode.includes('non_retinal') ||
    detailLower.includes('non-retinal') ||
    detailLower.includes('non retinal') ||
    detailLower.includes('not a retinal') ||
    detailLower.includes('not retinal') ||
    detailLower.includes('non rétinienne') ||
    detailLower.includes('pas une image rétinienne') ||
    detailLower.includes('not a fundus');

  if (isNonRetinal) {
    return createAnalysisError({
      kind: 'non_retinal',
      title: 'Image non rétinienne détectée',
      message:
        "L'image soumise ne semble pas correspondre à une photographie du fond d'œil. Veuillez la remplacer par une image rétinienne valide avant de relancer l'analyse.",
      status,
      canRetry: false,
    });
  }

  const isUncertain =
    validationStatus === 'uncertain' ||
    errorCode.includes('uncertain') ||
    detailLower.includes('uncertain') ||
    detailLower.includes('incertain') ||
    detailLower.includes('inconclusive');

  if (isUncertain) {
    return createAnalysisError({
      kind: 'uncertain_retinal',
      title: 'Image rétinienne incertaine',
      message:
        "Le filtre intelligent n'a pas pu confirmer avec certitude qu'il s'agit d'un fond d'œil exploitable (qualité, éclairage ou cadrage insuffisant). Ajustez le recadrage ou remplacez l'image puis réessayez.",
      status,
      canRetry: true,
    });
  }

  if (status === 413) {
    return createAnalysisError({
      kind: 'invalid_file',
      title: 'Image trop volumineuse',
      message: detailLower.includes('dimension')
        ? "Les dimensions de l'image dépassent la limite autorisée (20 millions de pixels). Veuillez importer une image de résolution inférieure."
        : "Le fichier dépasse la taille maximale autorisée (10 Mo). Veuillez compresser ou remplacer l'image.",
      status: 413,
      canRetry: false,
    });
  }

  if (status === 415) {
    return createAnalysisError({
      kind: 'invalid_file',
      title: 'Format de fichier non pris en charge',
      message:
        "Seules les images aux formats JPEG et PNG sont acceptées par le service d'analyse. Veuillez importer un fichier valide.",
      status: 415,
      canRetry: false,
    });
  }

  if (status === 400 || status === 422) {
    let message =
      "Le fichier envoyé est invalide ou illisible. Veuillez sélectionner une autre photographie du fond d'œil.";
    if (detailLower.includes('empty')) {
      message =
        "Le fichier image est vide. Veuillez sélectionner une photographie valide.";
    } else if (detailLower.includes('corrupted') || detailLower.includes('invalid')) {
      message =
        "Le fichier image semble corrompu ou illisible. Veuillez le remplacer par une image JPEG ou PNG valide.";
    } else if (rawDetail) {
      message = `Fichier refusé par le serveur : ${rawDetail}`;
    }

    return createAnalysisError({
      kind: 'invalid_file',
      title: 'Fichier image invalide',
      message,
      status,
      canRetry: false,
    });
  }

  if (status === 503) {
    return createAnalysisError({
      kind: 'service_unavailable',
      title: "Modèle IA temporairement indisponible",
      message:
        "Le modèle d'analyse n'est pas encore disponible côté serveur. Patientez quelques instants puis réessayez.",
      status: 503,
      canRetry: true,
    });
  }

  return createAnalysisError({
    kind: 'server_error',
    title: "Erreur lors de l'analyse",
    message: rawDetail
      ? `Le service d'analyse a rencontré une erreur (${status}) : ${rawDetail}`
      : `Le service d'analyse a renvoyé une erreur inattendue (HTTP ${status}). Veuillez réessayer.`,
    status,
    canRetry: true,
  });
}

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
    throw createAnalysisError({
      kind: 'network_error',
      title: 'Serveur injoignable',
      message: `Impossible de joindre le service d'analyse à l'adresse ${ENDPOINTS.PREDICT}. Vérifiez que le backend FastAPI est démarré puis réessayez.`,
      status: 0,
      canRetry: true,
    });
  }

  if (!response.ok) {
    let errorBody = null;
    try {
      errorBody = await response.json();
    } catch {
      // Ignorer un corps de réponse non JSON
    }
    throw classifyHttpError(response.status, errorBody);
  }

  const data = await response.json();

  if (
    typeof data?.grade !== 'number' ||
    typeof data?.confidence !== 'number'
  ) {
    throw createAnalysisError({
      kind: 'server_error',
      title: 'Réponse inattendue du serveur',
      message:
        "Format de réponse inattendu du service d'analyse. Attendu : { grade, confidence }.",
      status: 200,
      canRetry: true,
    });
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
