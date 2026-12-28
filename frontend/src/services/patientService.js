import { ENDPOINTS } from '../config/api';

const CIN_REGEX = /^[A-Z0-9]{1,32}$/;

export function normalizeCin(raw) {
  return String(raw || '')
    .trim()
    .toUpperCase();
}

export function validateCinFormat(raw) {
  const normalized = normalizeCin(raw);
  if (!normalized) {
    return 'Veuillez saisir un identifiant CIN.';
  }
  if (!CIN_REGEX.test(normalized)) {
    return 'Format de CIN invalide : utilisez uniquement des lettres (A-Z) et des chiffres (0-9), sans espaces (32 caractères max.).';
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
 * Liste tous les patients accessibles pour le compte connecté.
 * Endpoint : GET /patients
 *
 * @param {string} token
 * @param {AbortSignal} [signal]
 * @returns {Promise<Array<{
 *   id: number,
 *   cin: string,
 *   full_name: string,
 *   total_analyses: number,
 *   pending_analyses: number,
 *   total_documents: number,
 *   last_activity_at: string | null
 * }>>}
 */
export async function listPatients(token, signal) {
  let response;
  try {
    response = await fetch(ENDPOINTS.PATIENTS, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      signal,
    });
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw err;
    }
    throw createServiceError(
      'Impossible de joindre le service backend pour charger les patients.',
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
    const detail = await extractErrorDetail(response);
    throw createServiceError(
      detail || `Erreur lors du chargement des patients (HTTP ${response.status}).`,
      response.status
    );
  }

  return response.json();
}

/**
 * Récupère la fiche d'un patient autorisé et l'historique de ses analyses par CIN.
 * Endpoint : GET /patients/{cin}/analyses
 *
 * @param {string} rawCin
 * @param {string} token
 * @returns {Promise<{ patient: { id: number, cin: string, full_name: string }, total_analyses: number, analyses: Array<object> }>}
 */
export async function getPatientHistory(rawCin, token) {
  const validationError = validateCinFormat(rawCin);
  if (validationError) {
    throw createServiceError(validationError, 422);
  }

  const cin = normalizeCin(rawCin);
  let response;
  try {
    response = await fetch(ENDPOINTS.PATIENT_ANALYSES(cin), {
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
        `Aucun dossier patient accessible trouvé pour le CIN « ${cin} ». Vérifiez le CIN ou enregistrez ce patient.`,
        404
      );
    }
    if (response.status === 422) {
      throw createServiceError(
        'Format de CIN invalide (lettres et chiffres ASCII uniquement, sans espaces).',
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
 * Récupère un patient autorisé par CIN.
 * Endpoint : GET /patients/by-cin/{cin}
 *
 * @param {string} rawCin
 * @param {string} token
 * @returns {Promise<{ id: number, cin: string, full_name: string }>}
 */
export async function getPatientByCin(rawCin, token) {
  const validationError = validateCinFormat(rawCin);
  if (validationError) {
    throw createServiceError(validationError, 422);
  }

  const cin = normalizeCin(rawCin);
  let response;
  try {
    response = await fetch(ENDPOINTS.PATIENT_BY_CIN(cin), {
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
        `Aucun patient accessible trouvé pour le CIN « ${cin} ».`,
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
 * @param {{ cin: string, fullName: string }} payload
 * @param {string} token
 * @returns {Promise<{ patient: { id: number, cin: string, full_name: string }, created: boolean }>}
 */
export async function registerPatient({ cin: rawCin, fullName }, token) {
  const validationError = validateCinFormat(rawCin);
  if (validationError) {
    throw createServiceError(validationError, 422);
  }

  const normalizedName = String(fullName || '')
    .trim()
    .replace(/\s+/g, ' ');
  if (!normalizedName) {
    throw createServiceError('Veuillez renseigner le nom complet du patient.', 422);
  }

  const cin = normalizeCin(rawCin);

  let response;
  try {
    response = await fetch(ENDPOINTS.PATIENTS, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        cin,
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
          `Le CIN « ${cin} » existe déjà avec un nom différent. Vérifiez les informations du patient.`,
          409
        );
      }
      throw createServiceError(
        `Le CIN « ${cin} » est déjà associé à un autre dossier médecin ou ne peut pas être enregistré.`,
        409
      );
    }
    if (response.status === 422) {
      const detail = await extractErrorDetail(response);
      throw createServiceError(
        detail || 'Données patient invalides. Vérifiez le CIN et le nom complet.',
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
