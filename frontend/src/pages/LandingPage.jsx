import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Cpu,
  LayoutDashboard,
  UserCheck,
  Users,
} from 'lucide-react';
import DisclaimerBanner from '../components/DisclaimerBanner';
import { DR_GRADES } from '../constants/drGrades';
import { useAuth } from '../hooks/useAuth';
import { useLanguage } from '../hooks/useLanguage';
import styles from './LandingPage.module.css';

export default function LandingPage() {
  const { isAuthenticated, doctor } = useAuth();
  const { t, getLocalizedGrade } = useLanguage();

  useEffect(() => {
    document.title = t('landing.pageTitle');
  }, [t]);

  const steps = [
    { num: '01', title: t('landing.step1Title'), body: t('landing.step1Body') },
    { num: '02', title: t('landing.step2Title'), body: t('landing.step2Body') },
    { num: '03', title: t('landing.step3Title'), body: t('landing.step3Body') },
    { num: '04', title: t('landing.step4Title'), body: t('landing.step4Body') },
  ];

  return (
    <div className={styles.page}>
      <section className={styles.hero} aria-labelledby="hero-heading">
        <div className={styles.heroContent}>
          <div className={styles.pillRow}>
            <span className={styles.eyebrow}>{t('landing.eyebrow')}</span>
            {isAuthenticated && (
              <span className={styles.sessionChip}>
                <UserCheck size={14} aria-hidden="true" />
                <span>
                  {t('landing.signedInAs', {
                    name: doctor?.full_name || doctor?.email || '',
                  })}
                </span>
              </span>
            )}
          </div>

          <h1 id="hero-heading" className={styles.heroTitle}>
            {t('landing.heroTitle')}
          </h1>

          <p className={styles.heroLead}>{t('landing.heroLead')}</p>

          <div className={styles.actions}>
            <Link
              to={isAuthenticated ? '/analyze' : '/login'}
              className={styles.ctaButton}
            >
              <span>
                {isAuthenticated ? t('landing.ctaStart') : t('landing.ctaLogin')}
              </span>
              <ArrowRight size={18} className="rtl-flip" aria-hidden="true" />
            </Link>

            {isAuthenticated ? (
              <Link
                to={doctor?.role === 'doctor' ? '/dashboard' : '/history'}
                className={styles.secondaryButton}
              >
                {doctor?.role === 'doctor' ? (
                  <>
                    <LayoutDashboard size={17} aria-hidden="true" />
                    <span>{t('landing.ctaSecondaryDashboard')}</span>
                  </>
                ) : (
                  <>
                    <Users size={17} aria-hidden="true" />
                    <span>{t('landing.ctaSecondaryHistory')}</span>
                  </>
                )}
              </Link>
            ) : (
              <Link to="/model" className={styles.secondaryButton}>
                <Cpu size={17} aria-hidden="true" />
                <span>{t('landing.ctaSecondaryModel')}</span>
              </Link>
            )}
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
                  <span className={styles.gradeNum}>{item.grade}</span>
                  <div className={styles.gradeText}>
                    <strong>{item.label}</strong>
                    <span>{item.shortLabel}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        </aside>
      </section>

      <section className={styles.stepsSection} aria-labelledby="how-to-heading">
        <h2 id="how-to-heading" className={styles.sectionTitle}>
          {t('landing.howTitle')}
        </h2>
        <ol className={styles.stepsGrid}>
          {steps.map((step) => (
            <li key={step.num} className={styles.stepCard}>
              <span className={styles.stepIndex}>{step.num}</span>
              <strong className={styles.stepCardTitle}>{step.title}</strong>
              <p className={styles.stepCardBody}>{step.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <DisclaimerBanner />
    </div>
  );
}
