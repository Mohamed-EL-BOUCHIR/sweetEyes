import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronRight,
  FileText,
  RefreshCw,
  Search,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import AnalysisResult from '../components/AnalysisResult';
import DisclaimerBanner from '../components/DisclaimerBanner';
import ImageEditor from '../components/ImageEditor';
import MedicalValidationPanel from '../components/MedicalValidationPanel';
import ProgressMap from '../components/ProgressMap';
import ReportPrescriptionPage from './ReportPrescriptionPage';
import { useAuth } from '../hooks/useAuth';
import { useLanguage } from '../hooks/useLanguage';
import { createPatientAnalysis } from '../services/analysisService';
import {
  getPatientByCin,
  listPatients,
  normalizeCin,
  registerPatient,
  validateCinFormat,
} from '../services/patientService';
import { predictRetinopathy } from '../services/predictionService';
import { getCroppedRotatedBlob } from '../utils/imageProcessing';
import styles from './AnalyzePage.module.css';

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png']);
const ALLOWED_EXTENSIONS = /\.(jpe?g|png|jfif)$/i;
const ANALYZE_STATE_KEY = 'sweeteyes_analyze_state_v1';

function readAnalyzeSession() {
  try {
    const raw = window.sessionStorage.getItem(ANALYZE_STATE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeAnalyzeSession(state) {
  try {
    window.sessionStorage.setItem(ANALYZE_STATE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage errors (e.g. private browsing restrictions)
  }
}

function clearAnalyzeSession() {
  try {
    window.sessionStorage.removeItem(ANALYZE_STATE_KEY);
    Object.keys(window.sessionStorage)
      .filter((key) => key.startsWith('sweeteyes_report_draft_'))
      .forEach((key) => window.sessionStorage.removeItem(key));
  } catch {
    // Ignore storage errors
  }
}

export default function AnalyzePage() {
  const { token, handleSessionExpired } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const analysisRequestIdRef = useRef(0);
  const fileInputRef = useRef(null);
  const nameInputRef = useRef(null);

  const initialCinParam = searchParams.get('cin') || '';
  const initialSessionRef = useRef(undefined);
  if (initialSessionRef.current === undefined) {
    const stored = readAnalyzeSession();
    const matchesUrl =
      !initialCinParam ||
      !stored?.selectedPatient?.cin ||
      normalizeCin(stored.selectedPatient.cin) === normalizeCin(initialCinParam);
    initialSessionRef.current = matchesUrl ? stored : null;
  }
  const initialSession = initialSessionRef.current;

  const [activeStep, setActiveStep] = useState(
    () => initialSession?.activeStep || 1
  );

  // Step 1: Patient selection or creation
  const [patients, setPatients] = useState([]);
  const [cinInput, setCinInput] = useState(
    () => normalizeCin(initialCinParam) || initialSession?.cinInput || ''
  );
  const [selectedPatient, setSelectedPatient] = useState(
    () => initialSession?.selectedPatient || null
  );
  const [isQuickMode, setIsQuickMode] = useState(
    () => Boolean(initialSession?.isQuickMode)
  );
  const [isCheckingCin, setIsCheckingCin] = useState(false);
  const [patientError, setPatientError] = useState('');

  const [isNewPatientFlow, setIsNewPatientFlow] = useState(false);
  const [newPatientName, setNewPatientName] = useState('');
  const [isCreatingPatient, setIsCreatingPatient] = useState(false);

  // Step 2: Photo upload & crop
  const [imageSrc, setImageSrc] = useState(null);
  const [fileName, setFileName] = useState('');
  const [fileError, setFileError] = useState('');
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [paddingColor, setPaddingColor] = useState('black');
  const [croppedAreaPixels, setCroppedAreaPixels] = useState(null);

  // Step 3 & 4: Result & Doctor Decision
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState(null);
  const [result, setResult] = useState(() => initialSession?.result || null);
  const [savedAnalysis, setSavedAnalysis] = useState(
    () => initialSession?.savedAnalysis || null
  );
  const [isDocumentConfirmed, setIsDocumentConfirmed] = useState(
    () => Boolean(initialSession?.isDocumentConfirmed)
  );

  useEffect(() => {
    writeAnalyzeSession({
      activeStep,
      cinInput,
      selectedPatient,
      isQuickMode,
      result,
      savedAnalysis,
      isDocumentConfirmed,
    });
  }, [
    activeStep,
    cinInput,
    selectedPatient,
    isQuickMode,
    result,
    savedAnalysis,
    isDocumentConfirmed,
  ]);

  useEffect(() => {
    document.title = t('analyze.pageTitle');
  }, [t]);

  useEffect(() => {
    return () => {
      if (imageSrc) {
        URL.revokeObjectURL(imageSrc);
      }
    };
  }, [imageSrc]);

  useEffect(() => {
    if (!token) {
      return undefined;
    }
    const controller = new AbortController();
    listPatients(token, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setPatients(Array.isArray(data) ? data : []);
        }
      })
      .catch((err) => {
        if (err?.status === 401) {
          handleSessionExpired();
          navigate('/login', { replace: true });
        }
      });
    return () => controller.abort();
  }, [token, handleSessionExpired, navigate]);

  const selectExistingPatient = useCallback(
    (patient, { syncUrl = true } = {}) => {
      setSelectedPatient(patient);
      setIsQuickMode(false);
      setCinInput(patient.cin);
      setPatientError('');
      setIsNewPatientFlow(false);
      setNewPatientName('');
      setSavedAnalysis(null);
      if (syncUrl) {
        setSearchParams({ cin: patient.cin }, { replace: true });
      }
      setActiveStep(2);
    },
    [setSearchParams]
  );

  useEffect(() => {
    if (!initialCinParam || !token) {
      return;
    }
    if (
      selectedPatient?.cin &&
      normalizeCin(selectedPatient.cin) === normalizeCin(initialCinParam)
    ) {
      return;
    }
    let cancelled = false;
    setIsCheckingCin(true);
    getPatientByCin(initialCinParam, token)
      .then((patient) => {
        if (!cancelled) {
          selectExistingPatient(patient, { syncUrl: false });
        }
      })
      .catch((err) => {
        if (cancelled) {
          return;
        }
        if (err?.status === 401) {
          handleSessionExpired();
          navigate('/login', { replace: true });
          return;
        }
        if (err?.status === 404) {
          setCinInput(normalizeCin(initialCinParam));
          setIsNewPatientFlow(true);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsCheckingCin(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [
    initialCinParam,
    selectedPatient?.cin,
    token,
    selectExistingPatient,
    handleSessionExpired,
    navigate,
  ]);

  useEffect(() => {
    if (isNewPatientFlow) {
      window.setTimeout(() => {
        nameInputRef.current?.focus();
      }, 40);
    }
  }, [isNewPatientFlow]);

  const matchingPatients = useMemo(() => {
    const query = cinInput.trim().toLowerCase();
    if (!query) {
      return patients.slice(0, 5);
    }
    return patients
      .filter(
        (p) =>
          p.cin.toLowerCase().includes(query) ||
          p.full_name.toLowerCase().includes(query)
      )
      .slice(0, 5);
  }, [patients, cinInput]);

  const handleCheckCinSubmit = async (event) => {
    event.preventDefault();
    setPatientError('');

    const validationErr = validateCinFormat(cinInput);
    if (validationErr) {
      setPatientError(validationErr);
      return;
    }

    const normalized = normalizeCin(cinInput);
    setCinInput(normalized);

    const localMatch = patients.find((p) => p.cin === normalized);
    if (localMatch) {
      selectExistingPatient(localMatch);
      return;
    }

    setIsCheckingCin(true);
    try {
      const found = await getPatientByCin(normalized, token);
      selectExistingPatient(found);
    } catch (err) {
      if (err?.status === 401) {
        handleSessionExpired();
        navigate('/login', { replace: true });
        return;
      }
      if (err?.status === 404) {
        setIsNewPatientFlow(true);
        setPatientError('');
        return;
      }
      setPatientError(
        err instanceof Error ? err.message : t('analyze.loadPatientError')
      );
    } finally {
      setIsCheckingCin(false);
    }
  };

  const handleCreatePatientSubmit = async (event) => {
    event.preventDefault();
    setPatientError('');

    const cinErr = validateCinFormat(cinInput);
    if (cinErr) {
      setPatientError(cinErr);
      return;
    }
    if (!newPatientName.trim()) {
      setPatientError(t('history.missingName'));
      return;
    }

    setIsCreatingPatient(true);
    try {
      const { patient } = await registerPatient(
        { cin: cinInput, fullName: newPatientName },
        token
      );
      setPatients((prev) => {
        const exists = prev.some((p) => p.id === patient.id);
        return exists
          ? prev
          : [
              {
                ...patient,
                total_analyses: 0,
                pending_analyses: 0,
                total_documents: 0,
              },
              ...prev,
            ];
      });
      selectExistingPatient(patient);
    } catch (err) {
      if (err?.status === 401) {
        handleSessionExpired();
        navigate('/login', { replace: true });
        return;
      }
      setPatientError(
        err instanceof Error ? err.message : t('analyze.loadPatientError')
      );
    } finally {
      setIsCreatingPatient(false);
    }
  };

  const handleStartQuickMode = () => {
    setSelectedPatient(null);
    setIsQuickMode(true);
    setPatientError('');
    setSavedAnalysis(null);
    setSearchParams({}, { replace: true });
    setActiveStep(2);
  };

  const handleChangePatient = () => {
    if (isAnalyzing) {
      return;
    }
    setActiveStep(1);
    setIsNewPatientFlow(false);
    setPatientError('');
  };

  const validateClientFile = (file) => {
    if (!file) {
      return t('analyze.noFile');
    }
    if (file.size === 0) {
      return t('analyze.fileEmpty');
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
      return t('analyze.fileTooLarge', { size: sizeMb });
    }
    const mime = (file.type || '').toLowerCase();
    const hasAllowedMime = mime ? ALLOWED_MIME_TYPES.has(mime) : false;
    const hasAllowedExt = ALLOWED_EXTENSIONS.test(file.name || '');

    if (!hasAllowedMime && !(mime === '' && hasAllowedExt)) {
      const detected = mime || file.name?.split('.').pop() || '?';
      return t('analyze.fileUnsupported', { format: detected });
    }
    return '';
  };

  const handleFileSelected = (file) => {
    const validationMessage = validateClientFile(file);
    if (validationMessage) {
      setFileError(validationMessage);
      return;
    }

    analysisRequestIdRef.current += 1;
    setFileError('');
    setAnalysisError(null);
    setResult(null);
    setSavedAnalysis(null);
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setRotation(0);

    const objectUrl = URL.createObjectURL(file);
    setImageSrc((prev) => {
      if (prev) {
        URL.revokeObjectURL(prev);
      }
      return objectUrl;
    });
    setFileName(file.name);
  };

  const handleCropComplete = useCallback((_, pixels) => {
    setCroppedAreaPixels(pixels);
  }, []);

  const handleResetEdits = () => {
    analysisRequestIdRef.current += 1;
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setRotation(0);
    setPaddingColor('black');
    setAnalysisError(null);
    setResult(null);
    setSavedAnalysis(null);
  };

  const handleRotationChange = (nextRotation) => {
    setRotation(nextRotation);
    setResult(null);
    setSavedAnalysis(null);
    setAnalysisError(null);
  };

  const handlePaddingColorChange = (nextColor) => {
    setPaddingColor(nextColor);
    setResult(null);
    setSavedAnalysis(null);
    setAnalysisError(null);
  };

  const handleAnalyze = async () => {
    if (!imageSrc || !croppedAreaPixels) {
      setFileError(t('analyze.imageNotReadyMsg'));
      return;
    }

    const requestId = analysisRequestIdRef.current + 1;
    analysisRequestIdRef.current = requestId;

    setIsAnalyzing(true);
    setAnalysisError(null);
    setResult(null);
    setSavedAnalysis(null);
    setActiveStep(3);

    try {
      const paddingHex = paddingColor === 'white' ? '#ffffff' : '#000000';
      const processedBlob = await getCroppedRotatedBlob(
        imageSrc,
        croppedAreaPixels,
        rotation,
        paddingHex
      );

      if (selectedPatient) {
        const savedPayload = await createPatientAnalysis(
          selectedPatient.id,
          processedBlob,
          fileName || 'fundus-processed.jpg',
          token
        );
        if (analysisRequestIdRef.current !== requestId) {
          return;
        }
        setResult({
          grade: savedPayload.grade,
          confidence: savedPayload.confidence,
          scores: savedPayload.scores,
          inferenceTime: savedPayload.inferenceTime,
        });
        setSavedAnalysis(savedPayload.analysis);
      } else {
        const prediction = await predictRetinopathy(
          processedBlob,
          fileName || 'fundus-processed.jpg',
          token
        );
        if (analysisRequestIdRef.current !== requestId) {
          return;
        }
        setResult(prediction);
      }
    } catch (err) {
      if (analysisRequestIdRef.current !== requestId) {
        return;
      }
      if (err?.status === 401) {
        handleSessionExpired();
        navigate('/login', { replace: true });
        return;
      }
      setAnalysisError({
        kind: err?.kind || 'generic',
        title: err?.title || t('analyze.genericErrorTitle'),
        message:
          err instanceof Error ? err.message : t('analyze.genericErrorMsg'),
        canRetry: err?.canRetry !== false,
      });
    } finally {
      if (analysisRequestIdRef.current === requestId) {
        setIsAnalyzing(false);
      }
    }
  };

  const handleStartNewAnalysis = () => {
    analysisRequestIdRef.current += 1;
    clearAnalyzeSession();
    setImageSrc((prev) => {
      if (prev) {
        URL.revokeObjectURL(prev);
      }
      return null;
    });
    setFileName('');
    setFileError('');
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setRotation(0);
    setResult(null);
    setSavedAnalysis(null);
    setIsDocumentConfirmed(false);
    setAnalysisError(null);
    setSelectedPatient(null);
    setIsQuickMode(false);
    setCinInput('');
    setIsNewPatientFlow(false);
    setNewPatientName('');
    setSearchParams({}, { replace: true });
    setActiveStep(1);
  };

  const progressSteps = useMemo(() => {
    const base = [
      { id: 1, label: t('analyze.step1Label') },
      { id: 2, label: t('analyze.step2Label') },
      { id: 3, label: t('analyze.step3Label') },
    ];
    if (!isQuickMode) {
      base.push({ id: 4, label: t('analyze.step4Label') });
      base.push({ id: 5, label: t('analyze.step5Label') });
    }
    return base;
  }, [isQuickMode, t]);

  const maxReachedStep = useMemo(() => {
    if (
      savedAnalysis?.validated_grade !== null &&
      savedAnalysis?.validated_grade !== undefined
    ) {
      return 5;
    }
    if (savedAnalysis) return 4;
    if (isAnalyzing || result || analysisError) return 3;
    if (selectedPatient || isQuickMode) return 2;
    return 1;
  }, [savedAnalysis, isAnalyzing, result, analysisError, selectedPatient, isQuickMode]);

  const handleStepClick = (stepId) => {
    if (isAnalyzing || isDocumentConfirmed) {
      return;
    }
    setActiveStep(stepId);
  };

  return (
    <div className={styles.page}>
      <header className={`${styles.topBar} ${styles.noPrint}`}>
        <h1 className={styles.pageTitle}>{t('analyze.title')}</h1>
        <ProgressMap
          steps={progressSteps}
          currentStep={activeStep}
          maxReachedStep={maxReachedStep}
          onSelectStep={isDocumentConfirmed ? undefined : handleStepClick}
          ariaLabel={t('analyze.workflowAria')}
        />
      </header>

      {/* Context strip shown on steps 2-5 so the user always knows who they are examining */}
      {activeStep > 1 && (
        <div className={`${styles.contextStrip} ${styles.noPrint}`}>
          <div className={styles.contextIdentity}>
            <UserCheck size={15} className={styles.contextIcon} aria-hidden="true" />
            {selectedPatient ? (
              <strong>{selectedPatient.full_name}</strong>
            ) : (
              <span>{t('analyze.quickModeActive')}</span>
            )}
          </div>
        </div>
      )}

      {/* STEP 1: Select or Create Patient */}
      {activeStep === 1 && (
        <section
          className={styles.stepCardNarrow}
          aria-labelledby="step1-patient-heading"
        >
          {!isNewPatientFlow ? (
            <>
              <div className={styles.stepCardHeader}>
                <h2 id="step1-patient-heading" className={styles.stepHeading}>
                  {t('analyze.whoHeading')}
                </h2>
                <p className={styles.stepHint}>{t('analyze.whoHint')}</p>
              </div>

              {patientError && (
                <div className={styles.errorBox} role="alert">
                  <AlertCircle size={16} aria-hidden="true" />
                  <span>{patientError}</span>
                </div>
              )}

              <form
                className={styles.cinForm}
                onSubmit={handleCheckCinSubmit}
                noValidate
              >
                <div className={styles.searchWrap}>
                  <label htmlFor="wizard-cin-input" className="visually-hidden">
                    {t('analyze.cinInputAria')}
                  </label>
                  <Search
                    size={16}
                    className={styles.searchIcon}
                    aria-hidden="true"
                  />
                  <input
                    id="wizard-cin-input"
                    type="text"
                    autoFocus
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                    value={cinInput}
                    onChange={(e) => {
                      setCinInput(e.target.value.toUpperCase());
                      if (patientError) setPatientError('');
                    }}
                    placeholder={t('analyze.cinPlaceholder')}
                    maxLength={32}
                    disabled={isCheckingCin}
                    className={styles.cinInput}
                  />
                </div>
                <button
                  type="submit"
                  className={styles.primaryBtn}
                  disabled={isCheckingCin}
                >
                  <span>
                    {isCheckingCin
                      ? t('analyze.checkingCin')
                      : t('analyze.checkCinBtn')}
                  </span>
                  <ArrowRight
                    size={16}
                    className="rtl-flip"
                    aria-hidden="true"
                  />
                </button>
              </form>

              {matchingPatients.length > 0 && (
                <div className={styles.existingSection}>
                  <span className={styles.existingTitle}>
                    {t('analyze.existingPatientsLabel')}
                  </span>
                  <ul className={styles.patientPickList}>
                    {matchingPatients.map((patient) => (
                      <li key={patient.id}>
                        <button
                          type="button"
                          className={styles.patientPickRow}
                          onClick={() => selectExistingPatient(patient)}
                        >
                          <div className={styles.patientPickInfo}>
                            <strong>{patient.full_name}</strong>
                            <code className={styles.cinBadge}>
                              {patient.cin}
                            </code>
                          </div>
                          <span className={styles.patientPickAction}>
                            <span>{t('analyze.selectPatientAction')}</span>
                            <ChevronRight
                              size={15}
                              className="rtl-flip"
                              aria-hidden="true"
                            />
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className={styles.skipRow}>
                <button
                  type="button"
                  className={styles.skipLinkBtn}
                  onClick={handleStartQuickMode}
                >
                  {t('analyze.skipPatientLink')}
                </button>
              </div>
            </>
          ) : (
            <form
              className={styles.newPatientForm}
              onSubmit={handleCreatePatientSubmit}
              noValidate
            >
              <div className={styles.newPatientTop}>
                <span className={styles.newPatientBadge}>
                  <UserPlus size={14} aria-hidden="true" />
                  <span>
                    {t('analyze.newPatientDetected', { cin: cinInput })}
                  </span>
                </span>
                <button
                  type="button"
                  className={styles.contextChangeBtn}
                  onClick={() => {
                    setIsNewPatientFlow(false);
                    setPatientError('');
                  }}
                  disabled={isCreatingPatient}
                >
                  {t('analyze.backToCinBtn')}
                </button>
              </div>

              <h2 id="step1-patient-heading" className={styles.stepHeading}>
                {t('history.registerTitle')}
              </h2>
              <p className={styles.stepHint}>{t('analyze.enterNamePrompt')}</p>

              {patientError && (
                <div className={styles.errorBox} role="alert">
                  <AlertCircle size={16} aria-hidden="true" />
                  <span>{patientError}</span>
                </div>
              )}

              <div className={styles.field}>
                <label htmlFor="wizard-patient-name" className={styles.label}>
                  {t('history.fullNameLabel')}
                </label>
                <input
                  ref={nameInputRef}
                  id="wizard-patient-name"
                  type="text"
                  value={newPatientName}
                  onChange={(e) => {
                    setNewPatientName(e.target.value);
                    if (patientError) setPatientError('');
                  }}
                  placeholder={t('history.fullNamePlaceholder')}
                  maxLength={200}
                  disabled={isCreatingPatient}
                  className={styles.textInput}
                  required
                />
              </div>

              <div className={styles.wizardFooterEnd}>
                <button
                  type="submit"
                  className={styles.primaryBtn}
                  disabled={isCreatingPatient}
                >
                  <UserPlus size={16} aria-hidden="true" />
                  <span>
                    {isCreatingPatient
                      ? t('analyze.quickCreateSubmitting')
                      : t('analyze.addAndContinueBtn')}
                  </span>
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      {/* STEP 2: Upload & Frame Retinal Photo */}
      {activeStep === 2 && (
        <ImageEditor
          imageSrc={imageSrc}
          fileName={fileName}
          crop={crop}
          zoom={zoom}
          rotation={rotation}
          paddingColor={paddingColor}
          isAnalyzing={isAnalyzing}
          fileError={fileError}
          fileInputRef={fileInputRef}
          onFileSelected={handleFileSelected}
          onCropChange={setCrop}
          onZoomChange={setZoom}
          onRotationChange={handleRotationChange}
          onPaddingColorChange={handlePaddingColorChange}
          onCropComplete={handleCropComplete}
          onResetEdits={handleResetEdits}
          onAnalyze={handleAnalyze}
        />
      )}

      {/* STEP 3: AI Assessment Result */}
      {activeStep === 3 && (
        <div className={styles.stepStack}>
          <AnalysisResult
            isLoading={isAnalyzing}
            error={analysisError}
            result={result}
            hasImage={Boolean(imageSrc)}
            onRetry={handleAnalyze}
            onReplaceImage={() => setActiveStep(2)}
          />

          {!isAnalyzing && (
            <div className={styles.wizardNavBar}>
              <button
                type="button"
                className={styles.secondaryBtn}
                onClick={() => setActiveStep(2)}
              >
                <ArrowLeft size={16} className="rtl-flip" aria-hidden="true" />
                <span>{t('analyze.backToPhotoBtn')}</span>
              </button>

              <div className={styles.wizardNavRight}>
                {selectedPatient && savedAnalysis ? (
                  <button
                    type="button"
                    className={styles.primaryBtn}
                    onClick={() => setActiveStep(4)}
                  >
                    <span>{t('analyze.continueToDecisionBtn')}</span>
                    <ArrowRight
                      size={16}
                      className="rtl-flip"
                      aria-hidden="true"
                    />
                  </button>
                ) : (
                  result && (
                    <>
                      <button
                        type="button"
                        className={styles.secondaryBtn}
                        onClick={handleChangePatient}
                      >
                        <span>{t('analyze.linkPatientNowBtn')}</span>
                      </button>
                      <button
                        type="button"
                        className={styles.primaryBtn}
                        onClick={handleStartNewAnalysis}
                      >
                        <RefreshCw size={15} aria-hidden="true" />
                        <span>{t('analyze.startAnotherBtn')}</span>
                      </button>
                    </>
                  )
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* STEP 4: Doctor Validation */}
      {activeStep === 4 && savedAnalysis && selectedPatient && (
        <div className={styles.stepStack}>
          <MedicalValidationPanel
            analysis={savedAnalysis}
            patientCin={selectedPatient.cin}
            hideFollowUpLink
            onValidated={(updated) => {
              setSavedAnalysis(updated);
            }}
          />

          <div className={styles.wizardNavBar}>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() => setActiveStep(3)}
            >
              <ArrowLeft size={16} className="rtl-flip" aria-hidden="true" />
              <span>{t('analyze.step3Label')}</span>
            </button>

            <div className={styles.wizardNavRight}>
              {savedAnalysis.validated_grade !== null &&
              savedAnalysis.validated_grade !== undefined ? (
                <>
                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    onClick={handleStartNewAnalysis}
                  >
                    <Check size={15} aria-hidden="true" />
                    <span>{t('analyze.saveWithoutReportBtn')}</span>
                  </button>
                  <button
                    type="button"
                    className={styles.primaryBtn}
                    onClick={() => setActiveStep(5)}
                  >
                    <FileText size={15} aria-hidden="true" />
                    <span>{t('analyze.createReportRxBtn')}</span>
                    <ArrowRight
                      size={16}
                      className="rtl-flip"
                      aria-hidden="true"
                    />
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={handleStartNewAnalysis}
                >
                  <RefreshCw size={15} aria-hidden="true" />
                  <span>{t('analyze.startAnotherBtn')}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* STEP 5: Create a report or prescription without leaving the analysis flow */}
      {activeStep === 5 && savedAnalysis && selectedPatient && (
        <div className={styles.stepStack}>
          <div className={`${styles.wizardNavBar} ${styles.noPrint}`}>
            {!isDocumentConfirmed ? (
              <button
                type="button"
                className={styles.secondaryBtn}
                onClick={() => setActiveStep(4)}
              >
                <ArrowLeft size={16} className="rtl-flip" aria-hidden="true" />
                <span>{t('analyze.step4Label')}</span>
              </button>
            ) : (
              <span />
            )}
            {isDocumentConfirmed && (
              <button
                type="button"
                className={styles.primaryBtn}
                onClick={handleStartNewAnalysis}
              >
                <RefreshCw size={15} aria-hidden="true" />
                <span>{t('analyze.startAnotherBtn')}</span>
              </button>
            )}
          </div>
          <ReportPrescriptionPage
            key={`${selectedPatient.cin}-${savedAnalysis.id}`}
            embedded
            patientCin={selectedPatient.cin}
            analysisId={String(savedAnalysis.id)}
            onDocumentSaved={() => setIsDocumentConfirmed(true)}
          />
        </div>
      )}

      <DisclaimerBanner />
    </div>
  );
}
