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
import { DR_GRADES, getGradeInfo } from '../constants/drGrades';
import { useAuth } from '../hooks/useAuth';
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

function formatDateTime(isoString) {
  if (!isoString) {
    return '—';
  }
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }
  return new Intl.DateTimeFormat('fr-FR', {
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
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialCinParam = searchParams.get('cin') || '';

  // Search state
  const [searchCin, setSearchCin] = useState(normalizeCin(initialCinParam));
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [historyData, setHistoryData] = useState(null);

  // Registration state
  const [showRegisterForm, setShowRegisterForm] = useState(false);
  const [regCin, setRegCin] = useState('');
  const [regName, setRegName] = useState('');
  const [isRegistering, setIsRegistering] = useState(false);
  const [regError, setRegError] = useState('');
  const [regSuccess, setRegSuccess] = useState('');

  // History filters & details state
  const [stageFilter, setStageFilter] = useState('all');
  const [validationFilter, setValidationFilter] = useState('all');
  const [expandedId, setExpandedId] = useState(null);
  const [detailsByAnalysisId, setDetailsByAnalysisId] = useState({});
  const [loadingDetailId, setLoadingDetailId] = useState(null);
  const [downloadingDocId, setDownloadingDocId] = useState(null);
  const [pdfErrorByAnalysisId, setPdfErrorByAnalysisId] = useState({});

  useEffect(() => {
    document.title = 'Historique patients | Sweet Eyes';
  }, []);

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
          err instanceof Error
            ? err.message
            : "Impossible de charger l'historique du patient."
        );
      } finally {
        setIsSearching(false);
      }
    },
    [token, handleSessionExpired, navigate, setSearchParams]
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
      setRegError('Veuillez renseigner le nom complet du patient.');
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
          ? `Patient « ${patient.full_name} » (CIN ${patient.cin}) enregistré avec succès.`
          : `Le dossier de « ${patient.full_name} » (CIN ${patient.cin}) existait déjà et a été chargé.`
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
        err instanceof Error
          ? err.message
          : "Impossible d'enregistrer ce patient."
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
          err instanceof Error
            ? err.message
            : 'Impossible de télécharger ce PDF.',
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
                ? 'Accès administrateur (tous les dossiers)'
                : 'Accès sécurisé — vos dossiers patients'}
            </span>
          </span>
        </div>
        <h1 className={styles.title}>Historique des analyses par patient</h1>
        <p className={styles.subtitle}>
          Recherchez un dossier patient par son identifiant <strong>CIN</strong>,
          consultez les prédictions IA séparément des validations médicales, ou
          enregistrez un nouveau patient.
        </p>
      </header>

      <div className={styles.controlsLayout}>
        <section
          className={styles.panel}
          aria-labelledby="cin-search-heading"
        >
          <div className={styles.panelHeader}>
            <h2 id="cin-search-heading" className={styles.panelTitle}>
              <FolderSearch size={18} aria-hidden="true" />
              <span>Rechercher un dossier par CIN</span>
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
                {showRegisterForm ? 'Fermer le formulaire' : 'Nouveau patient'}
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
                Identifiant CIN du patient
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
                placeholder="Ex. R123456780"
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
                  <span>Recherche...</span>
                </>
              ) : (
                <>
                  <Search size={16} aria-hidden="true" />
                  <span>Consulter le dossier</span>
                </>
              )}
            </button>
          </form>

          {demoCinShortcuts.length > 0 && (
            <div className={styles.shortcutsRow}>
              <span className={styles.shortcutsLabel}>
                Dossiers de test accessibles :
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
              <span>Enregistrer un nouveau patient</span>
            </h2>
            <p className={styles.panelHint}>
              Le CIN identifie de façon unique le patient (lettres A–Z et
              chiffres 0–9, sans espaces).
            </p>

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
                  CIN du patient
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
                  Nom complet
                </label>
                <input
                  id="register-name"
                  type="text"
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="Ex. Karim BENNANI"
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
                    <span>Enregistrement...</span>
                  </>
                ) : (
                  <>
                    <UserPlus size={16} aria-hidden="true" />
                    <span>Enregistrer le patient</span>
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
                  <span>Dossier #{historyData.patient.id}</span>
                  <span>·</span>
                  <span>
                    {historyData.total_analyses}{' '}
                    {historyData.total_analyses > 1 ? 'analyses' : 'analyse'}
                  </span>
                </div>
              </div>
            </div>

            <Link
              to={`/analyze?cin=${encodeURIComponent(historyData.patient.cin)}`}
              className={styles.secondaryLinkBtn}
            >
              <Microscope size={16} aria-hidden="true" />
              <span>Nouvelle analyse</span>
            </Link>
          </div>

          {historyData.analyses.length > 0 && (
            <div className={styles.filtersBar}>
              <div className={styles.filterGroup}>
                <label htmlFor="stage-filter" className={styles.filterLabel}>
                  <Filter size={14} aria-hidden="true" />
                  <span>Stade :</span>
                </label>
                <select
                  id="stage-filter"
                  value={stageFilter}
                  onChange={(e) => setStageFilter(e.target.value)}
                  className={styles.selectInput}
                >
                  <option value="all">Tous les stades</option>
                  {Object.values(DR_GRADES).map((item) => (
                    <option key={item.grade} value={String(item.grade)}>
                      Stade {item.grade} — {item.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className={styles.filterGroup}>
                <label
                  htmlFor="validation-filter"
                  className={styles.filterLabel}
                >
                  <span>Validation :</span>
                </label>
                <select
                  id="validation-filter"
                  value={validationFilter}
                  onChange={(e) => setValidationFilter(e.target.value)}
                  className={styles.selectInput}
                >
                  <option value="all">Toutes</option>
                  <option value="validated">Validées par un médecin</option>
                  <option value="pending">En attente de validation</option>
                </select>
              </div>

              <span className={styles.filterCount}>
                {filteredAnalyses.length} / {historyData.analyses.length}{' '}
                affichée{filteredAnalyses.length > 1 ? 's' : ''}
              </span>
            </div>
          )}

          {historyData.analyses.length === 0 ? (
            <div className={styles.emptyState}>
              <ClipboardList size={28} aria-hidden="true" />
              <p className={styles.emptyTitle}>
                Aucune analyse enregistrée pour ce patient
              </p>
              <p className={styles.emptyText}>
                Ce dossier patient est prêt. Lancez une analyse rétinienne pour
                y associer un premier examen.
              </p>
              <Link
                to={`/analyze?cin=${encodeURIComponent(historyData.patient.cin)}`}
                className={styles.primaryBtn}
              >
                <Microscope size={16} aria-hidden="true" />
                <span>Lancer une analyse</span>
              </Link>
            </div>
          ) : filteredAnalyses.length === 0 ? (
            <div className={styles.emptyState}>
              <Filter size={24} aria-hidden="true" />
              <p className={styles.emptyTitle}>
                Aucune analyse ne correspond aux filtres sélectionnés
              </p>
              <button
                type="button"
                className={styles.secondaryLinkBtn}
                onClick={() => {
                  setStageFilter('all');
                  setValidationFilter('all');
                }}
              >
                Réinitialiser les filtres
              </button>
            </div>
          ) : (
            <ul className={styles.analysesList}>
              {filteredAnalyses.map((analysis) => {
                const aiInfo = getGradeInfo(analysis.predicted_grade);
                const valInfo =
                  analysis.validated_grade !== null
                    ? getGradeInfo(analysis.validated_grade)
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
                          Examen #{analysis.id}
                        </span>
                        <span className={styles.analysisDate}>
                          <Calendar size={14} aria-hidden="true" />
                          <span>{formatDateTime(analysis.analyzed_at)}</span>
                        </span>
                      </div>

                      <div className={styles.cardHeaderActions}>
                        <button
                          type="button"
                          className={styles.detailsToggleBtn}
                          onClick={() => toggleDetails(analysis.id)}
                          aria-expanded={isExpanded}
                        >
                          <span>{isExpanded ? 'Masquer détails' : 'Détails'}</span>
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
                          Prédiction IA (originale)
                        </span>
                        <div className={styles.gradeBoxValueRow}>
                          <span
                            className={`${styles.severityBadge} ${
                              SEVERITY_BADGE_CLASS[aiInfo?.severity || 'none']
                            }`}
                          >
                            Stade {analysis.predicted_grade} —{' '}
                            {aiInfo?.label || 'Inconnu'}
                          </span>
                          <span className={styles.confidenceMeta}>
                            Confiance : {formatPercent(analysis.confidence)}
                          </span>
                        </div>
                      </div>

                      <div className={styles.gradeBox}>
                        <span className={styles.gradeBoxLabel}>
                          Validation médicale
                        </span>
                        {valInfo ? (
                          <div className={styles.gradeBoxValueRow}>
                            <span
                              className={`${styles.severityBadge} ${
                                SEVERITY_BADGE_CLASS[valInfo.severity]
                              }`}
                            >
                              Stade {analysis.validated_grade} — {valInfo.label}
                            </span>
                            <span
                              className={
                                isCorrected
                                  ? styles.statusCorrected
                                  : styles.statusConfirmed
                              }
                            >
                              {isCorrected ? 'Corrigé' : 'Confirmé'}
                            </span>
                          </div>
                        ) : (
                          <div className={styles.gradeBoxValueRow}>
                            <span className={styles.statusPending}>
                              <Clock size={14} aria-hidden="true" />
                              <span>En attente de validation médecin</span>
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    {analysis.notes && (
                      <p className={styles.notesBox}>
                        <strong>Observations :</strong> {analysis.notes}
                      </p>
                    )}

                    {isExpanded && (
                      <div className={styles.detailsDrawer}>
                        <dl className={styles.detailsGrid}>
                          <div>
                            <dt>Version du modèle IA</dt>
                            <dd>
                              <code className={styles.inlineCode}>
                                {analysis.model_version}
                              </code>
                            </dd>
                          </div>
                          <div>
                            <dt>Date d&apos;analyse</dt>
                            <dd>{formatDateTime(analysis.analyzed_at)}</dd>
                          </div>
                          <div>
                            <dt>Date de validation médicale</dt>
                            <dd>
                              {analysis.validated_at
                                ? formatDateTime(analysis.validated_at)
                                : 'Non encore validé'}
                            </dd>
                          </div>
                          <div>
                            <dt>Rapport / Ordonnance PDF</dt>
                            <dd className={styles.pdfCell}>
                              {loadingDetailId === analysis.id && (
                                <span className={styles.pdfHint}>
                                  Chargement des documents associés...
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
                                              ? 'Téléchargement...'
                                              : `Télécharger PDF (${doc.reference})`}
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
                                  <span>Rédiger un rapport / ordonnance</span>
                                </Link>
                              ) : (
                                <span className={styles.pdfHint}>
                                  <FileText size={14} aria-hidden="true" />
                                  <span>
                                    Validez d&apos;abord le stade ci-dessous
                                    pour rédiger un rapport officiel.
                                  </span>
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
