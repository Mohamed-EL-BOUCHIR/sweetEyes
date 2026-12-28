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
 * Liste les rapports et ordonnances accessibles (optionnellement filtrés par CIN).
 * Endpoint : GET /documents
 *
 * @param {string} token
 * @param {{ cin?: string, signal?: AbortSignal }} [options]
 * @returns {Promise<Array<object>>}
 */
export async function listMedicalDocuments(token, { cin = '', signal } = {}) {
  let response;
  try {
    response = await fetch(ENDPOINTS.DOCUMENTS_LIST(cin), {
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
      'Impossible de joindre le serveur backend pour charger les documents.',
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
      detail || `Impossible de charger les documents (HTTP ${response.status}).`,
      response.status
    );
  }

  return response.json();
}

/**
 * Récupère la vue complète d'un document médical (avec ou sans snapshot historique).
 * Endpoint : GET /documents/detail/{id}
 *
 * @param {number | string} documentId
 * @param {string} token
 * @param {AbortSignal} [signal]
 * @returns {Promise<object>}
 */
export async function getMedicalDocumentDetailView(documentId, token, signal) {
  let response;
  try {
    response = await fetch(ENDPOINTS.DOCUMENT_DETAIL_VIEW(documentId), {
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
    if (response.status === 404) {
      throw createServiceError('Document médical introuvable.', 404);
    }
    const detail = await extractDetail(response);
    throw createServiceError(
      detail || `Impossible de charger ce document (HTTP ${response.status}).`,
      response.status
    );
  }

  return response.json();
}

/**
 * Crée et enregistre un rapport médical ou une ordonnance via POST /documents (SCRUM-89).
 *
 * @param {object} payload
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

/**
 * Génère un aperçu PDF brouillon côté serveur via POST /documents/preview (SCRUM-90)
 * et l'ouvre dans un nouvel onglet (ou le télécharge si la fenêtre est bloquée).
 *
 * @param {object} payload
 * @param {string} token
 * @returns {Promise<void>}
 */
export async function previewMedicalDocumentPdf(payload, token) {
  let response;
  try {
    response = await fetch(ENDPOINTS.DOCUMENT_PREVIEW, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
  } catch {
    throw createServiceError(
      "Impossible de joindre le serveur backend pour générer l'aperçu PDF.",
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
        "Seul un compte médecin actif propriétaire de l'examen peut prévisualiser ce PDF.",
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
      throw createServiceError(
        "Cet examen doit d'abord être validé médicalement (US20) avant de générer un aperçu PDF.",
        409
      );
    }
    const detail = await extractDetail(response);
    throw createServiceError(
      detail ||
        `Impossible de générer l'aperçu PDF brouillon (HTTP ${response.status}).`,
      response.status
    );
  }

  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const popup = window.open(url, '_blank');
  if (popup) {
    popup.opener = null;
  } else {
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'sweeteyes-brouillon.pdf';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  }
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 60000);
}

/**
 * Télécharge le fichier PDF officiel d'un document enregistré via GET /documents/{id}/pdf (SCRUM-90).
 *
 * @param {number | string} documentId
 * @param {string} token
 * @param {string} [filename]
 * @returns {Promise<void>}
 */
export async function downloadMedicalDocumentPdf(
  documentId,
  token,
  filename = `sweeteyes-document-${documentId}.pdf`
) {
  let response;
  try {
    response = await fetch(ENDPOINTS.DOCUMENT_PDF(documentId), {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
  } catch {
    throw createServiceError(
      'Impossible de joindre le serveur backend pour télécharger le PDF.',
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
        "Vous n'avez pas l'autorisation de télécharger ce document PDF.",
        403
      );
    }
    if (response.status === 404) {
      throw createServiceError(
        'Document médical introuvable ou inaccessible.',
        404
      );
    }
    if (response.status === 409) {
      throw createServiceError(
        'Ce document a été annulé et ne peut plus être téléchargé.',
        409
      );
    }
    const detail = await extractDetail(response);
    throw createServiceError(
      detail ||
        `Impossible de télécharger le PDF officiel (HTTP ${response.status}).`,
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
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 10000);
}
