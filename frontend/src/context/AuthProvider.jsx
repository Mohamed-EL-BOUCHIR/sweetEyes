import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  clearStoredToken,
  fetchCurrentDoctor,
  getStoredToken,
  loginDoctor,
  logoutDoctor,
  setStoredToken,
} from '../services/authService';
import { AuthContext } from './authContextObject';

export default function AuthProvider({ children }) {
  const [token, setToken] = useState(() => getStoredToken());
  const [doctor, setDoctor] = useState(null);
  const [isInitializing, setIsInitializing] = useState(() => Boolean(getStoredToken()));
  const [sessionNotice, setSessionNotice] = useState('');

  useEffect(() => {
    let cancelled = false;
    const savedToken = getStoredToken();

    if (!savedToken) {
      setIsInitializing(false);
      return () => {
        cancelled = true;
      };
    }

    fetchCurrentDoctor(savedToken)
      .then((profile) => {
        if (!cancelled) {
          setToken(savedToken);
          setDoctor(profile);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          clearStoredToken();
          setToken(null);
          setDoctor(null);
          if (err?.status === 401) {
            setSessionNotice('Votre session a expiré. Veuillez vous reconnecter.');
          }
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsInitializing(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (email, password) => {
    const data = await loginDoctor(email, password);
    setStoredToken(data.access_token);
    setToken(data.access_token);
    setDoctor(data.doctor);
    setSessionNotice('');
    return data.doctor;
  }, []);

  const logout = useCallback(async () => {
    const currentToken = token || getStoredToken();
    clearStoredToken();
    setToken(null);
    setDoctor(null);
    setSessionNotice('');
    await logoutDoctor(currentToken);
  }, [token]);

  const handleSessionExpired = useCallback(
    (message = 'Votre session a expiré. Veuillez vous reconnecter.') => {
      clearStoredToken();
      setToken(null);
      setDoctor(null);
      setSessionNotice(message);
    },
    []
  );

  const clearSessionNotice = useCallback(() => {
    setSessionNotice('');
  }, []);

  const value = useMemo(
    () => ({
      token,
      doctor,
      isAuthenticated: Boolean(token && doctor),
      isInitializing,
      sessionNotice,
      login,
      logout,
      handleSessionExpired,
      clearSessionNotice,
    }),
    [
      token,
      doctor,
      isInitializing,
      sessionNotice,
      login,
      logout,
      handleSessionExpired,
      clearSessionNotice,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
