import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useLanguage } from '../hooks/useLanguage';
import styles from './ProtectedRoute.module.css';

export default function ProtectedRoute({ children }) {
  const { isAuthenticated, isInitializing } = useAuth();
  const { t } = useLanguage();
  const location = useLocation();

  if (isInitializing) {
    return (
      <div className={styles.loadingState} role="status" aria-live="polite">
        <span className={styles.spinner} aria-hidden="true" />
        <span>{t('common.checkingSession')}</span>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return children;
}
