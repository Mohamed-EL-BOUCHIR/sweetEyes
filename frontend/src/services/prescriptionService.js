import { ENDPOINTS } from '../config/api';

function createServiceError(message, status = 0, extra = {}) {
  const err = new Error(message);
  err.status = status;
  Object.assign(err, extra);
  return err;
}

async function extractDetail(response) {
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
 * Crée et enregistre un rapport médical ou une ordonnance via POST /documents (SCRUM-89).
 *
 * Contrat exact backend (DocumentCreate, extra="forbid") :
 * - analysis_id: int (> 0)
 * - document_type: "report" | "prescription"
 * - diagnosis_note: string | null (<= 2000)
 * - recommendations: string | null (<= 2000)
 * - follow_up_date: "YYYY-MM-DD" | null
 * - items: Array<{ item_name, dosage?, frequency?, duration?, instructions? }>
 *
 * @param {{
 *   analysis_id: number,
 *   document_type: 'report' | 'prescription',
 *   diagnosis_note: string | null,
 *   recommendations: string | null,
 *   follow_up_date: string | null,
 *   items: Array<{
 *     item_name: string,
 *     dosage: string | null,
 *     frequency: string | null,
 *     duration: string | null,
 *     instructions: string | null
 *   }>
 * }} payload
 * @param {string} token
 * @returns {Promise<{ id: number, status: string, snapshot: object }>}
 */
export async function createMedicalDocument(payload, token) {
  let response;
  try {
    response = await fetch(ENDPOINTS.DOCUMENTS, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
  } catch {
    throw createServiceError(
      'Impossible de joindre le serveur backend. Vérifiez que FastAPI est démarré.',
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
        "Seul un compte médecin actif propriétaire de l'examen peut émettre un rapport ou une ordonnance.",
        403
      );
    }
    if (response.status === 404) {
      throw createServiceError(
        "Examen introuvable ou non associé à votre compte médecin.",
        404
      );
    }
    if (response.status === 409) {
      const detail = await extractDetail(response);
      throw createServiceError(
        detail.toLowerCase().includes('validated')
          ? "Cet examen doit d'abord être validé médicalement (US20) avant d'émettre un document officiel."
          : detail ||
              "Un conflit empêche l'enregistrement de ce document (vérifiez la validation médicale de l'examen).",
        409
      );
    }
    if (response.status === 422) {
      const detail = await extractDetail(response);
      throw createServiceError(
        detail ||
          'Données du document invalides. Vérifiez les champs saisis puis réessayez.',
        422
      );
    }

    const detail = await extractDetail(response);
    throw createServiceError(
      detail ||
        `Erreur lors de l'enregistrement du document médical (HTTP ${response.status}).`,
      response.status
    );
  }

  return response.json();
}

/**
 * Récupère un document médical enregistré par son identifiant via GET /documents/{id}.
 *
 * @param {number | string} documentId
 * @param {string} token
 * @returns {Promise<{ id: number, status: string, snapshot: object }>}
 */
export async function getMedicalDocument(documentId, token) {
  let response;
  try {
    response = await fetch(ENDPOINTS.DOCUMENT_BY_ID(documentId), {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
  } catch {
    throw createServiceError(
      'Impossible de joindre le serveur backend pour charger ce document.',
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
    const detail = await extractDetail(response);
    throw createServiceError(
      detail ||
        `Impossible de charger le document médical (HTTP ${response.status}).`,
      response.status
    );
  }

  return response.json();
}
