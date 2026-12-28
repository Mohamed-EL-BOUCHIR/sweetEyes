import { Link } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';
import { MODEL_INFO } from '../config/api';
import { useLanguage } from '../hooks/useLanguage';
import styles from './DisclaimerBanner.module.css';

export default function DisclaimerBanner({ showDetailsLink = true }) {
  const { t } = useLanguage();

  return (
    <aside
      className={styles.banner}
      aria-label={t('disclaimer.ariaLabel')}
    >
      <AlertTriangle size={20} className={styles.icon} aria-hidden="true" />
      <div className={styles.body}>
        <p className={styles.title}>{t('disclaimer.title')}</p>
        <p className={styles.text}>
          {t('disclaimer.bodyBefore')}{' '}
          <strong>{MODEL_INFO.displayName}</strong>, {MODEL_INFO.version}
          {t('disclaimer.bodyMid')}{' '}
          <strong>{t('disclaimer.bodyStrong')}</strong>
          {t('disclaimer.bodyAfter')}
          {showDetailsLink && (
            <>
              {' '}
              <Link to="/model" className={styles.link}>
                {t('disclaimer.detailsLink')}
              </Link>
            </>
          )}
        </p>
      </div>
    </aside>
  );
}
