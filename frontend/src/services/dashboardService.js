import { ENDPOINTS } from '../config/api';

export async function getDashboardStats(token, signal) {
  if (!token) {
    throw new Error('Session médecin indisponible.');
  }

  const response = await fetch(ENDPOINTS.DASHBOARD_STATS, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
    },
    cache: 'no-store',
    signal,
  });

  if (response.status === 401) {
    throw new Error('Votre session a expiré.');
  }

  if (response.status === 403) {
    throw new Error('Accès au tableau de bord refusé.');
  }

  if (!response.ok) {
    throw new Error('Impossible de récupérer les statistiques.');
  }

  return response.json();
}
