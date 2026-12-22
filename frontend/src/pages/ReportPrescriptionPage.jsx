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
import { getGradeInfo } from '../constants/drGrades';
import { useAuth } from '../hooks/useAuth';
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

function formatDateOnly(isoDate) {
  if (!isoDate) {
    return 'Non spécifiée';
  }
  const date = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(date.getTime())) {
    return isoDate;
  }
  return new Intl.DateTimeFormat('fr-FR', {
    dateStyle: 'long',
  }).format(date);
}

export default function ReportPrescriptionPage() {
  const { token, doctor, handleSessionExpired } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const nextItemIdRef = useRef(1);

  const initialCinParam = searchParams.get('cin') || '';
  const initialAnalysisIdParam = searchParams.get('analysisId') || '';

  // Step 1: Patient & validated exam selection
  const [cinInput, setCinInput] = useState(normalizeCin(initialCinParam));
  const [isLoadingPatient, setIsLoadingPatient] = useState(false);
  const [patientError, setPatientError] = useState('');
  const [patientHistory, setPatientHistory] = useState(null);
  const [selectedAnalysisId, setSelectedAnalysisId] = useState('');

  // Step 2: Doctor-authored clinical report & prescription form (NO automatic treatment)
  const [diagnosisNote, setDiagnosisNote] = useState('');
  const [recommendations, setRecommendations] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [items, setItems] = useState([]);
  const [formError, setFormError] = useState('');

  // Step 3: Preview & confirmation
  const [isPreviewMode, setIsPreviewMode] = useState(false);
  const [isConfirmedCheckbox, setIsConfirmedCheckbox] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isPreviewingPdf, setIsPreviewingPdf] = useState(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [savedDocument, setSavedDocument] = useState(null);

  useEffect(() => {
    document.title = 'Rapport & Ordonnance | Sweet Eyes';
  }, []);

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
          err instanceof Error
            ? err.message
            : 'Impossible de charger ce dossier patient.'
        );
      } finally {
        setIsLoadingPatient(false);
      }
    },
    [handleSessionExpired, navigate, token]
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
      setFormError(
        'Veuillez sélectionner un patient et un examen avant de prévisualiser le document.'
      );
      return;
    }

    if (!isSelectedExamValidated) {
      setFormError(
        "Cet examen n'a pas encore de stade validé par un médecin. Seuls les examens validés peuvent faire l'objet d'un rapport officiel."
      );
      return;
    }

    if (!diagnosisNote.trim()) {
      setFormError(
        'Veuillez saisir vos observations cliniques avant de prévisualiser le rapport.'
      );
      return;
    }

    const hasIncompleteItem = items.some((item) => !item.item_name.trim());
    if (hasIncompleteItem) {
      setFormError(
        'Chaque ligne ajoutée à l’ordonnance doit comporter le nom du médicament ou de l’examen prescrit (ou supprimez la ligne vide).'
      );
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
        err instanceof Error
          ? err.message
          : "Impossible de générer l'aperçu PDF brouillon."
      );
    } finally {
      setIsPreviewingPdf(false);
    }
  };

  const handleConfirmAndGenerate = async () => {
    if (!isConfirmedCheckbox) {
      setSubmitError(
        'Veuillez cocher la case de confirmation médicale avant de valider.'
      );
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
        err instanceof Error
          ? err.message
          : "Une erreur est survenue lors de l'enregistrement du document."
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
        err instanceof Error
          ? err.message
          : 'Impossible de télécharger le PDF officiel.'
      );
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const aiInfo = selectedAnalysis
    ? getGradeInfo(selectedAnalysis.predicted_grade)
    : null;
  const validatedInfo = isSelectedExamValidated
    ? getGradeInfo(selectedAnalysis.validated_grade)
    : null;

  return (
    <div className={styles.page}>
      <header className={`${styles.header} ${styles.noPrint}`}>
        <div className={styles.headerTop}>
          <span className={styles.badge}>
            <FileText size={15} aria-hidden="true" />
            <span>Rapport médical &amp; Ordonnance (US13)</span>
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
            <span>Retour à l&apos;historique</span>
          </Link>
        </div>
        <h1 className={styles.title}>
          Rédiger un rapport médical ou une ordonnance
        </h1>
        <p className={styles.subtitle}>
          Sélectionnez un dossier patient et un examen validé, rédigez vos
          observations et prescriptions manuellement, puis prévisualisez et
          confirmez le document.
        </p>
      </header>

      <aside
        className={`${styles.noAutoBanner} ${styles.noPrint}`}
        aria-label="Règle de responsabilité médicale"
      >
        <ShieldAlert size={18} className={styles.bannerIcon} aria-hidden="true" />
        <span>
          <strong>Aucun traitement automatique :</strong> Sweet Eyes ne propose
          et ne pré-remplit aucun médicament. Toute observation, recommandation
          ou ordonnance est rédigée et validée exclusivement par le médecin
          connecté.
        </span>
      </aside>

      {!isPreviewMode ? (
        <>
          <section
            className={styles.panel}
            aria-labelledby="step1-patient-heading"
          >
            <h2 id="step1-patient-heading" className={styles.sectionTitle}>
              1. Patient et examen validé
            </h2>

            <form
              className={styles.searchForm}
              onSubmit={handlePatientSearch}
              noValidate
            >
              <div className={styles.searchInputWrap}>
                <label htmlFor="report-cin-input" className="visually-hidden">
                  CIN du patient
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
                  placeholder="Rechercher un patient par CIN (ex. R123456780)"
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
                {isLoadingPatient ? 'Chargement...' : 'Charger le dossier'}
              </button>
            </form>

            {demoShortcuts.length > 0 && (
              <div className={styles.shortcutsRow}>
                <span className={styles.shortcutsLabel}>
                  Dossiers accessibles :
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
                    Signataire : <strong>{doctor?.full_name}</strong> (
                    {doctor?.specialty})
                  </span>
                </div>

                {patientHistory.analyses.length === 0 ? (
                  <div className={styles.warningBox} role="status">
                    <AlertTriangle size={18} className={styles.alertIcon} aria-hidden="true" />
                    <span>
                      Ce patient n&apos;a pas encore d&apos;examen enregistré.
                      Effectuez d&apos;abord une analyse et sa validation
                      médicale.
                    </span>
                  </div>
                ) : (
                  <div className={styles.field}>
                    <label htmlFor="analysis-select" className={styles.label}>
                      Examen rétinien de référence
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
                            ? `Validé : Stade ${analysis.validated_grade}`
                            : 'Non validé';
                        return (
                          <option key={analysis.id} value={String(analysis.id)}>
                            Examen #{analysis.id} —{' '}
                            {formatDateTime(analysis.analyzed_at)} (IA : Stade{' '}
                            {analysis.predicted_grade} | {valStatus})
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
                      L&apos;examen #{selectedAnalysis.id} est encore en attente
                      de validation médicale. Veuillez d&apos;abord confirmer ou
                      corriger le stade prédit par l&apos;IA (US20) avant de
                      générer un rapport officiel.
                    </span>
                  </div>
                )}

                {selectedAnalysis && isSelectedExamValidated && (
                  <div className={styles.examSummaryBar}>
                    <span>
                      <strong>Stade IA :</strong> Stade{' '}
                      {selectedAnalysis.predicted_grade} ({aiInfo?.label})
                    </span>
                    <span>·</span>
                    <span>
                      <strong>Stade validé :</strong> Stade{' '}
                      {selectedAnalysis.validated_grade} ({validatedInfo?.label}
                      )
                    </span>
                    {selectedAnalysis.notes && (
                      <>
                        <span>·</span>
                        <span>
                          <strong>Notes d&apos;examen :</strong>{' '}
                          {selectedAnalysis.notes}
                        </span>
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
            noValidate
            aria-labelledby="step2-form-heading"
          >
            <h2 id="step2-form-heading" className={styles.sectionTitle}>
              2. Observations cliniques et ordonnance
            </h2>

            {formError && (
              <div className={styles.errorBox} role="alert">
                <AlertCircle size={18} className={styles.alertIcon} aria-hidden="true" />
                <span>{formError}</span>
              </div>
            )}

            <div className={styles.field}>
              <label htmlFor="diagnosis-note" className={styles.label}>
                Observations cliniques / Conclusion médicale{' '}
                <span className={styles.required}>*</span>
              </label>
              <textarea
                id="diagnosis-note"
                rows={4}
                value={diagnosisNote}
                onChange={(e) => setDiagnosisNote(e.target.value)}
                placeholder="Ex. Rétinopathie diabétique non proliférante sévère confirmée à l'examen du fond d'œil. Contrôle OCT maculaire recommandé..."
                className={styles.textarea}
                required
              />
            </div>

            <div className={styles.field}>
              <label htmlFor="recommendations" className={styles.label}>
                Instructions et recommandations au patient
              </label>
              <textarea
                id="recommendations"
                rows={3}
                value={recommendations}
                onChange={(e) => setRecommendations(e.target.value)}
                placeholder="Ex. Consulter rapidement en cas de baisse brutale de l'acuité visuelle. Maintenir l'équilibre glycémique et tensionnel..."
                className={styles.textarea}
              />
            </div>

            <div className={styles.dateRow}>
              <div className={styles.field}>
                <label htmlFor="follow-up-date" className={styles.label}>
                  <Calendar size={14} aria-hidden="true" /> Date de suivi
                  recommandée (optionnel)
                </label>
                <input
                  id="follow-up-date"
                  type="date"
                  value={followUpDate}
                  onChange={(e) => setFollowUpDate(e.target.value)}
                  className={styles.input}
                />
              </div>
            </div>

            <div className={styles.itemsSection}>
              <div className={styles.itemsHeader}>
                <div>
                  <h3 className={styles.itemsTitle}>
                    <Pill size={17} aria-hidden="true" />
                    <span>Médicaments / Examens prescrits (optionnel)</span>
                  </h3>
                  <p className={styles.itemsHint}>
                    Ajoutez manuellement chaque ligne d&apos;ordonnance
                    (médicament ou examen complémentaire, posologie et durée).
                  </p>
                </div>
                <button
                  type="button"
                  className={styles.addItemBtn}
                  onClick={handleAddItem}
                >
                  <Plus size={16} aria-hidden="true" />
                  <span>Ajouter une ligne</span>
                </button>
              </div>

              {items.length === 0 ? (
                <p className={styles.emptyItemsNote}>
                  Aucune ligne de prescription ajoutée (le document sera généré
                  comme rapport médical clinique, ou cliquez sur « Ajouter une
                  ligne » pour rédiger une ordonnance).
                </p>
              ) : (
                <ul className={styles.itemsList}>
                  {items.map((item, idx) => (
                    <li key={item.id} className={styles.itemCard}>
                      <div className={styles.itemCardTop}>
                        <span className={styles.itemIndex}>
                          Ligne #{idx + 1}
                        </span>
                        <button
                          type="button"
                          className={styles.removeItemBtn}
                          onClick={() => handleRemoveItem(item.id)}
                          aria-label={`Supprimer la ligne ${idx + 1}`}
                        >
                          <Trash2 size={15} aria-hidden="true" />
                          <span>Supprimer</span>
                        </button>
                      </div>

                      <div className={styles.itemGrid}>
                        <div className={`${styles.field} ${styles.itemNameCol}`}>
                          <label
                            htmlFor={`item-name-${item.id}`}
                            className={styles.smallLabel}
                          >
                            Médicament ou examen prescrit{' '}
                            <span className={styles.required}>*</span>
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
                            placeholder="Ex. Larmes artificielles / Examen OCT maculaire"
                            className={styles.input}
                            required
                          />
                        </div>

                        <div className={styles.field}>
                          <label
                            htmlFor={`item-dosage-${item.id}`}
                            className={styles.smallLabel}
                          >
                            Posologie / Dosage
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
                            placeholder="Ex. 0,15 % / 1 goutte"
                            className={styles.input}
                          />
                        </div>

                        <div className={styles.field}>
                          <label
                            htmlFor={`item-freq-${item.id}`}
                            className={styles.smallLabel}
                          >
                            Fréquence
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
                            placeholder="Ex. 3 fois par jour"
                            className={styles.input}
                          />
                        </div>

                        <div className={styles.field}>
                          <label
                            htmlFor={`item-duration-${item.id}`}
                            className={styles.smallLabel}
                          >
                            Durée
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
                            placeholder="Ex. 30 jours"
                            className={styles.input}
                          />
                        </div>

                        <div className={`${styles.field} ${styles.itemFullCol}`}>
                          <label
                            htmlFor={`item-inst-${item.id}`}
                            className={styles.smallLabel}
                          >
                            Instructions particulières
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
                            placeholder="Ex. 1 goutte dans chaque œil matin, midi et soir"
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
                <span>Prévisualiser avant confirmation</span>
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
              3. Prévisualisation et confirmation du document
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
              <span>Modifier le formulaire</span>
            </button>
          </div>

          <article className={styles.documentSheet}>
            <header className={styles.docHeader}>
              <div>
                <p className={styles.docBrand}>Sweet Eyes — Dépistage Rétinien</p>
                <h3 className={styles.docTitle}>
                  {items.length > 0
                    ? 'Rapport Médical & Ordonnance'
                    : 'Rapport Médical de Consultation'}
                </h3>
              </div>
              <div className={styles.docMetaRight}>
                <p>
                  Date :{' '}
                  <strong>
                    {new Intl.DateTimeFormat('fr-FR', {
                      dateStyle: 'long',
                    }).format(new Date())}
                  </strong>
                </p>
                {savedDocument?.snapshot?.reference && (
                  <p>
                    Référence :{' '}
                    <code className={styles.docCode}>
                      {savedDocument.snapshot.reference}
                    </code>
                  </p>
                )}
              </div>
            </header>

            <div className={styles.docPartiesGrid}>
              <div className={styles.docPartyBox}>
                <h4>Médecin signataire</h4>
                <p className={styles.docStrong}>{doctor?.full_name}</p>
                <p>{doctor?.specialty}</p>
                <p className={styles.docMuted}>{doctor?.email}</p>
              </div>
              <div className={styles.docPartyBox}>
                <h4>Patient</h4>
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
                  Examen #{selectedAnalysis?.id} du{' '}
                  {formatDateTime(selectedAnalysis?.analyzed_at)}
                </p>
              </div>
            </div>

            <div className={styles.docBlock}>
              <h4>Évaluation rétinienne</h4>
              <div className={styles.docEvalGrid}>
                <div>
                  <span className={styles.docLabel}>Prédiction IA initiale</span>
                  <p>
                    Stade {selectedAnalysis?.predicted_grade} — {aiInfo?.label}
                  </p>
                </div>
                <div>
                  <span className={styles.docLabel}>
                    Stade validé par le médecin
                  </span>
                  <p className={styles.docStrong}>
                    Stade {selectedAnalysis?.validated_grade} —{' '}
                    {validatedInfo?.label}
                  </p>
                </div>
              </div>
            </div>

            <div className={styles.docBlock}>
              <h4>Observations cliniques</h4>
              <p className={styles.docParagraph}>{diagnosisNote}</p>
            </div>

            {items.length > 0 && (
              <div className={styles.docBlock}>
                <h4>Ordonnance / Prescriptions</h4>
                <div className={styles.docTableWrap}>
                  <table className={styles.docTable}>
                    <thead>
                      <tr>
                        <th>Médicament / Examen</th>
                        <th>Posologie</th>
                        <th>Fréquence</th>
                        <th>Durée</th>
                        <th>Instructions</th>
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
                <h4>Recommandations et instructions au patient</h4>
                <p className={styles.docParagraph}>{recommendations}</p>
              </div>
            )}

            <div className={styles.docFooterMeta}>
              <p>
                <strong>Date de suivi recommandée :</strong>{' '}
                {formatDateOnly(followUpDate)}
              </p>
              <p className={styles.docDisclaimer}>
                Document généré par le prototype académique Sweet Eyes à partir
                d&apos;un examen validé par le clinicien. Aucune prescription
                automatique n&apos;est générée par l&apos;IA.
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
                    ? 'Ordonnance enregistrée'
                    : 'Rapport médical enregistré'}{' '}
                  avec succès
                  {savedDocument.snapshot?.reference
                    ? ` (réf. ${savedDocument.snapshot.reference})`
                    : ''}
                  . Vous pouvez maintenant l&apos;imprimer ou l&apos;enregistrer
                  en PDF.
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
                <span>
                  Je confirme avoir vérifié l&apos;identité du patient, le stade
                  validé et rédigé personnellement ces observations et
                  prescriptions.
                </span>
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
                        ? 'Enregistrement en cours...'
                        : 'Confirmer et enregistrer le document'}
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
                        ? 'Génération du brouillon...'
                        : 'Aperçu PDF brouillon'}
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
                      ? 'Téléchargement du PDF...'
                      : 'Télécharger le PDF officiel'}
                  </span>
                </button>
              )}

              <button
                type="button"
                className={styles.secondaryBtn}
                onClick={() => window.print()}
              >
                <Printer size={16} aria-hidden="true" />
                <span>Imprimer la page</span>
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
