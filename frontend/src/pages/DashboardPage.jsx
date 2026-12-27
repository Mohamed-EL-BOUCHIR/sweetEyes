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
import { getDashboardStats } from '../services/dashboardService';

import styles from './DashboardPage.module.css';

const GRADE_LABELS = [
  'Absence de RD',
  'RDNP légère',
  'RDNP modérée',
  'RDNP sévère',
  'RD proliférante',
];

const GRADE_COLORS = [
  '#16a34a',
  '#65a30d',
  '#d97706',
  '#ea580c',
  '#dc2626',
];

function StatCard({ label, value, icon: Icon, color }) {
  return (
    <article className={styles.statCard}>
      <div
        className={styles.statIcon}
        style={{ color }}
      >
        <Icon size={23} aria-hidden="true" />
      </div>

      <span className={styles.statLabel}>{label}</span>

      <strong className={styles.statValue}>
        {value.toLocaleString('fr-FR')}
      </strong>
    </article>
  );
}

function DashboardContent({ token }) {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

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
          setError(
            err.message || 'Une erreur est survenue.'
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [token, refreshKey]);

  return (
    <section className={styles.page}>
      <header className={styles.pageHeader}>
        <div>
          <h1>Tableau de bord</h1>

          <p>
            Vue d'ensemble des analyses enregistrées
            sur votre compte.
          </p>
        </div>

        <div className={styles.actions}>
          <button
            type="button"
            className={styles.refreshButton}
            disabled={loading}
            onClick={() => setRefreshKey((previous) => previous + 1)}
          >
            <RefreshCw size={17} aria-hidden="true" />
            Actualiser
          </button>

          <Link to="/analyze" className={styles.primaryButton}>
            <Plus size={18} aria-hidden="true" />
            Nouvelle analyse
          </Link>
        </div>
      </header>

      {loading && (
        <div className={styles.state} role="status">
          Chargement des statistiques...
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
              label="Analyses enregistrées"
              value={stats.total_analyses}
              icon={ClipboardList}
              color="#0f766e"
            />

            <StatCard
              label="Analyses validées"
              value={stats.validated_analyses}
              icon={CheckCircle2}
              color="#16a34a"
            />

            <StatCard
              label="En attente de validation"
              value={stats.pending_analyses}
              icon={Clock3}
              color="#d97706"
            />
          </div>

          <section className={styles.chartCard}>
            <div className={styles.chartHeader}>
              <BarChart3 size={23} aria-hidden="true" />
              <h2>Distribution des stades prédits</h2>
            </div>

            {stats.total_analyses === 0 && (
              <div className={styles.emptyState}>
                Aucune analyse enregistrée pour le moment.
                Lancez une première analyse pour consulter
                vos statistiques.
              </div>
            )}

            <ul className={styles.chartList}>
              {stats.grade_distribution.map(({ grade, count }) => {
                const percentage =
                  stats.total_analyses > 0
                    ? (count / stats.total_analyses) * 100
                    : 0;

                return (
                  <li key={grade} className={styles.chartRow}>
                    <div className={styles.gradeLabel}>
                      <strong>Stade {grade}</strong>
                      <span>{GRADE_LABELS[grade]}</span>
                    </div>

                    <div
                      className={styles.barTrack}
                      aria-hidden="true"
                    >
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
            Ces statistiques représentent les résultats
            des prédictions du modèle IA pour les analyses
            enregistrées sur votre compte. Elles ne
            constituent pas une mesure de prévalence médicale.
          </aside>
        </>
      )}
    </section>
  );
}

export default function DashboardPage() {
  const { doctor, token } = useAuth();

  if (doctor?.role !== 'doctor') {
    return (
      <div className={styles.state} role="alert">
        Ce tableau de bord est réservé aux médecins.
      </div>
    );
  }

  return (
    <DashboardContent
      key={doctor.id}
      token={token}
    />
  );
}
