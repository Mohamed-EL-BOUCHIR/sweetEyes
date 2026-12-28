import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Clock3,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useLanguage } from '../hooks/useLanguage';
import { getDashboardStats } from '../services/dashboardService';
import styles from './DashboardPage.module.css';

const GRADE_COLORS = [
  '#16a34a',
  '#65a30d',
  '#d97706',
  '#ea580c',
  '#dc2626',
];

function StatCard({ label, value, icon, color, locale }) {
  return (
    <article className={styles.statCard}>
      <div className={styles.statIcon} style={{ color }}>
        {icon}
      </div>

      <span className={styles.statLabel}>{label}</span>

      <strong className={styles.statValue}>
        {value.toLocaleString(locale)}
      </strong>
    </article>
  );
}

function DashboardContent({ token }) {
  const { t, locale, getLocalizedGrade } = useLanguage();
  const [stats, setStats] = useState(null);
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

    getDashboardStats(token, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setStats(data);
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
    <section className={styles.page}>
      <header className={styles.pageHeader}>
        <div>
          <h1>{t('dashboard.title')}</h1>
          <p>{t('dashboard.subtitle')}</p>
        </div>

        <div className={styles.actions}>
          <button
            type="button"
            className={styles.refreshButton}
            disabled={loading}
            onClick={() => setRefreshKey((previous) => previous + 1)}
          >
            <RefreshCw size={17} aria-hidden="true" />
            {t('dashboard.refresh')}
          </button>

          <Link to="/analyze" className={styles.primaryButton}>
            <Plus size={18} aria-hidden="true" />
            {t('dashboard.newAnalysis')}
          </Link>
        </div>
      </header>

      {loading && (
        <div className={styles.state} role="status">
          {t('dashboard.loading')}
        </div>
      )}

      {!loading && error && (
        <div className={styles.error} role="alert">
          {error}
        </div>
      )}

      {!loading && !error && stats && (
        <>
          <div className={styles.statsGrid}>
            <StatCard
              label={t('dashboard.totalAnalyses')}
              value={stats.total_analyses}
              icon={<ClipboardList size={23} aria-hidden="true" />}
              color="#0f766e"
              locale={locale}
            />

            <StatCard
              label={t('dashboard.validatedAnalyses')}
              value={stats.validated_analyses}
              icon={<CheckCircle2 size={23} aria-hidden="true" />}
              color="#16a34a"
              locale={locale}
            />

            <StatCard
              label={t('dashboard.pendingAnalyses')}
              value={stats.pending_analyses}
              icon={<Clock3 size={23} aria-hidden="true" />}
              color="#d97706"
              locale={locale}
            />
          </div>

          <section className={styles.chartCard}>
            <div className={styles.chartHeader}>
              <BarChart3 size={23} aria-hidden="true" />
              <h2>{t('dashboard.chartTitle')}</h2>
            </div>

            {stats.total_analyses === 0 && (
              <div className={styles.emptyState}>
                {t('dashboard.emptyState')}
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
                      <strong>{t('common.stage', { grade })}</strong>
                      <span>{gradeInfo?.shortLabel || gradeInfo?.label}</span>
                    </div>

                    <div className={styles.barTrack} aria-hidden="true">
                      <div
                        className={styles.barFill}
                        style={{
                          width: `${percentage}%`,
                          backgroundColor: GRADE_COLORS[grade],
                        }}
                      />
                    </div>

                    <div className={styles.chartValue}>
                      <strong>{count}</strong>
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
    </section>
  );
}

export default function DashboardPage() {
  const { doctor, token } = useAuth();
  const { t } = useLanguage();

  if (doctor?.role !== 'doctor') {
    return (
      <div className={styles.state} role="alert">
        {t('dashboard.doctorsOnly')}
      </div>
    );
  }

  return <DashboardContent key={doctor.id} token={token} />;
}
