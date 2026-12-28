import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  ChevronRight,
  FileText,
  Pill,
  Plus,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import AnalysisResult from '../components/AnalysisResult';
import MedicalValidationPanel from '../components/MedicalValidationPanel';
import { useLanguage } from '../hooks/useLanguage';
import { getAnalysisDetail } from '../services/analysisService';
import styles from './ExamDetailPage.module.css';

function formatDateTime(isoString, locale) {
  if (!isoString) return '-';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export default function ExamDetailPage() {
  const { cin = '', analysisId = '' } = useParams();
  const { doctor, token, handleSessionExpired } = useAuth();
  const { t, locale } = useLanguage();
  const navigate = useNavigate();

  const [detail, setDetail] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!token || !analysisId) return undefined;
    let cancelled = false;
    setIsLoading(true);
    setError('');

    getAnalysisDetail(analysisId, token)
      .then((data) => {
        if (!cancelled) {
          setDetail(data);
          document.title = `${t('history.examNumber', { id: data.id })} | Sweet Eyes`;
        }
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
  }, [analysisId, token, handleSessionExpired, navigate, t]);

  const resultView = useMemo(() => {
    if (!detail) return null;
    const scoresArray = Array.isArray(detail.scores)
      ? detail.scores.map((score, grade) => ({ grade, score }))
      : null;
    return {
      grade: detail.predicted_grade,
      confidence: detail.confidence,
      scores: scoresArray,
    };
  }, [detail]);

  const patientCin = detail?.patient?.cin || cin;
  const patientName = detail?.patient?.full_name || patientCin;
  const isValidated =
    detail?.validated_grade !== null && detail?.validated_grade !== undefined;

  return (
    <div className={styles.page}>
      <nav aria-label="Breadcrumb">
        <Link
          to={`/history/${encodeURIComponent(patientCin)}?tab=exams`}
          className={styles.backLink}
        >
          <ArrowLeft size={15} className="rtl-flip" aria-hidden="true" />
          <span>{t('history.backToPatientFile', { name: patientName })}</span>
        </Link>
      </nav>

      {isLoading && (
        <div className={styles.loadingCard} role="status">
          {t('common.loading')}
        </div>
      )}

      {!isLoading && error && (
        <div className={styles.errorBox} role="alert">
          <AlertCircle size={17} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {!isLoading && !error && detail && (
        <>
          <header className={styles.headerCard}>
            <div className={styles.headerMain}>
              <div className={styles.headerTitleGroup}>
                <h1 className={styles.title}>
                  {t('history.examNumber', { id: detail.id })}
                </h1>
                <span className={styles.dateMeta}>
                  <Calendar size={14} aria-hidden="true" />
                  <span>{formatDateTime(detail.analyzed_at, locale)}</span>
                </span>
              </div>
              <div className={styles.patientTag}>
                <strong>{detail.patient?.full_name}</strong>
              </div>
            </div>

            {doctor?.role === 'doctor' && (
              <div className={styles.headerActions}>
                {isValidated ? (
                  <Link
                    to={`/reports/new?cin=${encodeURIComponent(
                      patientCin
                    )}&analysisId=${detail.id}`}
                    className={styles.primaryBtn}
                  >
                    <Plus size={16} aria-hidden="true" />
                    <span>{t('history.createForExam')}</span>
                  </Link>
                ) : (
                  <button
                    type="button"
                    className={styles.primaryBtn}
                    disabled
                    title={t('reports.errNotValidated')}
                  >
                    <Plus size={16} aria-hidden="true" />
                    <span>{t('history.createForExam')}</span>
                  </button>
                )}
              </div>
            )}
          </header>

          <AnalysisResult
            isLoading={false}
            error={null}
            result={resultView}
            hasImage={false}
          />

          <MedicalValidationPanel
            analysis={detail}
            patientCin={patientCin}
            hideFollowUpLink
            onValidated={(updated) =>
              setDetail((prev) =>
                prev
                  ? {
                      ...prev,
                      validated_grade: updated.validated_grade,
                      validated_at: updated.validated_at,
                      notes: updated.notes,
                    }
                  : prev
              )
            }
          />

          {detail.prescriptions?.length > 0 && (
            <section className={styles.docsCard}>
              <h2 className={styles.docsTitle}>{t('history.pdfSection')}</h2>
              <ul className={styles.docsList}>
                {detail.prescriptions.map((doc) => (
                  <li key={doc.id}>
                    <Link
                      to={`/reports/${doc.id}`}
                      state={{
                        fromPatientCin: patientCin,
                        fromPatientName: patientName,
                      }}
                      className={styles.docLinkRow}
                    >
                      <span className={styles.docLinkLeft}>
                        {doc.document_type === 'prescription' ? (
                          <Pill size={16} aria-hidden="true" />
                        ) : (
                          <FileText size={16} aria-hidden="true" />
                        )}
                        <code>{doc.reference}</code>
                      </span>
                      <span className={styles.docLinkRight}>
                        <span>
                          {t('history.documentForExam', {
                            type:
                              doc.document_type === 'prescription'
                                ? t('history.typePrescription')
                                : t('history.typeReport'),
                            reference: doc.reference,
                          })}
                        </span>
                        <ChevronRight
                          size={15}
                          className="rtl-flip"
                          aria-hidden="true"
                        />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
