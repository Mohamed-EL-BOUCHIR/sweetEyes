import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Clock,
  Download,
  FileText,
  Filter,
  FolderSearch,
  Microscope,
  Search,
  ShieldCheck,
  User,
  UserPlus,
} from 'lucide-react';
import MedicalValidationPanel from '../components/MedicalValidationPanel';
import { DR_GRADES } from '../constants/drGrades';
import { useAuth } from '../hooks/useAuth';
import { useLanguage } from '../hooks/useLanguage';
import { getAnalysisDetail } from '../services/analysisService';
import {
  getPatientHistory,
  normalizeCin,
  registerPatient,
  validateCinFormat,
} from '../services/patientService';
import { downloadMedicalDocumentPdf } from '../services/prescriptionService';
import styles from './PatientHistoryPage.module.css';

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

const SEVERITY_BADGE_CLASS = {
  none: styles.badgeNone,
  low: styles.badgeLow,
  moderate: styles.badgeModerate,
  high: styles.badgeHigh,
  critical: styles.badgeCritical,
};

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

function formatPercent(value) {
  const numeric = Number(value);
  if (Number.isNaN(numeric)) {
    return '—';
  }
  const pct = numeric <= 1 ? numeric * 100 : numeric;
  return `${Math.min(100, Math.max(0, pct)).toFixed(1)} %`;
}

export default function PatientHistoryPage() {
  const { token, doctor, handleSessionExpired } = useAuth();
  const { t, locale, getLocalizedGrade } = useLanguage();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialCinParam = searchParams.get('cin') || '';

  const [searchCin, setSearchCin] = useState(normalizeCin(initialCinParam));
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [historyData, setHistoryData] = useState(null);

  const [showRegisterForm, setShowRegisterForm] = useState(false);
  const [regCin, setRegCin] = useState('');
  const [regName, setRegName] = useState('');
  const [isRegistering, setIsRegistering] = useState(false);
  const [regError, setRegError] = useState('');
  const [regSuccess, setRegSuccess] = useState('');

  const [stageFilter, setStageFilter] = useState('all');
  const [validationFilter, setValidationFilter] = useState('all');
  const [expandedId, setExpandedId] = useState(null);
  const [detailsByAnalysisId, setDetailsByAnalysisId] = useState({});
  const [loadingDetailId, setLoadingDetailId] = useState(null);
  const [downloadingDocId, setDownloadingDocId] = useState(null);
  const [pdfErrorByAnalysisId, setPdfErrorByAnalysisId] = useState({});

  useEffect(() => {
    document.title = t('history.pageTitle');
  }, [t]);

  const demoCinShortcuts = useMemo(() => {
    if (!doctor) {
      return [];
    }
    if (doctor.role === 'admin') {
      return SEEDED_PATIENTS_BY_DOCTOR;
    }
    return SEEDED_PATIENTS_BY_DOCTOR.filter(
      (item) => item.doctorEmail === doctor.email?.toLowerCase()
    );
  }, [doctor]);

  const loadHistoryForCin = useCallback(
    async (rawCin, { syncUrl = true } = {}) => {
      const validationErr = validateCinFormat(rawCin);
      if (validationErr) {
        setSearchError(validationErr);
        return;
      }

      const normalized = normalizeCin(rawCin);
      setSearchCin(normalized);
      setSearchError('');
      setIsSearching(true);
      setExpandedId(null);
      setDetailsByAnalysisId({});
      setPdfErrorByAnalysisId({});

      try {
        const data = await getPatientHistory(normalized, token);
        setHistoryData(data);
        setStageFilter('all');
        setValidationFilter('all');
        if (syncUrl) {
          setSearchParams({ cin: data.patient.cin }, { replace: true });
        }
      } catch (err) {
        if (err?.status === 401) {
          handleSessionExpired();
          navigate('/login', { replace: true });
          return;
        }
        setHistoryData(null);
        setSearchError(
          err instanceof Error ? err.message : t('dashboard.genericError')
        );
      } finally {
        setIsSearching(false);
      }
    },
    [token, handleSessionExpired, navigate, setSearchParams, t]
  );

  useEffect(() => {
    if (initialCinParam && token) {
      loadHistoryForCin(initialCinParam, { syncUrl: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialCinParam, token]);

  const handleAnalysisValidated = (updatedAnalysis) => {
    setHistoryData((prev) => {
      if (!prev) {
        return prev;
      }
      return {
        ...prev,
        analyses: prev.analyses.map((item) =>
          item.id === updatedAnalysis.id
            ? {
                ...item,
                validated_grade: updatedAnalysis.validated_grade,
                validated_at: updatedAnalysis.validated_at,
                notes: updatedAnalysis.notes,
              }
            : item
        ),
      };
    });
  };

  const handleSearchSubmit = async (event) => {
    event.preventDefault();
    setRegSuccess('');
    await loadHistoryForCin(searchCin);
  };

  const handleRegisterSubmit = async (event) => {
    event.preventDefault();
    setRegError('');
    setRegSuccess('');

    const cinErr = validateCinFormat(regCin);
    if (cinErr) {
      setRegError(cinErr);
      return;
    }
    if (!regName.trim()) {
      setRegError(t('history.missingName'));
      return;
    }

    setIsRegistering(true);
    try {
      const { patient, created } = await registerPatient(
        { cin: regCin, fullName: regName },
        token
      );
      setRegSuccess(
        created
          ? t('history.createdSuccess', {
              name: patient.full_name,
              cin: patient.cin,
            })
          : t('history.existingSuccess', {
              name: patient.full_name,
              cin: patient.cin,
            })
      );
      setRegCin('');
      setRegName('');
      await loadHistoryForCin(patient.cin);
    } catch (err) {
      if (err?.status === 401) {
        handleSessionExpired();
        navigate('/login', { replace: true });
        return;
      }
      setRegError(
        err instanceof Error ? err.message : t('dashboard.genericError')
      );
    } finally {
      setIsRegistering(false);
    }
  };

  const filteredAnalyses = useMemo(() => {
    if (!historyData?.analyses) {
      return [];
    }
    return historyData.analyses.filter((item) => {
      if (validationFilter === 'validated' && item.validated_grade === null) {
        return false;
      }
      if (validationFilter === 'pending' && item.validated_grade !== null) {
        return false;
      }
      if (stageFilter !== 'all') {
        const targetGrade = Number(stageFilter);
        const matchesAi = item.predicted_grade === targetGrade;
        const matchesValidated = item.validated_grade === targetGrade;
        if (!matchesAi && !matchesValidated) {
          return false;
        }
      }
      return true;
    });
  }, [historyData, stageFilter, validationFilter]);

  const toggleDetails = async (id) => {
    if (expandedId === id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(id);

    if (detailsByAnalysisId[id] || !token) {
      return;
    }

    setLoadingDetailId(id);
    try {
      const detail = await getAnalysisDetail(id, token);
      setDetailsByAnalysisId((prev) => ({ ...prev, [id]: detail }));
    } catch (err) {
      if (err?.status === 401) {
        handleSessionExpired();
        navigate('/login', { replace: true });
      }
    } finally {
      setLoadingDetailId((prev) => (prev === id ? null : prev));
    }
  };

  const handleDownloadDocumentPdf = async (analysisId, doc) => {
    setDownloadingDocId(doc.id);
    setPdfErrorByAnalysisId((prev) => ({ ...prev, [analysisId]: '' }));
    const filename = doc.reference
      ? `sweeteyes-${doc.reference}.pdf`
      : `sweeteyes-document-${doc.id}.pdf`;
    try {
      await downloadMedicalDocumentPdf(doc.id, token, filename);
    } catch (err) {
      if (err?.status === 401) {
        handleSessionExpired();
        navigate('/login', { replace: true });
        return;
      }
      setPdfErrorByAnalysisId((prev) => ({
        ...prev,
        [analysisId]:
          err instanceof Error ? err.message : t('dashboard.genericError'),
      }));
    } finally {
      setDownloadingDocId((prev) => (prev === doc.id ? null : prev));
    }
  };

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={styles.headerTop}>
          <span className={styles.badge}>
            <ShieldCheck size={15} aria-hidden="true" />
            <span>
              {doctor?.role === 'admin'
                ? t('history.adminBadge')
                : t('history.doctorBadge')}
            </span>
          </span>
        </div>
        <h1 className={styles.title}>{t('history.title')}</h1>
        <p className={styles.subtitle}>{t('history.subtitle')}</p>
      </header>

      <div className={styles.controlsLayout}>
        <section
          className={styles.panel}
          aria-labelledby="cin-search-heading"
        >
          <div className={styles.panelHeader}>
            <h2 id="cin-search-heading" className={styles.panelTitle}>
              <FolderSearch size={18} aria-hidden="true" />
              <span>{t('history.searchTitle')}</span>
            </h2>
            <button
              type="button"
              className={styles.toggleRegisterBtn}
              onClick={() => {
                setShowRegisterForm((prev) => !prev);
                setRegError('');
                setRegSuccess('');
              }}
              aria-expanded={showRegisterForm}
            >
              <UserPlus size={15} aria-hidden="true" />
              <span>
                {showRegisterForm
                  ? t('history.closeForm')
                  : t('history.newPatient')}
              </span>
            </button>
          </div>

          <form
            className={styles.searchForm}
            onSubmit={handleSearchSubmit}
            noValidate
          >
            <div className={styles.searchInputWrap}>
              <label htmlFor="cin-search-input" className="visually-hidden">
                {t('history.cinAria')}
              </label>
              <Search
                size={16}
                className={styles.searchIcon}
                aria-hidden="true"
              />
              <input
                id="cin-search-input"
                type="text"
                value={searchCin}
                onChange={(e) => setSearchCin(e.target.value.toUpperCase())}
                placeholder={t('history.searchPlaceholder')}
                autoComplete="off"
                maxLength={32}
                disabled={isSearching}
                className={styles.searchInput}
              />
            </div>

            <button
              type="submit"
              className={styles.primaryBtn}
              disabled={isSearching}
            >
              {isSearching ? (
                <>
                  <span className={styles.spinner} aria-hidden="true" />
                  <span>{t('history.searching')}</span>
                </>
              ) : (
                <>
                  <Search size={16} aria-hidden="true" />
                  <span>{t('history.consultDossier')}</span>
                </>
              )}
            </button>
          </form>

          {demoCinShortcuts.length > 0 && (
            <div className={styles.shortcutsRow}>
              <span className={styles.shortcutsLabel}>
                {t('history.demoShortcuts')}
              </span>
              <div className={styles.shortcutChips}>
                {demoCinShortcuts.map((item) => (
                  <button
                    key={item.cin}
                    type="button"
                    className={`${styles.chipBtn} ${
                      historyData?.patient?.cin === item.cin
                        ? styles.chipBtnActive
                        : ''
                    }`}
                    onClick={() => loadHistoryForCin(item.cin)}
                    disabled={isSearching}
                  >
                    <code className={styles.chipCode}>{item.cin}</code>
                    <span>{item.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {searchError && (
            <div className={styles.errorBox} role="alert">
              <AlertCircle
                size={18}
                className={styles.alertIcon}
                aria-hidden="true"
              />
              <span>{searchError}</span>
            </div>
          )}
        </section>

        {showRegisterForm && (
          <section
            className={styles.panel}
            aria-labelledby="register-patient-heading"
          >
            <h2 id="register-patient-heading" className={styles.panelTitle}>
              <UserPlus size={18} aria-hidden="true" />
              <span>{t('history.registerTitle')}</span>
            </h2>
            <p className={styles.panelHint}>{t('history.registerHint')}</p>

            {regError && (
              <div className={styles.errorBox} role="alert">
                <AlertCircle
                  size={18}
                  className={styles.alertIcon}
                  aria-hidden="true"
                />
                <span>{regError}</span>
              </div>
            )}

            {regSuccess && (
              <div className={styles.successBox} role="status">
                <CheckCircle2
                  size={18}
                  className={styles.alertIcon}
                  aria-hidden="true"
                />
                <span>{regSuccess}</span>
              </div>
            )}

            <form
              className={styles.registerForm}
              onSubmit={handleRegisterSubmit}
              noValidate
            >
              <div className={styles.field}>
                <label htmlFor="register-cin" className={styles.label}>
                  {t('history.cinLabel')}
                </label>
                <input
                  id="register-cin"
                  type="text"
                  value={regCin}
                  onChange={(e) => setRegCin(e.target.value.toUpperCase())}
                  placeholder="Ex. D145678912"
                  maxLength={32}
                  disabled={isRegistering}
                  className={styles.textInput}
                  required
                />
              </div>

              <div className={styles.field}>
                <label htmlFor="register-name" className={styles.label}>
                  {t('history.fullNameLabel')}
                </label>
                <input
                  id="register-name"
                  type="text"
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder={t('history.fullNamePlaceholder')}
                  maxLength={200}
                  disabled={isRegistering}
                  className={styles.textInput}
                  required
                />
              </div>

              <button
                type="submit"
                className={styles.primaryBtn}
                disabled={isRegistering}
              >
                {isRegistering ? (
                  <>
                    <span className={styles.spinner} aria-hidden="true" />
                    <span>{t('history.registering')}</span>
                  </>
                ) : (
                  <>
                    <UserPlus size={16} aria-hidden="true" />
                    <span>{t('history.registerSubmit')}</span>
                  </>
                )}
              </button>
            </form>
          </section>
        )}
      </div>

      {historyData && (
        <section
          className={styles.patientSection}
          aria-labelledby="patient-dossier-heading"
        >
          <div className={styles.patientBanner}>
            <div className={styles.patientIdentity}>
              <span className={styles.patientAvatar} aria-hidden="true">
                <User size={22} />
              </span>
              <div>
                <h2
                  id="patient-dossier-heading"
                  className={styles.patientName}
                >
                  {historyData.patient.full_name}
                </h2>
                <div className={styles.patientMeta}>
                  <span>
                    CIN :{' '}
                    <code className={styles.inlineCode}>
                      {historyData.patient.cin}
                    </code>
                  </span>
                  <span>·</span>
                  <span>
                    {t('analyze.dossierNumber', { id: historyData.patient.id })}
                  </span>
                  <span>·</span>
                  <span>
                    {historyData.total_analyses > 1
                      ? t('history.analysisCountMany', {
                          count: historyData.total_analyses,
                        })
                      : t('history.analysisCountOne', {
                          count: historyData.total_analyses,
                        })}
                  </span>
                </div>
              </div>
            </div>

            <Link
              to={`/analyze?cin=${encodeURIComponent(historyData.patient.cin)}`}
              className={styles.secondaryLinkBtn}
            >
              <Microscope size={16} aria-hidden="true" />
              <span>{t('history.newAnalysis')}</span>
            </Link>
          </div>

          {historyData.analyses.length > 0 && (
            <div className={styles.filtersBar}>
              <div className={styles.filterGroup}>
                <label htmlFor="stage-filter" className={styles.filterLabel}>
                  <Filter size={14} aria-hidden="true" />
                  <span>{t('history.stageFilterLabel')}</span>
                </label>
                <select
                  id="stage-filter"
                  value={stageFilter}
                  onChange={(e) => setStageFilter(e.target.value)}
                  className={styles.selectInput}
                >
                  <option value="all">{t('history.allStages')}</option>
                  {Object.values(DR_GRADES).map((baseItem) => {
                    const item = getLocalizedGrade(baseItem.grade) || baseItem;
                    return (
                      <option key={item.grade} value={String(item.grade)}>
                        {t('common.stage', { grade: item.grade })} — {item.label}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div className={styles.filterGroup}>
                <label
                  htmlFor="validation-filter"
                  className={styles.filterLabel}
                >
                  <span>{t('history.validationFilterLabel')}</span>
                </label>
                <select
                  id="validation-filter"
                  value={validationFilter}
                  onChange={(e) => setValidationFilter(e.target.value)}
                  className={styles.selectInput}
                >
                  <option value="all">{t('history.allValidations')}</option>
                  <option value="validated">{t('history.validatedOnly')}</option>
                  <option value="pending">{t('history.pendingOnly')}</option>
                </select>
              </div>

              <span className={styles.filterCount}>
                {t('history.displayedCount', {
                  shown: filteredAnalyses.length,
                  total: historyData.analyses.length,
                })}
              </span>
            </div>
          )}

          {historyData.analyses.length === 0 ? (
            <div className={styles.emptyState}>
              <ClipboardList size={28} aria-hidden="true" />
              <p className={styles.emptyTitle}>{t('history.emptyTitle')}</p>
              <p className={styles.emptyText}>{t('history.emptyText')}</p>
              <Link
                to={`/analyze?cin=${encodeURIComponent(historyData.patient.cin)}`}
                className={styles.primaryBtn}
              >
                <Microscope size={16} aria-hidden="true" />
                <span>{t('history.launchAnalysis')}</span>
              </Link>
            </div>
          ) : filteredAnalyses.length === 0 ? (
            <div className={styles.emptyState}>
              <Filter size={24} aria-hidden="true" />
              <p className={styles.emptyTitle}>{t('history.noMatchTitle')}</p>
              <button
                type="button"
                className={styles.secondaryLinkBtn}
                onClick={() => {
                  setStageFilter('all');
                  setValidationFilter('all');
                }}
              >
                {t('history.resetFilters')}
              </button>
            </div>
          ) : (
            <ul className={styles.analysesList}>
              {filteredAnalyses.map((analysis) => {
                const aiInfo = getLocalizedGrade(analysis.predicted_grade);
                const valInfo =
                  analysis.validated_grade !== null
                    ? getLocalizedGrade(analysis.validated_grade)
                    : null;
                const isCorrected =
                  analysis.validated_grade !== null &&
                  analysis.validated_grade !== analysis.predicted_grade;
                const isExpanded = expandedId === analysis.id;

                return (
                  <li key={analysis.id} className={styles.analysisCard}>
                    <div className={styles.analysisCardHeader}>
                      <div className={styles.analysisDateGroup}>
                        <span className={styles.analysisId}>
                          {t('history.examNumber', { id: analysis.id })}
                        </span>
                        <span className={styles.analysisDate}>
                          <Calendar size={14} aria-hidden="true" />
                          <span>
                            {formatDateTime(analysis.analyzed_at, locale)}
                          </span>
                        </span>
                      </div>

                      <div className={styles.cardHeaderActions}>
                        <button
                          type="button"
                          className={styles.detailsToggleBtn}
                          onClick={() => toggleDetails(analysis.id)}
                          aria-expanded={isExpanded}
                        >
                          <span>
                            {isExpanded
                              ? t('history.hideDetails')
                              : t('history.showDetails')}
                          </span>
                          {isExpanded ? (
                            <ChevronUp size={15} aria-hidden="true" />
                          ) : (
                            <ChevronDown size={15} aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div className={styles.gradesComparison}>
                      <div className={styles.gradeBox}>
                        <span className={styles.gradeBoxLabel}>
                          {t('history.aiOriginal')}
                        </span>
                        <div className={styles.gradeBoxValueRow}>
                          <span
                            className={`${styles.severityBadge} ${
                              SEVERITY_BADGE_CLASS[aiInfo?.severity || 'none']
                            }`}
                          >
                            {t('common.stage', {
                              grade: analysis.predicted_grade,
                            })}{' '}
                            — {aiInfo?.label || '?'}
                          </span>
                          <span className={styles.confidenceMeta}>
                            {t('history.confidence', {
                              pct: formatPercent(analysis.confidence),
                            })}
                          </span>
                        </div>
                      </div>

                      <div className={styles.gradeBox}>
                        <span className={styles.gradeBoxLabel}>
                          {t('history.medicalValidation')}
                        </span>
                        {valInfo ? (
                          <div className={styles.gradeBoxValueRow}>
                            <span
                              className={`${styles.severityBadge} ${
                                SEVERITY_BADGE_CLASS[valInfo.severity]
                              }`}
                            >
                              {t('common.stage', {
                                grade: analysis.validated_grade,
                              })}{' '}
                              — {valInfo.label}
                            </span>
                            <span
                              className={
                                isCorrected
                                  ? styles.statusCorrected
                                  : styles.statusConfirmed
                              }
                            >
                              {isCorrected
                                ? t('common.corrected')
                                : t('common.confirmed')}
                            </span>
                          </div>
                        ) : (
                          <div className={styles.gradeBoxValueRow}>
                            <span className={styles.statusPending}>
                              <Clock size={14} aria-hidden="true" />
                              <span>{t('common.pendingValidation')}</span>
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    {analysis.notes && (
                      <p className={styles.notesBox}>
                        <strong>{t('history.observations')}</strong>{' '}
                        {analysis.notes}
                      </p>
                    )}

                    {isExpanded && (
                      <div className={styles.detailsDrawer}>
                        <dl className={styles.detailsGrid}>
                          <div>
                            <dt>{t('history.modelVersion')}</dt>
                            <dd>
                              <code className={styles.inlineCode}>
                                {analysis.model_version}
                              </code>
                            </dd>
                          </div>
                          <div>
                            <dt>{t('history.analysisDate')}</dt>
                            <dd>
                              {formatDateTime(analysis.analyzed_at, locale)}
                            </dd>
                          </div>
                          <div>
                            <dt>{t('history.validationDate')}</dt>
                            <dd>
                              {analysis.validated_at
                                ? formatDateTime(analysis.validated_at, locale)
                                : t('history.notValidatedYet')}
                            </dd>
                          </div>
                          <div>
                            <dt>{t('history.pdfSection')}</dt>
                            <dd className={styles.pdfCell}>
                              {loadingDetailId === analysis.id && (
                                <span className={styles.pdfHint}>
                                  {t('history.loadingDocs')}
                                </span>
                              )}

                              {detailsByAnalysisId[analysis.id]?.prescriptions
                                ?.length > 0 && (
                                <ul className={styles.savedDocsList}>
                                  {detailsByAnalysisId[
                                    analysis.id
                                  ].prescriptions.map((doc) => {
                                    const isCancelled =
                                      doc.status === 'cancelled';
                                    return (
                                      <li key={doc.id}>
                                        <button
                                          type="button"
                                          className={styles.pdfDownloadBtn}
                                          onClick={() =>
                                            handleDownloadDocumentPdf(
                                              analysis.id,
                                              doc
                                            )
                                          }
                                          disabled={
                                            isCancelled ||
                                            downloadingDocId === doc.id
                                          }
                                        >
                                          <Download
                                            size={14}
                                            aria-hidden="true"
                                          />
                                          <span>
                                            {downloadingDocId === doc.id
                                              ? t('history.downloading')
                                              : t('history.downloadPdf', {
                                                  ref: doc.reference,
                                                })}
                                          </span>
                                        </button>
                                      </li>
                                    );
                                  })}
                                </ul>
                              )}

                              {pdfErrorByAnalysisId[analysis.id] && (
                                <span
                                  className={styles.pdfErrorText}
                                  role="alert"
                                >
                                  {pdfErrorByAnalysisId[analysis.id]}
                                </span>
                              )}

                              {analysis.validated_grade !== null ? (
                                <Link
                                  to={`/reports?cin=${encodeURIComponent(
                                    historyData.patient.cin
                                  )}&analysisId=${analysis.id}`}
                                  className={styles.reportActionLink}
                                >
                                  <FileText size={14} aria-hidden="true" />
                                  <span>{t('history.writeReport')}</span>
                                </Link>
                              ) : (
                                <span className={styles.pdfHint}>
                                  <FileText size={14} aria-hidden="true" />
                                  <span>{t('history.validateFirstHint')}</span>
                                </span>
                              )}
                            </dd>
                          </div>
                        </dl>

                        <div className={styles.validationDrawerSection}>
                          <MedicalValidationPanel
                            analysis={analysis}
                            patientCin={historyData.patient.cin}
                            onValidated={handleAnalysisValidated}
                            compact
                          />
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
