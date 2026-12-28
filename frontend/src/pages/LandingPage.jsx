import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import DisclaimerBanner from '../components/DisclaimerBanner';
import { MODEL_INFO } from '../config/api';
import { DR_GRADES } from '../constants/drGrades';
import { useAuth } from '../hooks/useAuth';
import { useLanguage } from '../hooks/useLanguage';
import styles from './LandingPage.module.css';

export default function LandingPage() {
  const { isAuthenticated } = useAuth();
  const { t, getLocalizedGrade } = useLanguage();

  useEffect(() => {
    document.title = t('landing.pageTitle');
  }, [t]);

  return (
    <div className={styles.page}>
      <section className={styles.hero} aria-labelledby="hero-heading">
        <div className={styles.heroContent}>
          <span className={styles.eyebrow}>{t('landing.eyebrow')}</span>

          <h1 id="hero-heading" className={styles.heroTitle}>
            {t('landing.heroTitle')}
          </h1>

          <p className={styles.heroLead}>
            {t('landing.heroLeadBefore')}{' '}
            <strong>{MODEL_INFO.name}</strong> {t('landing.heroLeadAfter')}
          </p>

          <div className={styles.actions}>
            <Link
              to={isAuthenticated ? '/analyze' : '/login'}
              className={styles.ctaButton}
            >
              {isAuthenticated ? t('landing.ctaStart') : t('landing.ctaLogin')}
              <ArrowRight size={18} aria-hidden="true" />
            </Link>
          </div>
        </div>

        <aside className={styles.scalePanel} aria-labelledby="scale-heading">
          <h2 id="scale-heading" className={styles.scaleTitle}>
            {t('landing.scaleTitle')}
          </h2>
          <ul className={styles.gradeList}>
            {Object.values(DR_GRADES).map((baseItem) => {
              const item = getLocalizedGrade(baseItem.grade) || baseItem;
              return (
                <li key={item.grade} className={styles.gradeItem}>
                  <span
                    className={`${styles.gradeDot} ${styles[`dot${item.grade}`]}`}
                    aria-hidden="true"
                  />
                  <span className={styles.gradeNum}>S{item.grade}</span>
                  <span>
                    <strong>{item.label}</strong> ({item.shortLabel || item.fullTitle})
                  </span>
                </li>
              );
            })}
          </ul>
        </aside>
      </section>

      <div className={styles.editorialGrid}>
        <section className={styles.section} aria-labelledby="how-to-heading">
          <h2 id="how-to-heading" className={styles.sectionTitle}>
            {t('landing.howTitle')}
          </h2>
          <p className={styles.sectionIntro}>{t('landing.howIntro')}</p>
          <ol className={styles.stepList}>
            <li className={styles.stepItem}>
              <span className={styles.stepIndex}>01</span>
              <span className={styles.stepBody}>
                <strong>{t('landing.step1Title')}</strong>{' '}
                {t('landing.step1Body')}
              </span>
            </li>
            <li className={styles.stepItem}>
              <span className={styles.stepIndex}>02</span>
              <span className={styles.stepBody}>
                <strong>{t('landing.step2Title')}</strong>{' '}
                {t('landing.step2Body')}
              </span>
            </li>
            <li className={styles.stepItem}>
              <span className={styles.stepIndex}>03</span>
              <span className={styles.stepBody}>
                <strong>{t('landing.step3Title')}</strong>{' '}
                {t('landing.step3Body')}
              </span>
            </li>
          </ol>
        </section>

        <section className={styles.section} aria-labelledby="model-info-heading">
          <h2 id="model-info-heading" className={styles.sectionTitle}>
            {t('landing.specsTitle')}
          </h2>
          <p className={styles.sectionIntro}>
            {t('landing.specsIntro', { recall: MODEL_INFO.metrics.grade3Recall })}
          </p>
          <table className={styles.specTable}>
            <caption className="visually-hidden">
              {t('landing.specCaption')}
            </caption>
            <tbody>
              <tr>
                <th scope="row">{t('landing.specArchitecture')}</th>
                <td>{MODEL_INFO.architecture}</td>
              </tr>
              <tr>
                <th scope="row">{t('landing.specInput')}</th>
                <td>{MODEL_INFO.inputShape}</td>
              </tr>
              <tr>
                <th scope="row">{t('landing.specTraining')}</th>
                <td>{MODEL_INFO.training}</td>
              </tr>
              <tr>
                <th scope="row">{t('landing.specDataset')}</th>
                <td>{MODEL_INFO.dataset}</td>
              </tr>
              <tr>
                <th scope="row">{t('landing.specValidation')}</th>
                <td>
                  {t('landing.specValidationValue', {
                    qwk: MODEL_INFO.metrics.qwk,
                    r0: MODEL_INFO.metrics.grade0Recall,
                    r3: MODEL_INFO.metrics.grade3Recall,
                    r4: MODEL_INFO.metrics.grade4Recall,
                  })}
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
