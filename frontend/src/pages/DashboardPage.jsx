import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  ClipboardList,
  FileText,
  FolderSearch,
  Microscope,
  Plus,
  RefreshCw,
  Users,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useLanguage } from '../hooks/useLanguage';
import { getDashboardStats } from '../services/dashboardService';
import { listPatients } from '../services/patientService';
import { listMedicalDocuments } from '../services/prescriptionService';
import styles from './DashboardPage.module.css';

const GRADE_BAR_CLASSES = [
  styles.barGrade0,
  styles.barGrade1,
  styles.barGrade2,
  styles.barGrade3,
  styles.barGrade4,
];

const GRADE_DOT_CLASSES = [
  styles.dotGrade0,
  styles.dotGrade1,
  styles.dotGrade2,
  styles.dotGrade3,
  styles.dotGrade4,
];

function StatCard({ label, value, icon, locale }) {
  return (
    <article className={styles.statCard}>
      <div className={styles.statTop}>
        <span className={styles.statLabel}>{label}</span>
        <span className={styles.statIcon} aria-hidden="true">
          {icon}
        </span>
      </div>

      <strong className={styles.statValue}>
        {value.toLocaleString(locale)}
      </strong>
    </article>
  );
}

function DashboardContent({ token, doctorName }) {
  const { t, locale, getLocalizedGrade } = useLanguage();
  const [stats, setStats] = useState(null);
  const [patientCount, setPatientCount] = useState(0);
  const [documentCount, setDocumentCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    document.title = t('dashboard.pageTitle');
  }, [t]);

  useEffect(() => {
    const controller = new AbortController();

    setLoading(true);
    setError('');

    Promise.all([
      getDashboardStats(token, controller.signal),
      listPatients(token, controller.signal).catch(() => []),
      listMedicalDocuments(token).catch(() => []),
    ])
      .then(([data, patients, documents]) => {
        if (!controller.signal.aborted) {
          setStats(data);
          setPatientCount(Array.isArray(patients) ? patients.length : 0);
          setDocumentCount(Array.isArray(documents) ? documents.length : 0);
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setStats(null);
          setError(err.message || t('dashboard.genericError'));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [token, refreshKey, t]);

  return (
    <div className={styles.page}>
      <header className={styles.pageHeader}>
        <div className={styles.headerText}>
          <h1 className={styles.title}>
            {doctorName
              ? t('dashboard.greeting', { name: doctorName })
              : t('dashboard.title')}
          </h1>
          <p className={styles.subtitle}>{t('dashboard.subtitle')}</p>
        </div>

        <div className={styles.actions}>
          <button
            type="button"
            className={styles.refreshButton}
            disabled={loading}
            onClick={() => setRefreshKey((previous) => previous + 1)}
          >
            <RefreshCw
              size={16}
              className={loading ? styles.spinning : ''}
              aria-hidden="true"
            />
            <span>{t('dashboard.refresh')}</span>
          </button>

          <Link to="/analyze" className={styles.primaryButton}>
            <Plus size={17} aria-hidden="true" />
            <span>{t('dashboard.newAnalysis')}</span>
          </Link>
        </div>
      </header>

      <section
        className={styles.shortcutsSection}
        aria-labelledby="dashboard-shortcuts-heading"
      >
        <h2 id="dashboard-shortcuts-heading" className={styles.sectionHeading}>
          {t('dashboard.quickActionsTitle')}
        </h2>
        <div className={styles.shortcutsGrid}>
          <Link to="/analyze" className={styles.shortcutCard}>
            <span className={styles.shortcutIcon} aria-hidden="true">
              <Microscope size={20} />
            </span>
            <div className={styles.shortcutBody}>
              <strong className={styles.shortcutTitle}>
                {t('dashboard.actionAnalyzeTitle')}
              </strong>
              <span className={styles.shortcutDesc}>
                {t('dashboard.actionAnalyzeDesc')}
              </span>
            </div>
            <ArrowRight
              size={17}
              className={`${styles.shortcutArrow} rtl-flip`}
              aria-hidden="true"
            />
          </Link>

          <Link to="/history" className={styles.shortcutCard}>
            <span className={styles.shortcutIcon} aria-hidden="true">
              <FolderSearch size={20} />
            </span>
            <div className={styles.shortcutBody}>
              <strong className={styles.shortcutTitle}>
                {t('dashboard.actionHistoryTitle')}
              </strong>
              <span className={styles.shortcutDesc}>
                {t('dashboard.actionHistoryDesc')}
              </span>
            </div>
            <ArrowRight
              size={17}
              className={`${styles.shortcutArrow} rtl-flip`}
              aria-hidden="true"
            />
          </Link>

        </div>
      </section>

      {loading && (
        <div className={styles.skeletonWrap} role="status" aria-live="polite">
          <span className="visually-hidden">{t('dashboard.loading')}</span>
          <div className={styles.statsGrid} aria-hidden="true">
            <div className={styles.skeletonCard} />
            <div className={styles.skeletonCard} />
            <div className={styles.skeletonCard} />
          </div>
          <div className={styles.skeletonChart} aria-hidden="true" />
        </div>
      )}

      {!loading && error && (
        <div className={styles.errorBox} role="alert">
          <AlertCircle size={19} className={styles.errorIcon} aria-hidden="true" />
          <span className={styles.errorText}>{error}</span>
          <button
            type="button"
            className={styles.retryButton}
            onClick={() => setRefreshKey((previous) => previous + 1)}
          >
            <RefreshCw size={15} aria-hidden="true" />
            <span>{t('dashboard.retry')}</span>
          </button>
        </div>
      )}

      {!loading && !error && stats && (
        <>
          <div className={styles.statsGrid}>
            <StatCard
              label={t('dashboard.totalAnalyses')}
              value={stats.total_analyses}
              icon={<ClipboardList size={18} aria-hidden="true" />}
              locale={locale}
            />

            <StatCard
              label={t('dashboard.totalPatients')}
              value={patientCount}
              icon={<Users size={18} aria-hidden="true" />}
              locale={locale}
            />

            <StatCard
              label={t('dashboard.totalReportsRx')}
              value={documentCount}
              icon={<FileText size={18} aria-hidden="true" />}
              locale={locale}
            />
          </div>

          <section
            className={styles.chartCard}
            aria-labelledby="grade-distribution-heading"
          >
            <div className={styles.chartHeader}>
              <BarChart3 size={20} aria-hidden="true" />
              <h2 id="grade-distribution-heading">{t('dashboard.chartTitle')}</h2>
            </div>

            {stats.total_analyses === 0 && (
              <div className={styles.emptyState}>
                <p>{t('dashboard.emptyState')}</p>
                <Link to="/analyze" className={styles.primaryButton}>
                  <Microscope size={16} aria-hidden="true" />
                  <span>{t('dashboard.ctaFirstAnalysis')}</span>
                </Link>
              </div>
            )}

            <ul className={styles.chartList}>
              {stats.grade_distribution.map(({ grade, count }) => {
                const percentage =
                  stats.total_analyses > 0
                    ? (count / stats.total_analyses) * 100
                    : 0;
                const gradeInfo = getLocalizedGrade(grade);

                return (
                  <li key={grade} className={styles.chartRow}>
                    <div className={styles.gradeLabel}>
                      <span className={styles.gradeStageRow}>
                        <span
                          className={`${styles.gradeDot} ${
                            GRADE_DOT_CLASSES[grade] || ''
                          }`}
                          aria-hidden="true"
                        />
                        <strong>{t('common.stage', { grade })}</strong>
                      </span>
                      <span className={styles.gradeSubLabel}>
                        {gradeInfo?.shortLabel || gradeInfo?.label}
                      </span>
                    </div>

                    <div
                      className={styles.barTrack}
                      role="progressbar"
                      aria-label={`${t('common.stage', { grade })} (${
                        gradeInfo?.label || ''
                      })`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Math.round(percentage)}
                    >
                      <div
                        className={`${styles.barFill} ${
                          GRADE_BAR_CLASSES[grade] || ''
                        }`}
                        style={{ inlineSize: `${percentage}%` }}
                      />
                    </div>

                    <div className={styles.chartValue}>
                      <strong>{count.toLocaleString(locale)}</strong>
                      <span>{percentage.toFixed(1)} %</span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          <aside className={styles.disclaimer}>
            {t('dashboard.disclaimer')}
          </aside>
        </>
      )}
    </div>
  );
}

export default function DashboardPage() {
  const { doctor, token } = useAuth();
  const { t } = useLanguage();

  if (doctor?.role !== 'doctor') {
    return (
      <div className={styles.restrictedBox} role="alert">
        <AlertCircle size={18} aria-hidden="true" />
        <span>{t('dashboard.doctorsOnly')}</span>
      </div>
    );
  }

  return (
    <DashboardContent
      key={doctor.id}
      token={token}
      doctorName={doctor.full_name}
    />
  );
}
