import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Calendar,
  ChevronRight,
  FileText,
  Pill,
  Plus,
  Search,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useLanguage } from '../hooks/useLanguage';
import { listMedicalDocuments } from '../services/prescriptionService';
import base from './PatientHistoryPage.module.css';
import rows from './PatientDetailPage.module.css';
import styles from './ReportsListPage.module.css';

const SEVERITY_BADGE_CLASS = {
  none: rows.badgeNone,
  low: rows.badgeLow,
  moderate: rows.badgeModerate,
  high: rows.badgeHigh,
  critical: rows.badgeCritical,
};

function formatDate(isoString, locale) {
  if (!isoString) return '-';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(date);
}

export default function ReportsListPage() {
  const { token, doctor, handleSessionExpired } = useAuth();
  const { t, locale, getLocalizedGrade } = useLanguage();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isLegacyLink = Boolean(
    searchParams.get('cin') || searchParams.get('analysisId')
  );

  const [documents, setDocuments] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');

  useEffect(() => {
    document.title = t('reports.pageTitle');
  }, [t]);

  useEffect(() => {
    if (!token || isLegacyLink) return undefined;
    const controller = new AbortController();
    setIsLoading(true);
    setError('');
    listMedicalDocuments(token, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) {
          setDocuments(Array.isArray(data) ? data : []);
        }
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        if (err?.status === 401) {
          handleSessionExpired();
          navigate('/login', { replace: true });
          return;
        }
        setError(
          err instanceof Error ? err.message : t('dashboard.genericError')
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });
    return () => controller.abort();
  }, [token, isLegacyLink, handleSessionExpired, navigate, t]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return documents.filter((doc) => {
      if (typeFilter !== 'all' && doc.document_type !== typeFilter) {
        return false;
      }
      if (!q) return true;
      return (
        doc.reference.toLowerCase().includes(q) ||
        doc.patient.full_name.toLowerCase().includes(q) ||
        doc.patient.cin.toLowerCase().includes(q)
      );
    });
  }, [documents, query, typeFilter]);

  if (isLegacyLink) {
    return <Navigate to={`/reports/new?${searchParams.toString()}`} replace />;
  }

  const filters = [
    { id: 'all', label: t('reports.filterAll') },
    { id: 'prescription', label: t('reports.filterPrescriptions') },
    { id: 'report', label: t('reports.filterReports') },
  ];

  return (
    <div className={base.page}>
      <header className={base.topBar}>
        <h1 className={base.title}>{t('reports.listTitle')}</h1>
        {doctor?.role === 'doctor' && (
          <Link to="/reports/new" className={base.primaryBtn}>
            <Plus size={16} aria-hidden="true" />
            <span>{t('reports.newReportBtn')}</span>
          </Link>
        )}
      </header>

      <div className={styles.toolbar}>
        <div className={`${base.searchBar} ${styles.searchGrow}`}>
          <label htmlFor="docs-filter-input" className="visually-hidden">
            {t('reports.searchDocsPlaceholder')}
          </label>
          <Search size={16} className={base.searchIcon} aria-hidden="true" />
          <input
            id="docs-filter-input"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('reports.searchDocsPlaceholder')}
            className={base.searchInput}
          />
        </div>

        <div className={styles.chips} role="group">
          {filters.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={typeFilter === f.id}
              className={`${styles.chip} ${
                typeFilter === f.id ? styles.chipActive : ''
              }`}
              onClick={() => setTypeFilter(f.id)}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className={rows.errorBox} role="alert">
          <AlertCircle size={17} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {isLoading ? (
        <div className={base.skeletonList} role="status">
          <span className="visually-hidden">{t('common.loading')}</span>
          <div className={base.skeletonRow} aria-hidden="true" />
          <div className={base.skeletonRow} aria-hidden="true" />
          <div className={base.skeletonRow} aria-hidden="true" />
        </div>
      ) : documents.length === 0 ? (
        <div className={rows.emptyCard}>
          <FileText size={26} aria-hidden="true" />
          <strong>{t('reports.emptyDocsTitle')}</strong>
          <p>{t('reports.emptyDocsBody')}</p>
          {doctor?.role === 'doctor' && (
            <Link to="/reports/new" className={base.primaryBtn}>
              <Plus size={16} aria-hidden="true" />
              <span>{t('reports.newReportBtn')}</span>
            </Link>
          )}
        </div>
      ) : filtered.length === 0 ? (
        <div className={rows.emptyCard}>
          <Search size={24} aria-hidden="true" />
          <p>{t('reports.noDocsMatch')}</p>
        </div>
      ) : (
        <ul className={rows.itemList}>
          {filtered.map((doc) => {
            const isRx = doc.document_type === 'prescription';
            const grade = doc.validated_grade ?? doc.predicted_grade;
            const gradeInfo =
              grade !== null && grade !== undefined
                ? getLocalizedGrade(grade)
                : null;
            return (
              <li key={doc.id}>
                <Link to={`/reports/${doc.id}`} className={rows.itemRow}>
                  <div className={rows.itemMain}>
                    <span
                      className={`${rows.docIcon} ${
                        isRx ? rows.docIconRx : rows.docIconReport
                      }`}
                      aria-hidden="true"
                    >
                      {isRx ? <Pill size={18} /> : <FileText size={18} />}
                    </span>
                    <div className={rows.itemText}>
                      <div className={rows.itemTitleRow}>
                        <strong>{doc.patient.full_name}</strong>
                        <code className={rows.refCode}>{doc.patient.cin}</code>
                      </div>
                      <div className={rows.itemSubRow}>
                        <span>
                          {isRx
                            ? t('history.typePrescription')
                            : t('history.typeReport')}
                        </span>
                        <span>·</span>
                        <span className={rows.dateMeta}>
                          <Calendar size={13} aria-hidden="true" />
                          <span>{formatDate(doc.created_at, locale)}</span>
                        </span>
                        <span>·</span>
                        <code className={rows.refCode}>{doc.reference}</code>
                      </div>
                    </div>
                  </div>
                  <div className={rows.itemEnd}>
                    {gradeInfo && (
                      <span
                        className={`${rows.gradePill} ${
                          SEVERITY_BADGE_CLASS[gradeInfo.severity] || ''
                        }`}
                      >
                        {t('common.stage', { grade })} · {gradeInfo.label}
                      </span>
                    )}
                    <ChevronRight
                      size={18}
                      className={`${rows.chevron} rtl-flip`}
                      aria-hidden="true"
                    />
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
