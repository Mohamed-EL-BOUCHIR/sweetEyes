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
 * Enregistre un rapport médical / ordonnance auprès du backend (SCRUM-48).
 * Aligné sur le schéma SQLite (prescriptions + prescription_items).
 *
 * @param {{
 *   patient_id: number,
 *   analysis_id: number,
 *   diagnosis_note: string,
 *   recommendations: string,
 *   follow_up_date: string | null,
 *   items: Array<{ item_name: string, dosage: string, frequency: string, duration: string, instructions: string }>
 * }} payload
 * @param {string} token
 */
export async function createPrescription(payload, token) {
  let response;
  try {
    response = await fetch(ENDPOINTS.PRESCRIPTIONS, {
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
        "Vous n'avez pas l'autorisation de créer une ordonnance pour ce patient.",
        403
      );
    }
    if (response.status === 404 || response.status === 405) {
      throw createServiceError(
        "L'endpoint backend de génération PDF (SCRUM-48) n'est pas encore activé sur le serveur. Vous pouvez néanmoins imprimer ou enregistrer cet aperçu au format PDF dès maintenant.",
        response.status,
        { isEndpointPending: true }
      );
    }
    const detail = await extractDetail(response);
    throw createServiceError(
      detail ||
        `Erreur lors de l'enregistrement du rapport/ordonnance (HTTP ${response.status}).`,
      response.status
    );
  }

  return response.json();
}

/**
 * Télécharge le fichier PDF généré côté serveur pour une ordonnance donnée.
 * @param {number | string} prescriptionId
 * @param {string} token
 * @param {string} [filename]
 */
export async function downloadPrescriptionPdf(
  prescriptionId,
  token,
  filename = `ordonnance-${prescriptionId}.pdf`
) {
  let response;
  try {
    response = await fetch(ENDPOINTS.PRESCRIPTION_PDF(prescriptionId), {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
  } catch {
    throw createServiceError(
      'Impossible de télécharger le PDF depuis le serveur.',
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
      detail || `Impossible de générer le PDF (HTTP ${response.status}).`,
      response.status
    );
  }

  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
