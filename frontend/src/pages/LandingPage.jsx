import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import DisclaimerBanner from '../components/DisclaimerBanner';
import { MODEL_INFO } from '../config/api';
import { DR_GRADES } from '../constants/drGrades';
import { useAuth } from '../hooks/useAuth';
import styles from './LandingPage.module.css';

export default function LandingPage() {
  const { isAuthenticated } = useAuth();

  useEffect(() => {
    document.title = 'Présentation | Sweet Eyes';
  }, []);

  return (
    <div className={styles.page}>
      <section className={styles.hero} aria-labelledby="hero-heading">
        <div className={styles.heroContent}>
          <span className={styles.eyebrow}>Triage de dépistage rétinien</span>

          <h1 id="hero-heading" className={styles.heroTitle}>
            Évaluation de la rétinopathie diabétique avec Sweet Eyes
          </h1>

          <p className={styles.heroLead}>
            Sweet Eyes aide les cliniciens à prioriser la file de relecture en
            préparant les photographies du fond d&apos;œil et en estimant le
            stade ICDRSS (0 à 4) grâce à un modèle{' '}
            <strong>{MODEL_INFO.name}</strong> entraîné par apprentissage par
            transfert en deux phases.
          </p>

          <div className={styles.actions}>
            <Link
              to={isAuthenticated ? '/analyze' : '/login'}
              className={styles.ctaButton}
            >
              {isAuthenticated ? 'Commencer' : 'Connexion'}
              <ArrowRight size={18} aria-hidden="true" />
            </Link>
          </div>
        </div>

        <aside className={styles.scalePanel} aria-labelledby="scale-heading">
          <h2 id="scale-heading" className={styles.scaleTitle}>
            Échelle ICDRSS (5 classes)
          </h2>
          <ul className={styles.gradeList}>
            {Object.values(DR_GRADES).map((item) => (
              <li key={item.grade} className={styles.gradeItem}>
                <span
                  className={`${styles.gradeDot} ${styles[`dot${item.grade}`]}`}
                  aria-hidden="true"
                />
                <span className={styles.gradeNum}>S{item.grade}</span>
                <span>
                  <strong>{item.label}</strong> ({item.fullTitle.split(' : ')[1]})
                </span>
              </li>
            ))}
          </ul>
        </aside>
      </section>

      <div className={styles.editorialGrid}>
        <section className={styles.section} aria-labelledby="how-to-heading">
          <h2 id="how-to-heading" className={styles.sectionTitle}>
            Fonctionnement du triage
          </h2>
          <p className={styles.sectionIntro}>
            La rétinopathie diabétique est une complication microvasculaire du
            diabète. Ce système signale les dossiers selon l&apos;urgence
            d&apos;orientation et le délai de suivi, toujours sous contrôle
            médical.
          </p>
          <ol className={styles.stepList}>
            <li className={styles.stepItem}>
              <span className={styles.stepIndex}>01</span>
              <span className={styles.stepBody}>
                <strong>Importer une image :</strong> Sélectionnez une
                photographie rétinienne (JPEG, PNG ou WebP) depuis votre poste.
              </span>
            </li>
            <li className={styles.stepItem}>
              <span className={styles.stepIndex}>02</span>
              <span className={styles.stepBody}>
                <strong>Recadrer en 224 x 224 et orienter :</strong> Ajustez la
                zone d&apos;intérêt avec marge noire ou blanche et pivotez par
                pas de 90 degrés.
              </span>
            </li>
            <li className={styles.stepItem}>
              <span className={styles.stepIndex}>03</span>
              <span className={styles.stepBody}>
                <strong>Lancer le triage :</strong> Soumettez l&apos;image
                préparée pour consulter le stade ICDRSS prédit (0 à 4) et le
                score de confiance.
              </span>
            </li>
          </ol>
        </section>

        <section className={styles.section} aria-labelledby="model-info-heading">
          <h2 id="model-info-heading" className={styles.sectionTitle}>
            Spécifications et validation
          </h2>
          <p className={styles.sectionIntro}>
            Modèle Phase 2 sélectionné pour son rappel élevé sur le stade 3
            sévère ({MODEL_INFO.metrics.grade3Recall} contre 0.586 en Phase 1) :
          </p>
          <table className={styles.specTable}>
            <caption className="visually-hidden">
              Spécifications du modèle EfficientNetB0 fine-tuned
            </caption>
            <tbody>
              <tr>
                <th scope="row">Architecture</th>
                <td>{MODEL_INFO.architecture}</td>
              </tr>
              <tr>
                <th scope="row">Entrée</th>
                <td>{MODEL_INFO.inputShape}</td>
              </tr>
              <tr>
                <th scope="row">Entraînement</th>
                <td>{MODEL_INFO.training}</td>
              </tr>
              <tr>
                <th scope="row">Données</th>
                <td>{MODEL_INFO.dataset}</td>
              </tr>
              <tr>
                <th scope="row">Validation (QWK)</th>
                <td>
                  QWK {MODEL_INFO.metrics.qwk} | Rappel S0 :{' '}
                  {MODEL_INFO.metrics.grade0Recall}, S3 :{' '}
                  {MODEL_INFO.metrics.grade3Recall}, S4 :{' '}
                  {MODEL_INFO.metrics.grade4Recall}
                </td>
              </tr>
            </tbody>
          </table>
        </section>
      </div>

      <DisclaimerBanner />
    </div>
  );
}
