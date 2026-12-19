import { ENDPOINTS } from '../config/api';

const CNE_REGEX = /^[A-Z0-9]{1,32}$/;

export function normalizeCne(raw) {
  return String(raw || '')
    .trim()
    .toUpperCase();
}

export function validateCneFormat(raw) {
  const normalized = normalizeCne(raw);
  if (!normalized) {
    return 'Veuillez saisir un identifiant CNE.';
  }
  if (!CNE_REGEX.test(normalized)) {
    return 'Format de CNE invalide : utilisez uniquement des lettres (A-Z) et des chiffres (0-9), sans espaces (32 caractères max.).';
  }
  return '';
}

function createServiceError(message, status = 0) {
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
 * Récupère la fiche d'un patient autorisé et l'historique de ses analyses par CNE.
 * Endpoint : GET /patients/{cne}/analyses
 *
 * @param {string} rawCne
 * @param {string} token
 * @returns {Promise<{ patient: { id: number, cne: string, full_name: string }, total_analyses: number, analyses: Array<object> }>}
 */
export async function getPatientHistory(rawCne, token) {
  const validationError = validateCneFormat(rawCne);
  if (validationError) {
    throw createServiceError(validationError, 422);
  }

  const cne = normalizeCne(rawCne);
  let response;
  try {
    response = await fetch(ENDPOINTS.PATIENT_ANALYSES(cne), {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
  } catch {
    throw createServiceError(
      'Impossible de joindre le service backend pour charger cet historique. Vérifiez que FastAPI est démarré.',
      0
    );
  }

  if (!response.ok) {
    if (response.status === 401) {
      throw createServiceError(
        'Votre session a expiré. Veuillez vous reconnecter.',
        401
      );
    }
    if (response.status === 403) {
      throw createServiceError(
        "Vous n'avez pas l'autorisation de consulter ce dossier patient.",
        403
      );
    }
    if (response.status === 404) {
      throw createServiceError(
        `Aucun dossier patient accessible trouvé pour le CNE « ${cne} ». Vérifiez le CNE ou enregistrez ce patient.`,
        404
      );
    }
    if (response.status === 422) {
      throw createServiceError(
        'Format de CNE invalide (lettres et chiffres ASCII uniquement, sans espaces).',
        422
      );
    }
    const detail = await extractErrorDetail(response);
    throw createServiceError(
      detail || `Erreur lors du chargement de l'historique (HTTP ${response.status}).`,
      response.status
    );
  }

  return response.json();
}

/**
 * Récupère un patient autorisé par CNE.
 * Endpoint : GET /patients/by-cne/{cne}
 *
 * @param {string} rawCne
 * @param {string} token
 * @returns {Promise<{ id: number, cne: string, full_name: string }>}
 */
export async function getPatientByCne(rawCne, token) {
  const validationError = validateCneFormat(rawCne);
  if (validationError) {
    throw createServiceError(validationError, 422);
  }

  const cne = normalizeCne(rawCne);
  let response;
  try {
    response = await fetch(ENDPOINTS.PATIENT_BY_CNE(cne), {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
  } catch {
    throw createServiceError(
      'Impossible de joindre le service backend pour rechercher ce patient.',
      0
    );
  }

  if (!response.ok) {
    if (response.status === 401) {
      throw createServiceError(
        'Votre session a expiré. Veuillez vous reconnecter.',
        401
      );
    }
    if (response.status === 404) {
      throw createServiceError(
        `Aucun patient accessible trouvé pour le CNE « ${cne} ».`,
        404
      );
    }
    const detail = await extractErrorDetail(response);
    throw createServiceError(
      detail || `Erreur lors de la recherche du patient (HTTP ${response.status}).`,
      response.status
    );
  }

  return response.json();
}

/**
 * Enregistre un nouveau patient (ou retourne le dossier existant s'il appartient au médecin).
 * Endpoint : POST /patients
 *
 * @param {{ cne: string, fullName: string }} payload
 * @param {string} token
 * @returns {Promise<{ patient: { id: number, cne: string, full_name: string }, created: boolean }>}
 */
export async function registerPatient({ cne: rawCne, fullName }, token) {
  const validationError = validateCneFormat(rawCne);
  if (validationError) {
    throw createServiceError(validationError, 422);
  }

  const normalizedName = String(fullName || '')
    .trim()
    .replace(/\s+/g, ' ');
  if (!normalizedName) {
    throw createServiceError('Veuillez renseigner le nom complet du patient.', 422);
  }

  const cne = normalizeCne(rawCne);

  let response;
  try {
    response = await fetch(ENDPOINTS.PATIENTS, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        cne,
        full_name: normalizedName,
      }),
    });
  } catch {
    throw createServiceError(
      "Impossible de joindre le service backend pour enregistrer le patient. Vérifiez que FastAPI est démarré.",
      0
    );
  }

  if (!response.ok) {
    if (response.status === 401) {
      throw createServiceError(
        'Votre session a expiré. Veuillez vous reconnecter.',
        401
      );
    }
    if (response.status === 403) {
      throw createServiceError(
        "Vous n'avez pas l'autorisation d'enregistrer un patient.",
        403
      );
    }
    if (response.status === 409) {
      const detail = await extractErrorDetail(response);
      if (detail.toLowerCase().includes('name does not match')) {
        throw createServiceError(
          `Le CNE « ${cne} » existe déjà avec un nom différent. Vérifiez les informations du patient.`,
          409
        );
      }
      throw createServiceError(
        `Le CNE « ${cne} » est déjà associé à un autre dossier médecin ou ne peut pas être enregistré.`,
        409
      );
    }
    if (response.status === 422) {
      const detail = await extractErrorDetail(response);
      throw createServiceError(
        detail || 'Données patient invalides. Vérifiez le CNE et le nom complet.',
        422
      );
    }
    const detail = await extractErrorDetail(response);
    throw createServiceError(
      detail || `Erreur lors de l'enregistrement du patient (HTTP ${response.status}).`,
      response.status
    );
  }

  const patient = await response.json();
  return {
    patient,
    created: response.status === 201,
  };
}
