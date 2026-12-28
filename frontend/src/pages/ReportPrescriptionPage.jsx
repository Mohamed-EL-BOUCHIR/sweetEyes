import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  FileText,
  Pill,
  Plus,
  Printer,
  Search,
  ShieldAlert,
  Trash2,
  User,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useLanguage } from '../hooks/useLanguage';
import {
  getPatientHistory,
  normalizeCin,
  validateCinFormat,
} from '../services/patientService';
import {
  createMedicalDocument,
  downloadMedicalDocumentPdf,
  previewMedicalDocumentPdf,
} from '../services/prescriptionService';
import styles from './ReportPrescriptionPage.module.css';

const SEEDED_PATIENTS_BY_DOCTOR = [
  {
    cin: 'R123456780',
    name: 'Khadija TAZI',
    doctorEmail: 'dr.berghabi@sweeteyes.local',
  },
  {
    cin: 'M130456789',
    name: 'Salma BENALI',
    doctorEmail: 'dr.souabni@sweeteyes.local',
  },
  {
    cin: 'K145678901',
    name: 'Youssef EL AMRANI',
    doctorEmail: 'dr.souabni@sweeteyes.local',
  },
];

function createEmptyItem(id) {
  return {
    id,
    item_name: '',
    dosage: '',
    frequency: '',
    duration: '',
    instructions: '',
  };
}

function formatDateTime(isoString, locale) {
  if (!isoString) {
    return '—';
  }
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function formatDateOnly(isoDate, locale, notSpecifiedLabel) {
  if (!isoDate) {
    return notSpecifiedLabel;
  }
  const date = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(date.getTime())) {
    return isoDate;
  }
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'long',
  }).format(date);
}

export default function ReportPrescriptionPage() {
  const { token, doctor, handleSessionExpired } = useAuth();
  const { t, locale, getLocalizedGrade } = useLanguage();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const nextItemIdRef = useRef(1);

  const initialCinParam = searchParams.get('cin') || '';
  const initialAnalysisIdParam = searchParams.get('analysisId') || '';

  const [cinInput, setCinInput] = useState(normalizeCin(initialCinParam));
  const [isLoadingPatient, setIsLoadingPatient] = useState(false);
  const [patientError, setPatientError] = useState('');
  const [patientHistory, setPatientHistory] = useState(null);
  const [selectedAnalysisId, setSelectedAnalysisId] = useState('');

  const [diagnosisNote, setDiagnosisNote] = useState('');
  const [recommendations, setRecommendations] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [items, setItems] = useState([]);
  const [formError, setFormError] = useState('');

  const [isPreviewMode, setIsPreviewMode] = useState(false);
  const [isConfirmedCheckbox, setIsConfirmedCheckbox] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isPreviewingPdf, setIsPreviewingPdf] = useState(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [savedDocument, setSavedDocument] = useState(null);

  useEffect(() => {
    document.title = t('reports.pageTitle');
  }, [t]);

  const demoShortcuts = useMemo(() => {
    if (!doctor) {
      return [];
    }
    if (doctor.role === 'admin') {
      return SEEDED_PATIENTS_BY_DOCTOR;
    }
    return SEEDED_PATIENTS_BY_DOCTOR.filter(
      (p) => p.doctorEmail === doctor.email?.toLowerCase()
    );
  }, [doctor]);

  const loadPatientByCin = useCallback(
    async (rawCin, preferredAnalysisId = '') => {
      const cinErr = validateCinFormat(rawCin);
      if (cinErr) {
        setPatientError(cinErr);
        return;
      }

      const normalized = normalizeCin(rawCin);
      setCinInput(normalized);
      setPatientError('');
      setIsLoadingPatient(true);
      setIsPreviewMode(false);
      setSavedDocument(null);
      setSubmitError('');

      try {
        const data = await getPatientHistory(normalized, token);
        setPatientHistory(data);

        const analyses = data.analyses || [];
        const preferred = preferredAnalysisId
          ? analyses.find((a) => String(a.id) === String(preferredAnalysisId))
          : null;
        const firstValidated = analyses.find((a) => a.validated_grade !== null);
        const chosen = preferred || firstValidated || analyses[0] || null;
        setSelectedAnalysisId(chosen ? String(chosen.id) : '');
      } catch (err) {
        if (err?.status === 401) {
          handleSessionExpired();
          navigate('/login', { replace: true });
          return;
        }
        setPatientHistory(null);
        setSelectedAnalysisId('');
        setPatientError(
          err instanceof Error ? err.message : t('analyze.loadPatientError')
        );
      } finally {
        setIsLoadingPatient(false);
      }
    },
    [handleSessionExpired, navigate, token, t]
  );

  useEffect(() => {
    if (initialCinParam && token) {
      loadPatientByCin(initialCinParam, initialAnalysisIdParam);
    }
  }, [initialAnalysisIdParam, initialCinParam, loadPatientByCin, token]);

  const selectedAnalysis = useMemo(() => {
    if (!patientHistory?.analyses || !selectedAnalysisId) {
      return null;
    }
    return (
      patientHistory.analyses.find(
        (a) => String(a.id) === String(selectedAnalysisId)
      ) || null
    );
  }, [patientHistory, selectedAnalysisId]);

  const isSelectedExamValidated =
    selectedAnalysis !== null && selectedAnalysis.validated_grade !== null;

  const handlePatientSearch = async (event) => {
    event.preventDefault();
    await loadPatientByCin(cinInput);
  };

  const handleAddItem = () => {
    const newId = nextItemIdRef.current;
    nextItemIdRef.current += 1;
    setItems((prev) => [...prev, createEmptyItem(newId)]);
    setFormError('');
  };

  const handleUpdateItem = (id, field, value) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [field]: value } : item))
    );
  };

  const handleRemoveItem = (id) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleOpenPreview = (event) => {
    event.preventDefault();
    setFormError('');
    setSubmitError('');

    if (!patientHistory?.patient || !selectedAnalysis) {
      setFormError(t('reports.errSelectExam'));
      return;
    }

    if (!isSelectedExamValidated) {
      setFormError(t('reports.errNotValidated'));
      return;
    }

    if (!diagnosisNote.trim()) {
      setFormError(t('reports.errNoDiagnosis'));
      return;
    }

    const hasIncompleteItem = items.some((item) => !item.item_name.trim());
    if (hasIncompleteItem) {
      setFormError(t('reports.errIncompleteItem'));
      return;
    }

    setIsConfirmedCheckbox(false);
    setIsPreviewMode(true);
    window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
  };

  const buildDocumentPayload = () => ({
    analysis_id: selectedAnalysis.id,
    document_type: items.length > 0 ? 'prescription' : 'report',
    diagnosis_note: diagnosisNote.trim() || null,
    recommendations: recommendations.trim() || null,
    follow_up_date: followUpDate || null,
    items: items.map((item) => ({
      item_name: item.item_name.trim(),
      dosage: item.dosage.trim() || null,
      frequency: item.frequency.trim() || null,
      duration: item.duration.trim() || null,
      instructions: item.instructions.trim() || null,
    })),
  });

  const handlePreviewServerPdf = async () => {
    setIsPreviewingPdf(true);
    setSubmitError('');
    try {
      await previewMedicalDocumentPdf(buildDocumentPayload(), token);
    } catch (err) {
      if (err?.status === 401) {
        handleSessionExpired();
        navigate('/login', { replace: true });
        return;
      }
      setSubmitError(
        err instanceof Error ? err.message : t('dashboard.genericError')
      );
    } finally {
      setIsPreviewingPdf(false);
    }
  };

  const handleConfirmAndGenerate = async () => {
    if (!isConfirmedCheckbox) {
      setSubmitError(t('reports.errConfirmCheckbox'));
      return;
    }

    setIsSubmitting(true);
    setSubmitError('');

    try {
      const created = await createMedicalDocument(
        buildDocumentPayload(),
        token
      );
      setSavedDocument(created);
    } catch (err) {
      if (err?.status === 401) {
        handleSessionExpired();
        navigate('/login', { replace: true });
        return;
      }
      setSubmitError(
        err instanceof Error ? err.message : t('dashboard.genericError')
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDownloadOfficialPdf = async () => {
    if (!savedDocument?.id) {
      return;
    }
    setIsDownloadingPdf(true);
    setSubmitError('');
    const ref = savedDocument.snapshot?.reference;
    const filename = ref
      ? `sweeteyes-${ref}.pdf`
      : `sweeteyes-document-${savedDocument.id}.pdf`;
    try {
      await downloadMedicalDocumentPdf(savedDocument.id, token, filename);
    } catch (err) {
      if (err?.status === 401) {
        handleSessionExpired();
        navigate('/login', { replace: true });
        return;
      }
      setSubmitError(
        err instanceof Error ? err.message : t('dashboard.genericError')
      );
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const aiInfo = selectedAnalysis
    ? getLocalizedGrade(selectedAnalysis.predicted_grade)
    : null;
  const validatedInfo = isSelectedExamValidated
    ? getLocalizedGrade(selectedAnalysis.validated_grade)
    : null;

  const savedRefSuffix = savedDocument?.snapshot?.reference
    ? ` (${savedDocument.snapshot.reference})`
    : '';

  return (
    <div className={styles.page}>
      <header className={`${styles.header} ${styles.noPrint}`}>
        <div className={styles.headerTop}>
          <span className={styles.badge}>
            <FileText size={15} aria-hidden="true" />
            <span>{t('reports.badge')}</span>
          </span>
          <Link
            to={
              patientHistory?.patient?.cin
                ? `/history?cin=${encodeURIComponent(patientHistory.patient.cin)}`
                : '/history'
            }
            className={styles.backLink}
          >
            <ArrowLeft size={15} aria-hidden="true" />
            <span>{t('reports.backToHistory')}</span>
          </Link>
        </div>
        <h1 className={styles.title}>{t('reports.title')}</h1>
        <p className={styles.subtitle}>{t('reports.subtitle')}</p>
      </header>

      <aside
        className={`${styles.noAutoBanner} ${styles.noPrint}`}
        aria-label={t('reports.noAutoTitle')}
      >
        <ShieldAlert size={18} className={styles.bannerIcon} aria-hidden="true" />
        <span>
          <strong>{t('reports.noAutoTitle')}</strong> {t('reports.noAutoBody')}
        </span>
      </aside>

      {!isPreviewMode ? (
        <>
          <section
            className={styles.panel}
            aria-labelledby="step1-patient-heading"
          >
            <h2 id="step1-patient-heading" className={styles.sectionTitle}>
              {t('reports.step1Title')}
            </h2>

            <form
              className={styles.searchForm}
              onSubmit={handlePatientSearch}
              noValidate
            >
              <div className={styles.searchInputWrap}>
                <label htmlFor="report-cin-input" className="visually-hidden">
                  {t('reports.cinAria')}
                </label>
                <Search
                  size={16}
                  className={styles.searchIcon}
                  aria-hidden="true"
                />
                <input
                  id="report-cin-input"
                  type="text"
                  value={cinInput}
                  onChange={(e) => setCinInput(e.target.value.toUpperCase())}
                  placeholder={t('reports.cinPlaceholder')}
                  maxLength={32}
                  disabled={isLoadingPatient}
                  className={styles.searchInput}
                />
              </div>

              <button
                type="submit"
                className={styles.primaryBtn}
                disabled={isLoadingPatient}
              >
                {isLoadingPatient
                  ? t('common.loading')
                  : t('reports.loadDossier')}
              </button>
            </form>

            {demoShortcuts.length > 0 && (
              <div className={styles.shortcutsRow}>
                <span className={styles.shortcutsLabel}>
                  {t('reports.accessibleFiles')}
                </span>
                <div className={styles.shortcutChips}>
                  {demoShortcuts.map((item) => (
                    <button
                      key={item.cin}
                      type="button"
                      className={`${styles.chipBtn} ${
                        patientHistory?.patient?.cin === item.cin
                          ? styles.chipBtnActive
                          : ''
                      }`}
                      onClick={() => loadPatientByCin(item.cin)}
                      disabled={isLoadingPatient}
                    >
                      <code className={styles.chipCode}>{item.cin}</code>
                      <span>{item.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {patientError && (
              <div className={styles.errorBox} role="alert">
                <AlertCircle size={18} className={styles.alertIcon} aria-hidden="true" />
                <span>{patientError}</span>
              </div>
            )}

            {patientHistory && (
              <div className={styles.loadedPatientCard}>
                <div className={styles.patientMetaRow}>
                  <span className={styles.patientTag}>
                    <User size={15} aria-hidden="true" />
                    <strong>{patientHistory.patient.full_name}</strong>
                    <code className={styles.inlineCode}>
                      {patientHistory.patient.cin}
                    </code>
                  </span>
                  <span className={styles.doctorTag}>
                    {t('reports.signer')} <strong>{doctor?.full_name}</strong> (
                    {doctor?.specialty})
                  </span>
                </div>

                {patientHistory.analyses.length === 0 ? (
                  <div className={styles.warningBox} role="status">
                    <AlertTriangle size={18} className={styles.alertIcon} aria-hidden="true" />
                    <span>{t('reports.noExamWarning')}</span>
                  </div>
                ) : (
                  <div className={styles.field}>
                    <label htmlFor="analysis-select" className={styles.label}>
                      {t('reports.examSelectLabel')}
                    </label>
                    <select
                      id="analysis-select"
                      value={selectedAnalysisId}
                      onChange={(e) => {
                        setSelectedAnalysisId(e.target.value);
                        setFormError('');
                      }}
                      className={styles.selectInput}
                    >
                      {patientHistory.analyses.map((analysis) => {
                        const valStatus =
                          analysis.validated_grade !== null
                            ? t('reports.examValidatedShort', {
                                grade: analysis.validated_grade,
                              })
                            : t('reports.examUnvalidatedShort');
                        return (
                          <option key={analysis.id} value={String(analysis.id)}>
                            {t('reports.examOption', {
                              id: analysis.id,
                              date: formatDateTime(analysis.analyzed_at, locale),
                              ai: analysis.predicted_grade,
                              status: valStatus,
                            })}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                )}

                {selectedAnalysis && !isSelectedExamValidated && (
                  <div className={styles.warningBox} role="alert">
                    <AlertTriangle size={18} className={styles.alertIcon} aria-hidden="true" />
                    <span>
                      {t('reports.unvalidatedWarning', {
                        id: selectedAnalysis.id,
                      })}
                    </span>
                  </div>
                )}

                {selectedAnalysis && isSelectedExamValidated && (
                  <div className={styles.examSummaryBar}>
                    <span>
                      <strong>{t('reports.aiStageLabel')}</strong>{' '}
                      {t('common.stage', {
                        grade: selectedAnalysis.predicted_grade,
                      })}{' '}
                      ({aiInfo?.label})
                    </span>
                    <span>·</span>
                    <span>
                      <strong>{t('reports.validatedStageLabel')}</strong>{' '}
                      {t('common.stage', {
                        grade: selectedAnalysis.validated_grade,
                      })}{' '}
                      ({validatedInfo?.label})
                    </span>
                    {selectedAnalysis.notes && (
                      <>
                        <span>·</span>
                        <span>{selectedAnalysis.notes}</span>
                      </>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>

          <form
            className={styles.panel}
            onSubmit={handleOpenPreview}
            aria-labelledby="step2-content-heading"
            noValidate
          >
            <h2 id="step2-content-heading" className={styles.sectionTitle}>
              {t('reports.step2Title')}
            </h2>

            {formError && (
              <div className={styles.errorBox} role="alert">
                <AlertCircle size={18} className={styles.alertIcon} aria-hidden="true" />
                <span>{formError}</span>
              </div>
            )}

            <div className={styles.field}>
              <label htmlFor="diagnosis-note" className={styles.label}>
                {t('reports.diagnosisLabel')}
              </label>
              <textarea
                id="diagnosis-note"
                rows={4}
                value={diagnosisNote}
                onChange={(e) => setDiagnosisNote(e.target.value)}
                placeholder={t('reports.diagnosisPlaceholder')}
                className={styles.textarea}
                required
              />
            </div>

            <div className={styles.field}>
              <label htmlFor="recommendations-note" className={styles.label}>
                {t('reports.recommendationsLabel')}
              </label>
              <textarea
                id="recommendations-note"
                rows={3}
                value={recommendations}
                onChange={(e) => setRecommendations(e.target.value)}
                placeholder={t('reports.recommendationsPlaceholder')}
                className={styles.textarea}
              />
            </div>

            <div className={styles.field}>
              <label htmlFor="follow-up-date" className={styles.label}>
                <Calendar size={14} aria-hidden="true" />
                <span>{t('reports.followUpLabel')}</span>
              </label>
              <input
                id="follow-up-date"
                type="date"
                value={followUpDate}
                onChange={(e) => setFollowUpDate(e.target.value)}
                className={styles.dateInput}
              />
            </div>

            <div className={styles.itemsSection}>
              <div className={styles.itemsHeader}>
                <h3 className={styles.subTitle}>
                  <Pill size={16} aria-hidden="true" />
                  <span>{t('reports.itemsTitle')}</span>
                </h3>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={handleAddItem}
                >
                  <Plus size={15} aria-hidden="true" />
                  <span>{t('reports.addItem')}</span>
                </button>
              </div>

              {items.length === 0 ? (
                <p className={styles.emptyItemsHint}>
                  {t('reports.noItemsHint')}
                </p>
              ) : (
                <ul className={styles.itemsList}>
                  {items.map((item, idx) => (
                    <li key={item.id} className={styles.itemCard}>
                      <div className={styles.itemCardHeader}>
                        <span className={styles.itemIndex}>
                          {t('reports.itemRowTitle', { index: idx + 1 })}
                        </span>
                        <button
                          type="button"
                          className={styles.removeItemBtn}
                          onClick={() => handleRemoveItem(item.id)}
                          aria-label={t('reports.removeItem')}
                        >
                          <Trash2 size={14} aria-hidden="true" />
                          <span>{t('reports.removeItem')}</span>
                        </button>
                      </div>

                      <div className={styles.itemGrid}>
                        <div className={`${styles.field} ${styles.itemNameCol}`}>
                          <label
                            htmlFor={`item-name-${item.id}`}
                            className={styles.smallLabel}
                          >
                            {t('reports.itemNameLabel')}
                          </label>
                          <input
                            id={`item-name-${item.id}`}
                            type="text"
                            value={item.item_name}
                            onChange={(e) =>
                              handleUpdateItem(
                                item.id,
                                'item_name',
                                e.target.value
                              )
                            }
                            placeholder={t('reports.itemNamePlaceholder')}
                            className={styles.input}
                            required
                          />
                        </div>

                        <div className={styles.field}>
                          <label
                            htmlFor={`item-dosage-${item.id}`}
                            className={styles.smallLabel}
                          >
                            {t('reports.dosageLabel')}
                          </label>
                          <input
                            id={`item-dosage-${item.id}`}
                            type="text"
                            value={item.dosage}
                            onChange={(e) =>
                              handleUpdateItem(
                                item.id,
                                'dosage',
                                e.target.value
                              )
                            }
                            placeholder={t('reports.dosagePlaceholder')}
                            className={styles.input}
                          />
                        </div>

                        <div className={styles.field}>
                          <label
                            htmlFor={`item-freq-${item.id}`}
                            className={styles.smallLabel}
                          >
                            {t('reports.frequencyLabel')}
                          </label>
                          <input
                            id={`item-freq-${item.id}`}
                            type="text"
                            value={item.frequency}
                            onChange={(e) =>
                              handleUpdateItem(
                                item.id,
                                'frequency',
                                e.target.value
                              )
                            }
                            placeholder={t('reports.frequencyPlaceholder')}
                            className={styles.input}
                          />
                        </div>

                        <div className={styles.field}>
                          <label
                            htmlFor={`item-duration-${item.id}`}
                            className={styles.smallLabel}
                          >
                            {t('reports.durationLabel')}
                          </label>
                          <input
                            id={`item-duration-${item.id}`}
                            type="text"
                            value={item.duration}
                            onChange={(e) =>
                              handleUpdateItem(
                                item.id,
                                'duration',
                                e.target.value
                              )
                            }
                            placeholder={t('reports.durationPlaceholder')}
                            className={styles.input}
                          />
                        </div>

                        <div className={`${styles.field} ${styles.itemFullCol}`}>
                          <label
                            htmlFor={`item-inst-${item.id}`}
                            className={styles.smallLabel}
                          >
                            {t('reports.instructionsLabel')}
                          </label>
                          <input
                            id={`item-inst-${item.id}`}
                            type="text"
                            value={item.instructions}
                            onChange={(e) =>
                              handleUpdateItem(
                                item.id,
                                'instructions',
                                e.target.value
                              )
                            }
                            placeholder={t('reports.instructionsPlaceholder')}
                            className={styles.input}
                          />
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className={styles.formFooter}>
              <button
                type="submit"
                className={styles.primaryBtn}
                disabled={!isSelectedExamValidated}
              >
                <Eye size={17} aria-hidden="true" />
                <span>{t('reports.previewBtn')}</span>
              </button>
            </div>
          </form>
        </>
      ) : (
        <section
          className={styles.previewWrapper}
          aria-labelledby="preview-heading"
        >
          <div className={`${styles.previewTopBar} ${styles.noPrint}`}>
            <h2 id="preview-heading" className={styles.sectionTitle}>
              {t('reports.step3Title')}
            </h2>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() => {
                setIsPreviewMode(false);
                setSubmitError('');
              }}
              disabled={isSubmitting}
            >
              <Edit3 size={15} aria-hidden="true" />
              <span>{t('reports.editFormBtn')}</span>
            </button>
          </div>

          <article className={styles.documentSheet}>
            <header className={styles.docHeader}>
              <div>
                <p className={styles.docBrand}>{t('reports.docBrand')}</p>
                <h3 className={styles.docTitle}>
                  {items.length > 0
                    ? t('reports.docTitlePrescription')
                    : t('reports.docTitleReport')}
                </h3>
              </div>
              <div className={styles.docMetaRight}>
                <p>
                  {t('reports.docDate')}{' '}
                  <strong>
                    {new Intl.DateTimeFormat(locale, {
                      dateStyle: 'long',
                    }).format(new Date())}
                  </strong>
                </p>
                {savedDocument?.snapshot?.reference && (
                  <p>
                    {t('reports.docReference')}{' '}
                    <code className={styles.docCode}>
                      {savedDocument.snapshot.reference}
                    </code>
                  </p>
                )}
              </div>
            </header>

            <div className={styles.docPartiesGrid}>
              <div className={styles.docPartyBox}>
                <h4>{t('reports.docSignerTitle')}</h4>
                <p className={styles.docStrong}>{doctor?.full_name}</p>
                <p>{doctor?.specialty}</p>
                <p className={styles.docMuted}>{doctor?.email}</p>
              </div>
              <div className={styles.docPartyBox}>
                <h4>{t('reports.docPatientTitle')}</h4>
                <p className={styles.docStrong}>
                  {patientHistory?.patient?.full_name}
                </p>
                <p>
                  CIN :{' '}
                  <code className={styles.docCode}>
                    {patientHistory?.patient?.cin}
                  </code>
                </p>
                <p className={styles.docMuted}>
                  {t('reports.docExamMeta', {
                    id: selectedAnalysis?.id,
                    date: formatDateTime(selectedAnalysis?.analyzed_at, locale),
                  })}
                </p>
              </div>
            </div>

            <div className={styles.docBlock}>
              <h4>{t('reports.docEvalTitle')}</h4>
              <div className={styles.docEvalGrid}>
                <div>
                  <span className={styles.docLabel}>
                    {t('reports.docAiInitial')}
                  </span>
                  <p>
                    {t('common.stage', {
                      grade: selectedAnalysis?.predicted_grade,
                    })}{' '}
                    — {aiInfo?.label}
                  </p>
                </div>
                <div>
                  <span className={styles.docLabel}>
                    {t('reports.docValidatedByDoctor')}
                  </span>
                  <p className={styles.docStrong}>
                    {t('common.stage', {
                      grade: selectedAnalysis?.validated_grade,
                    })}{' '}
                    — {validatedInfo?.label}
                  </p>
                </div>
              </div>
            </div>

            <div className={styles.docBlock}>
              <h4>{t('reports.docObsTitle')}</h4>
              <p className={styles.docParagraph}>{diagnosisNote}</p>
            </div>

            {items.length > 0 && (
              <div className={styles.docBlock}>
                <h4>{t('reports.docRxTitle')}</h4>
                <div className={styles.docTableWrap}>
                  <table className={styles.docTable}>
                    <thead>
                      <tr>
                        <th>{t('reports.thItem')}</th>
                        <th>{t('reports.thDosage')}</th>
                        <th>{t('reports.thFrequency')}</th>
                        <th>{t('reports.thDuration')}</th>
                        <th>{t('reports.thInstructions')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((item) => (
                        <tr key={item.id}>
                          <td>
                            <strong>{item.item_name}</strong>
                          </td>
                          <td>{item.dosage || '—'}</td>
                          <td>{item.frequency || '—'}</td>
                          <td>{item.duration || '—'}</td>
                          <td>{item.instructions || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {recommendations.trim() && (
              <div className={styles.docBlock}>
                <h4>{t('reports.docRecTitle')}</h4>
                <p className={styles.docParagraph}>{recommendations}</p>
              </div>
            )}

            <div className={styles.docFooterMeta}>
              <p>
                <strong>{t('reports.docFollowUp')}</strong>{' '}
                {formatDateOnly(followUpDate, locale, t('common.notSpecified'))}
              </p>
              <p className={styles.docDisclaimer}>
                {t('reports.docDisclaimer')}
              </p>
            </div>
          </article>

          <div className={`${styles.confirmPanel} ${styles.noPrint}`}>
            {submitError && (
              <div className={styles.errorBox} role="alert">
                <AlertCircle size={18} className={styles.alertIcon} aria-hidden="true" />
                <span>{submitError}</span>
              </div>
            )}

            {savedDocument && (
              <div className={styles.successBox} role="status">
                <CheckCircle2 size={18} className={styles.alertIcon} aria-hidden="true" />
                <span>
                  {savedDocument.snapshot?.document_type === 'prescription'
                    ? t('reports.savedPrescriptionSuccess', {
                        ref: savedRefSuffix,
                      })
                    : t('reports.savedReportSuccess', {
                        ref: savedRefSuffix,
                      })}
                </span>
              </div>
            )}

            {!savedDocument && (
              <label className={styles.checkboxRow}>
                <input
                  type="checkbox"
                  checked={isConfirmedCheckbox}
                  onChange={(e) => {
                    setIsConfirmedCheckbox(e.target.checked);
                    setSubmitError('');
                  }}
                  disabled={isSubmitting}
                />
                <span>{t('reports.confirmCheckbox')}</span>
              </label>
            )}

            <div className={styles.confirmActions}>
              {!savedDocument ? (
                <>
                  <button
                    type="button"
                    className={styles.primaryBtn}
                    onClick={handleConfirmAndGenerate}
                    disabled={isSubmitting || isPreviewingPdf}
                  >
                    <FileText size={16} aria-hidden="true" />
                    <span>
                      {isSubmitting
                        ? t('reports.savingBtn')
                        : t('reports.confirmSaveBtn')}
                    </span>
                  </button>

                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    onClick={handlePreviewServerPdf}
                    disabled={isSubmitting || isPreviewingPdf}
                  >
                    <Eye size={16} aria-hidden="true" />
                    <span>
                      {isPreviewingPdf
                        ? t('reports.previewingPdfBtn')
                        : t('reports.previewPdfBtn')}
                    </span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className={styles.primaryBtn}
                  onClick={handleDownloadOfficialPdf}
                  disabled={isDownloadingPdf}
                >
                  <Download size={16} aria-hidden="true" />
                  <span>
                    {isDownloadingPdf
                      ? t('reports.downloadingPdfBtn')
                      : t('reports.downloadOfficialPdfBtn')}
                  </span>
                </button>
              )}

              <button
                type="button"
                className={styles.secondaryBtn}
                onClick={() => window.print()}
              >
                <Printer size={16} aria-hidden="true" />
                <span>{t('reports.printPageBtn')}</span>
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
