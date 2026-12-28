import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  ChevronRight,
  Clock,
  FileText,
  Microscope,
  Pill,
  Plus,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useLanguage } from '../hooks/useLanguage';
import { getPatientHistory } from '../services/patientService';
import { listMedicalDocuments } from '../services/prescriptionService';
import styles from './PatientDetailPage.module.css';

const SEVERITY_BADGE_CLASS = {
  none: styles.badgeNone,
  low: styles.badgeLow,
  moderate: styles.badgeModerate,
  high: styles.badgeHigh,
  critical: styles.badgeCritical,
};

function formatDate(isoString, locale) {
  if (!isoString) return '-';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
  }).format(date);
}

const VALID_TABS = new Set(['documents', 'exams']);

function getTabStorageKey(cin) {
  return `sweeteyes_patient_tab_${String(cin).toUpperCase()}`;
}

function readStoredTab(cin) {
  try {
    const saved = window.sessionStorage.getItem(getTabStorageKey(cin));
    return VALID_TABS.has(saved) ? saved : null;
  } catch {
    return null;
  }
}

function writeStoredTab(cin, tab) {
  try {
    window.sessionStorage.setItem(getTabStorageKey(cin), tab);
  } catch {
    // Ignore storage errors (e.g. private browsing restrictions)
  }
}

export default function PatientDetailPage() {
  const { cin = '' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { token, doctor, handleSessionExpired } = useAuth();
  const { t, locale, getLocalizedGrade } = useLanguage();
  const navigate = useNavigate();

  const [historyData, setHistoryData] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const tabParam = searchParams.get('tab');
  const activeTab = VALID_TABS.has(tabParam)
    ? tabParam
    : readStoredTab(cin) || 'documents';

  const handleTabChange = (nextTab) => {
    if (!VALID_TABS.has(nextTab)) return;
    writeStoredTab(cin, nextTab);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set('tab', nextTab);
        return next;
      },
      { replace: true }
    );
  };

  useEffect(() => {
    if (VALID_TABS.has(tabParam)) {
      writeStoredTab(cin, tabParam);
    }
  }, [cin, tabParam]);

  useEffect(() => {
    if (!token || !cin) return undefined;
    let cancelled = false;
    setIsLoading(true);
    setError('');

    Promise.all([
      getPatientHistory(cin, token),
      listMedicalDocuments(token, { cin }),
    ])
      .then(([hist, docs]) => {
        if (cancelled) return;
        setHistoryData(hist);
        setDocuments(Array.isArray(docs) ? docs : []);
        document.title = `${hist.patient.full_name} | Sweet Eyes`;
      })
      .catch((err) => {
        if (cancelled) return;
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
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [cin, token, handleSessionExpired, navigate, t]);

  const patient = historyData?.patient;
  const analyses = historyData?.analyses || [];

  return (
    <div className={styles.page}>
      <nav aria-label="Breadcrumb">
        <Link to="/history" className={styles.backLink}>
          <ArrowLeft size={15} className="rtl-flip" aria-hidden="true" />
          <span>{t('history.backToPatients')}</span>
        </Link>
      </nav>

      {isLoading && (
        <div className={styles.skeletonWrap} role="status">
          <span className="visually-hidden">{t('common.loading')}</span>
          <div className={styles.skeletonHeader} aria-hidden="true" />
          <div className={styles.skeletonRow} aria-hidden="true" />
          <div className={styles.skeletonRow} aria-hidden="true" />
        </div>
      )}

      {!isLoading && error && (
        <div className={styles.errorBox} role="alert">
          <AlertCircle size={17} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {!isLoading && !error && patient && (
        <>
          <header className={styles.patientHeader}>
            <div className={styles.identity}>
              <h1 className={styles.patientName}>{patient.full_name}</h1>
              <code className={styles.cinBadge}>{patient.cin}</code>
            </div>

            <div className={styles.headerActions}>
              {doctor?.role === 'doctor' && analyses.length > 0 && (
                <Link
                  to={`/reports/new?cin=${encodeURIComponent(patient.cin)}`}
                  className={styles.secondaryBtn}
                >
                  <Plus size={16} aria-hidden="true" />
                  <span>{t('history.createFirstReport')}</span>
                </Link>
              )}
              <Link
                to={`/analyze?cin=${encodeURIComponent(patient.cin)}`}
                className={styles.primaryBtn}
              >
                <Microscope size={16} aria-hidden="true" />
                <span>{t('history.newAnalysis')}</span>
              </Link>
            </div>
          </header>

          <div className={styles.tabBar} role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'documents'}
              className={`${styles.tabBtn} ${
                activeTab === 'documents' ? styles.tabBtnActive : ''
              }`}
              onClick={() => handleTabChange('documents')}
            >
              {t('history.tabDocuments', { count: documents.length })}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'exams'}
              className={`${styles.tabBtn} ${
                activeTab === 'exams' ? styles.tabBtnActive : ''
              }`}
              onClick={() => handleTabChange('exams')}
            >
              {t('history.tabExams', { count: analyses.length })}
            </button>
          </div>

          {/* TAB 1: Prescriptions & Medical Reports (each opens a dedicated page) */}
          {activeTab === 'documents' && (
            <section className={styles.listSection}>
              {documents.length === 0 ? (
                <div className={styles.emptyCard}>
                  <FileText size={26} aria-hidden="true" />
                  <p>{t('history.noDocsForPatient')}</p>
                  {doctor?.role === 'doctor' && analyses.length > 0 && (
                    <Link
                      to={`/reports/new?cin=${encodeURIComponent(patient.cin)}`}
                      className={styles.primaryBtn}
                    >
                      <Plus size={16} aria-hidden="true" />
                      <span>{t('history.createFirstReport')}</span>
                    </Link>
                  )}
                </div>
              ) : (
                <ul className={styles.itemList}>
                  {documents.map((doc) => {
                    const isRx = doc.document_type === 'prescription';
                    const gradeToDisplay =
                      doc.validated_grade ?? doc.predicted_grade;
                    const gradeInfo =
                      gradeToDisplay !== null && gradeToDisplay !== undefined
                        ? getLocalizedGrade(gradeToDisplay)
                        : null;

                    return (
                      <li key={doc.id}>
                        <Link
                          to={`/reports/${doc.id}`}
                          state={{
                            fromPatientCin: patient.cin,
                            fromPatientName: patient.full_name,
                          }}
                          className={styles.itemRow}
                        >
                          <div className={styles.itemMain}>
                            <span
                              className={`${styles.docIcon} ${
                                isRx ? styles.docIconRx : styles.docIconReport
                              }`}
                              aria-hidden="true"
                            >
                              {isRx ? (
                                <Pill size={18} />
                              ) : (
                                <FileText size={18} />
                              )}
                            </span>

                            <div className={styles.itemText}>
                              <div className={styles.itemTitleRow}>
                                <strong>
                                  {isRx
                                    ? t('history.typePrescription')
                                    : t('history.typeReport')}
                                </strong>
                                <code className={styles.refCode}>
                                  {doc.reference}
                                </code>
                              </div>

                              <div className={styles.itemSubRow}>
                                <span className={styles.dateMeta}>
                                  <Calendar size={13} aria-hidden="true" />
                                  <span>
                                    {formatDate(doc.created_at, locale)}
                                  </span>
                                </span>
                                {isRx && doc.items_count > 0 && (
                                  <span>
                                    ·{' '}
                                    {t('history.itemsCountBadge', {
                                      count: doc.items_count,
                                    })}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className={styles.itemEnd}>
                            {gradeInfo && (
                              <span
                                className={`${styles.gradePill} ${
                                  SEVERITY_BADGE_CLASS[gradeInfo.severity] || ''
                                }`}
                              >
                                {t('common.stage', { grade: gradeToDisplay })} ·{' '}
                                {gradeInfo.label}
                              </span>
                            )}
                            <ChevronRight
                              size={18}
                              className={`${styles.chevron} rtl-flip`}
                              aria-hidden="true"
                            />
                          </div>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          )}

          {/* TAB 2: Retinal Exams (each opens its own dedicated Exam page) */}
          {activeTab === 'exams' && (
            <section className={styles.listSection}>
              {analyses.length === 0 ? (
                <div className={styles.emptyCard}>
                  <Microscope size={26} aria-hidden="true" />
                  <p>{t('history.emptyTitle')}</p>
                  <Link
                    to={`/analyze?cin=${encodeURIComponent(patient.cin)}`}
                    className={styles.primaryBtn}
                  >
                    <Microscope size={16} aria-hidden="true" />
                    <span>{t('history.launchAnalysis')}</span>
                  </Link>
                </div>
              ) : (
                <ul className={styles.itemList}>
                  {analyses.map((exam) => {
                    const isValidated = exam.validated_grade !== null;
                    const displayGrade = isValidated
                      ? exam.validated_grade
                      : exam.predicted_grade;
                    const gradeInfo = getLocalizedGrade(displayGrade);

                    const examDocuments = documents.filter(
                      (doc) => String(doc.analysis_id) === String(exam.id)
                    );

                    return (
                      <li key={exam.id}>
                        <div className={styles.examEntry}>
                        <Link
                          to={`/history/${encodeURIComponent(
                            patient.cin
                          )}/exams/${exam.id}`}
                          className={styles.itemRow}
                        >
                          <div className={styles.itemMain}>
                            <span
                              className={`${styles.docIcon} ${styles.docIconReport}`}
                              aria-hidden="true"
                            >
                              <Microscope size={18} />
                            </span>

                            <div className={styles.itemText}>
                              <div className={styles.itemTitleRow}>
                                <strong>
                                  {t('history.examNumber', { id: exam.id })}
                                </strong>
                              </div>
                              <div className={styles.itemSubRow}>
                                <span className={styles.dateMeta}>
                                  <Calendar size={13} aria-hidden="true" />
                                  <span>
                                    {formatDate(exam.analyzed_at, locale)}
                                  </span>
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className={styles.itemEnd}>
                            {isValidated ? (
                              <span className={styles.validatedTag}>
                                {t('common.confirmed')}
                              </span>
                            ) : (
                              <span className={styles.pendingTag}>
                                <Clock size={12} aria-hidden="true" />
                                <span>{t('common.pendingValidation')}</span>
                              </span>
                            )}

                            {gradeInfo && (
                              <span
                                className={`${styles.gradePill} ${
                                  SEVERITY_BADGE_CLASS[gradeInfo.severity] || ''
                                }`}
                              >
                                {t('common.stage', { grade: displayGrade })} ·{' '}
                                {gradeInfo.label}
                              </span>
                            )}

                            <ChevronRight
                              size={18}
                              className={`${styles.chevron} rtl-flip`}
                              aria-hidden="true"
                            />
                          </div>
                        </Link>
                        <div className={styles.examActions}>
                          {examDocuments.length > 0 ? (
                            examDocuments.map((doc) => (
                              <Link
                                key={doc.id}
                                to={`/reports/${doc.id}`}
                                state={{
                                  fromPatientCin: patient.cin,
                                  fromPatientName: patient.full_name,
                                }}
                                className={styles.examDocumentLink}
                              >
                                {doc.document_type === 'prescription' ? (
                                  <Pill size={14} aria-hidden="true" />
                                ) : (
                                  <FileText size={14} aria-hidden="true" />
                                )}
                                <span>
                                  {t('history.documentForExam', {
                                    type:
                                      doc.document_type === 'prescription'
                                        ? t('history.typePrescription')
                                        : t('history.typeReport'),
                                    reference: doc.reference,
                                  })}
                                </span>
                              </Link>
                            ))
                          ) : doctor?.role === 'doctor' ? (
                            <Link
                              to={`/reports/new?cin=${encodeURIComponent(
                                patient.cin
                              )}&analysisId=${exam.id}`}
                              className={styles.examDocumentLink}
                            >
                              <Plus size={14} aria-hidden="true" />
                              <span>{t('history.createForExam')}</span>
                            </Link>
                          ) : null}
                        </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
