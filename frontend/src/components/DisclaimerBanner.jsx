import { Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useLanguage } from '../hooks/useLanguage';
import styles from './DisclaimerBanner.module.css';

export default function DisclaimerBanner({ showDetailsLink = true }) {
  const { t } = useLanguage();

  return (
    <aside className={styles.banner} aria-label={t('disclaimer.ariaLabel')}>
      <ShieldAlert size={16} className={styles.icon} aria-hidden="true" />
      <p className={styles.text}>
        <span>{t('disclaimer.compactText')}</span>
        {showDetailsLink && (
          <>
            {' '}
            <Link to="/model" className={styles.link}>
              {t('disclaimer.detailsLink')}
            </Link>
          </>
        )}
      </p>
    </aside>
  );
}
