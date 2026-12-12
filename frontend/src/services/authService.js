import { ENDPOINTS } from '../config/api';

const TOKEN_STORAGE_KEY = 'sweeteyes_auth_token';

export function getStoredToken() {
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token) {
  try {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } catch {
    // Ignore storage errors (private mode / quota)
  }
}

export function clearStoredToken() {
  try {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

function createHttpError(message, status) {
  const err = new Error(message);
  err.status = status;
  return err;
}

async function parseErrorDetail(response) {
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
 * Authentifie un médecin auprès de POST /auth/login.
 * @param {string} email
 * @param {string} password
 * @returns {Promise<{ access_token: string, token_type: string, expires_at: string, doctor: object }>}
 */
export async function loginDoctor(email, password) {
  let response;
  try {
    response = await fetch(ENDPOINTS.AUTH_LOGIN, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: email.trim(),
        password,
      }),
    });
  } catch {
    throw createHttpError(
      `Impossible de joindre le service d'authentification (${ENDPOINTS.AUTH_LOGIN}). Vérifiez que le backend FastAPI est démarré.`,
      0
    );
  }

  if (!response.ok) {
    if (response.status === 401) {
      throw createHttpError(
        'Identifiants incorrects. Vérifiez votre adresse e-mail et votre mot de passe.',
        401
      );
    }
    if (response.status === 403) {
      throw createHttpError(
        'Ce compte médecin est actuellement inactif. Contactez un administrateur.',
        403
      );
    }
    if (response.status === 422) {
      throw createHttpError(
        "Format d'adresse e-mail ou de mot de passe invalide.",
        422
      );
    }
    const detail = await parseErrorDetail(response);
    throw createHttpError(
      detail || `Erreur d'authentification (HTTP ${response.status}).`,
      response.status
    );
  }

  return response.json();
}

/**
 * Récupère le profil du médecin connecté via GET /auth/me.
 * @param {string} token
 * @returns {Promise<object>}
 */
export async function fetchCurrentDoctor(token) {
  let response;
  try {
    response = await fetch(ENDPOINTS.AUTH_ME, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
  } catch {
    throw createHttpError(
      'Impossible de vérifier la session auprès du serveur.',
      0
    );
  }

  if (!response.ok) {
    const detail = await parseErrorDetail(response);
    throw createHttpError(
      detail || 'Session expirée ou invalide.',
      response.status
    );
  }

  return response.json();
}

/**
 * Révoque la session courante auprès de POST /auth/logout.
 * Ne lève pas d'erreur bloquante si le serveur ou la session est déjà expirée.
 * @param {string | null} token
 */
export async function logoutDoctor(token) {
  if (!token) {
    return;
  }
  try {
    await fetch(ENDPOINTS.AUTH_LOGOUT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
  } catch {
    // Nettoyage local assuré même si le serveur est injoignable
  }
}
