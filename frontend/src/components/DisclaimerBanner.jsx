import { Link } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';
import { MODEL_INFO } from '../config/api';
import styles from './DisclaimerBanner.module.css';

export default function DisclaimerBanner({ showDetailsLink = true }) {
  return (
    <aside
      className={styles.banner}
      aria-label="Avertissement prototype académique et limites cliniques"
    >
      <AlertTriangle size={20} className={styles.icon} aria-hidden="true" />
      <div className={styles.body}>
        <p className={styles.title}>
          Prototype académique — Avertissement clinique et limites du modèle
        </p>
        <p className={styles.text}>
          Sweet Eyes est un prototype académique d&apos;aide au dépistage (modèle{' '}
          <strong>{MODEL_INFO.displayName}</strong>, {MODEL_INFO.version}) et
          n&apos;est <strong>pas un dispositif médical de diagnostic</strong>.
          Tout résultat est purement indicatif et doit être validé par un
          ophtalmologue. Ce modèle n&apos;évalue pas l&apos;œdème maculaire
          diabétique (OMD, nécessitant une OCT) et ses performances hors APTOS
          2019 peuvent varier.
          {showDetailsLink && (
            <>
              {' '}
              <Link to="/model" className={styles.link}>
                Consulter la source et les limites détaillées
              </Link>
            </>
          )}
        </p>
      </div>
    </aside>
  );
}
