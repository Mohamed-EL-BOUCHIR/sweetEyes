import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Download, Printer, User } from 'lucide-react';
import DocumentSheet from '../components/DocumentSheet';
import { useAuth } from '../hooks/useAuth';
import { useLanguage } from '../hooks/useLanguage';
import {
  downloadMedicalDocumentPdf,
  getMedicalDocumentDetailView,
} from '../services/prescriptionService';
import page from './ExamDetailPage.module.css';
import styles from './ReportPrescriptionPage.module.css';

export default function DocumentDetailPage() {
  const { documentId = '' } = useParams();
  const location = useLocation();
  const { token, handleSessionExpired } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();

  const [doc, setDoc] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [isDownloading, setIsDownloading] = useState(false);

  const fromCin = location.state?.fromPatientCin;
  const fromName = location.state?.fromPatientName;

  useEffect(() => {
    if (!token || !documentId) return undefined;
    const controller = new AbortController();
    setIsLoading(true);
    setError('');
    getMedicalDocumentDetailView(documentId, token, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setDoc(data);
        document.title = `${data.reference} | Sweet Eyes`;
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
  }, [documentId, token, handleSessionExpired, navigate, t]);

  const handleDownload = async () => {
    if (!doc) return;
    setIsDownloading(true);
    setError('');
    try {
      await downloadMedicalDocumentPdf(
        doc.id,
        token,
        `sweeteyes-${doc.reference}.pdf`
      );
    } catch (err) {
      if (err?.status === 401) {
        handleSessionExpired();
        navigate('/login', { replace: true });
        return;
      }
      setError(err instanceof Error ? err.message : t('dashboard.genericError'));
    } finally {
      setIsDownloading(false);
    }
  };

  const canDownload = doc?.has_snapshot && doc?.status !== 'cancelled';

  return (
    <div className={page.page}>
      <nav aria-label="Breadcrumb" className={styles.noPrint}>
        {fromCin ? (
          <Link
            to={`/history/${encodeURIComponent(fromCin)}`}
            className={page.backLink}
          >
            <ArrowLeft size={15} className="rtl-flip" aria-hidden="true" />
            <span>
              {t('history.backToPatientFile', { name: fromName || fromCin })}
            </span>
          </Link>
        ) : (
          <Link to="/history" className={page.backLink}>
            <ArrowLeft size={15} className="rtl-flip" aria-hidden="true" />
            <span>{t('history.backToPatients')}</span>
          </Link>
        )}
      </nav>

      {isLoading && (
        <div className={page.loadingCard} role="status">
          {t('common.loading')}
        </div>
      )}

      {error && (
        <div className={page.errorBox} role="alert">
          <AlertCircle size={17} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {!isLoading && doc && (
        <>
          <div className={`${page.headerCard} ${styles.noPrint}`}>
            <div className={page.patientTag}>
              <strong>{doc.patient.full_name}</strong>
              <code className={page.cinBadge}>{doc.patient.cin}</code>
            </div>
            <div className={styles.confirmActions}>
              <Link
                to={`/history/${encodeURIComponent(doc.patient.cin)}`}
                className={styles.secondaryBtn}
              >
                <User size={15} aria-hidden="true" />
                <span>{t('analyze.viewPatientHistory')}</span>
              </Link>
              <button
                type="button"
                className={styles.secondaryBtn}
                onClick={() => window.print()}
              >
                <Printer size={15} aria-hidden="true" />
                <span>{t('reports.printPageBtn')}</span>
              </button>
              {canDownload && (
                <button
                  type="button"
                  className={styles.primaryBtn}
                  onClick={handleDownload}
                  disabled={isDownloading}
                >
                  <Download size={15} aria-hidden="true" />
                  <span>
                    {isDownloading
                      ? t('reports.downloadingPdfBtn')
                      : t('reports.downloadOfficialPdfBtn')}
                  </span>
                </button>
              )}
            </div>
          </div>

          {!doc.has_snapshot && (
            <p className={`${styles.noAutoBanner} ${styles.noPrint}`}>
              {t('reports.legacyPdfNotice')}
            </p>
          )}

          <DocumentSheet doc={doc} />
        </>
      )}
    </div>
  );
}
