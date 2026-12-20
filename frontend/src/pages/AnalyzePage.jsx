import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  FolderSearch,
  History,
  Info,
  Search,
  UserCheck,
  X,
} from 'lucide-react';
import AnalysisResult from '../components/AnalysisResult';
import DisclaimerBanner from '../components/DisclaimerBanner';
import ImageEditor from '../components/ImageEditor';
import MedicalValidationPanel from '../components/MedicalValidationPanel';
import { ENDPOINTS } from '../config/api';
import { useAuth } from '../hooks/useAuth';
import { createPatientAnalysis } from '../services/analysisService';
import {
  getPatientByCin,
  normalizeCin,
  validateCinFormat,
} from '../services/patientService';
import { predictRetinopathy } from '../services/predictionService';
import { getCroppedRotatedBlob } from '../utils/imageProcessing';
import styles from './AnalyzePage.module.css';

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png']);
const ALLOWED_EXTENSIONS = /\.(jpe?g|png|jfif)$/i;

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

function validateClientFile(file) {
  if (!file) {
    return 'Aucun fichier sélectionné.';
  }

  if (file.size === 0) {
    return "Le fichier sélectionné est vide. Veuillez importer une photographie du fond d'œil valide.";
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
    return `Le fichier sélectionné (${sizeMb} Mo) dépasse la limite maximale autorisée de 10 Mo.`;
  }

  const mime = (file.type || '').toLowerCase();
  const hasAllowedMime = mime ? ALLOWED_MIME_TYPES.has(mime) : false;
  const hasAllowedExt = ALLOWED_EXTENSIONS.test(file.name || '');

  if (!hasAllowedMime && !(mime === '' && hasAllowedExt)) {
    const detected = mime || file.name?.split('.').pop() || 'inconnu';
    return `Format non pris en charge (${detected}). Veuillez sélectionner une image au format JPEG ou PNG.`;
  }

  return '';
}

export default function AnalyzePage() {
  const { token, doctor, handleSessionExpired } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const analysisRequestIdRef = useRef(0);
  const fileInputRef = useRef(null);

  const initialCinParam = searchParams.get('cin') || '';

  // Patient context (links analysis to DB via POST /analyses)
  const [cinInput, setCinInput] = useState(normalizeCin(initialCinParam));
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [isLoadingPatient, setIsLoadingPatient] = useState(false);
  const [patientError, setPatientError] = useState('');

  // Image editor state
  const [imageSrc, setImageSrc] = useState(null);
  const [fileName, setFileName] = useState('');
  const [fileError, setFileError] = useState('');

  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [paddingColor, setPaddingColor] = useState('black');
  const [croppedAreaPixels, setCroppedAreaPixels] = useState(null);

  // Prediction & persisted analysis state
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState(null);
  const [result, setResult] = useState(null);
  const [savedAnalysis, setSavedAnalysis] = useState(null);

  useEffect(() => {
    document.title = 'Analyser une image | Sweet Eyes';
  }, []);

  useEffect(() => {
    return () => {
      if (imageSrc) {
        URL.revokeObjectURL(imageSrc);
      }
    };
  }, [imageSrc]);

  const demoShortcuts = useMemo(() => {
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

  const loadPatientByCin = useCallback(
    async (rawCin, { syncUrl = true } = {}) => {
      const validationErr = validateCinFormat(rawCin);
      if (validationErr) {
        setPatientError(validationErr);
        return;
      }

      const normalized = normalizeCin(rawCin);
      setCinInput(normalized);
      setPatientError('');
      setIsLoadingPatient(true);

      try {
        const patient = await getPatientByCin(normalized, token);
        setSelectedPatient(patient);
        setSavedAnalysis(null);
        if (syncUrl) {
          setSearchParams({ cin: patient.cin }, { replace: true });
        }
      } catch (err) {
        if (err?.status === 401) {
          handleSessionExpired();
          navigate('/login', { replace: true });
          return;
        }
        setSelectedPatient(null);
        setPatientError(
          err instanceof Error
            ? err.message
            : 'Impossible de charger ce dossier patient.'
        );
      } finally {
        setIsLoadingPatient(false);
      }
    },
    [token, handleSessionExpired, navigate, setSearchParams]
  );

  useEffect(() => {
    if (initialCinParam && token) {
      loadPatientByCin(initialCinParam, { syncUrl: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialCinParam, token]);

  const handlePatientLookupSubmit = async (event) => {
    event.preventDefault();
    await loadPatientByCin(cinInput, { syncUrl: true });
  };

  const handleDetachPatient = () => {
    setSelectedPatient(null);
    setCinInput('');
    setPatientError('');
    setSavedAnalysis(null);
    setSearchParams({}, { replace: true });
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

  const handleReplaceImage = () => {
    if (!isAnalyzing) {
      fileInputRef.current?.click();
    }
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
      setResult(null);
      setSavedAnalysis(null);
      setAnalysisError({
        kind: 'invalid_file',
        title: 'Image non prête',
        message:
          "Veuillez importer une image et attendre la fin de son chargement avant de lancer l'analyse.",
        canRetry: false,
      });
      return;
    }

    const requestId = analysisRequestIdRef.current + 1;
    analysisRequestIdRef.current = requestId;

    setIsAnalyzing(true);
    setAnalysisError(null);
    setResult(null);
    setSavedAnalysis(null);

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
        title: err?.title || 'Analyse indisponible',
        message:
          err instanceof Error
            ? err.message
            : "Une erreur inattendue est survenue lors de l'analyse.",
        canRetry: err?.canRetry !== false,
      });
    } finally {
      if (analysisRequestIdRef.current === requestId) {
        setIsAnalyzing(false);
      }
    }
  };

  const activeEndpoint = selectedPatient
    ? ENDPOINTS.ANALYSES
    : ENDPOINTS.PREDICT;

  return (
    <div className={styles.page}>
      <header className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Analyse du fond d&apos;œil</h1>
        <p className={styles.pageSubtitle}>
          Associez un dossier patient pour enregistrer l&apos;examen et valider
          le stade médicalement, puis importez et recadrez la photographie
          rétinienne.
        </p>
        <p className={styles.endpointNote}>
          Endpoint actif :{' '}
          <code className={styles.code}>{activeEndpoint}</code>
        </p>
      </header>

      <section
        className={styles.patientCard}
        aria-labelledby="patient-context-heading"
      >
        <div className={styles.patientCardHeader}>
          <h2 id="patient-context-heading" className={styles.patientCardTitle}>
            <FolderSearch size={18} aria-hidden="true" />
            <span>Dossier patient associé</span>
          </h2>
          <Link
            to={
              selectedPatient
                ? `/history?cin=${encodeURIComponent(selectedPatient.cin)}`
                : '/history'
            }
            className={styles.historyLink}
          >
            <History size={15} aria-hidden="true" />
            <span>
              {selectedPatient
                ? 'Voir son historique'
                : 'Créer ou chercher un patient'}
            </span>
          </Link>
        </div>

        {selectedPatient ? (
          <div className={styles.selectedPatientBanner}>
            <div className={styles.selectedPatientInfo}>
              <span className={styles.patientBadge}>
                <UserCheck size={15} aria-hidden="true" />
                <span>Enregistrement actif</span>
              </span>
              <div className={styles.patientIdentityText}>
                <strong>{selectedPatient.full_name}</strong>
                <span className={styles.patientMetaSeparator}>·</span>
                <span>
                  CIN :{' '}
                  <code className={styles.code}>{selectedPatient.cin}</code>
                </span>
                <span className={styles.patientMetaSeparator}>·</span>
                <span>Dossier #{selectedPatient.id}</span>
              </div>
              <p className={styles.selectedPatientHint}>
                L&apos;analyse sera automatiquement enregistrée dans
                l&apos;historique de ce patient afin de permettre la validation
                médicale (US20) et la génération du rapport.
              </p>
            </div>
            <button
              type="button"
              className={styles.detachBtn}
              onClick={handleDetachPatient}
              disabled={isAnalyzing}
            >
              <X size={15} aria-hidden="true" />
              <span>Changer de patient</span>
            </button>
          </div>
        ) : (
          <>
            <form
              className={styles.patientLookupForm}
              onSubmit={handlePatientLookupSubmit}
              noValidate
            >
              <div className={styles.searchInputWrap}>
                <label htmlFor="analyze-cin-input" className="visually-hidden">
                  CIN du patient à associer
                </label>
                <Search
                  size={16}
                  className={styles.searchIcon}
                  aria-hidden="true"
                />
                <input
                  id="analyze-cin-input"
                  type="text"
                  value={cinInput}
                  onChange={(e) => setCinInput(e.target.value.toUpperCase())}
                  placeholder="Saisir le CIN du patient (ex. R123456780)"
                  maxLength={32}
                  disabled={isLoadingPatient || isAnalyzing}
                  className={styles.searchInput}
                />
              </div>
              <button
                type="submit"
                className={styles.attachBtn}
                disabled={isLoadingPatient || isAnalyzing}
              >
                {isLoadingPatient ? 'Chargement...' : 'Associer le patient'}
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
                      className={styles.chipBtn}
                      onClick={() =>
                        loadPatientByCin(item.cin, { syncUrl: true })
                      }
                      disabled={isLoadingPatient || isAnalyzing}
                    >
                      <code className={styles.chipCode}>{item.cin}</code>
                      <span>{item.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <p className={styles.standaloneNotice}>
              <Info size={15} aria-hidden="true" />
              <span>
                Sans patient sélectionné, l&apos;analyse s&apos;exécute en{' '}
                <strong>mode aperçu</strong> (<code className={styles.code}>/predict</code>)
                sans être enregistrée dans l&apos;historique.
              </span>
            </p>
          </>
        )}

        {patientError && (
          <div className={styles.patientErrorBox} role="alert">
            <AlertCircle size={16} aria-hidden="true" />
            <span>{patientError}</span>
          </div>
        )}
      </section>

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

      <AnalysisResult
        isLoading={isAnalyzing}
        error={analysisError}
        result={result}
        hasImage={Boolean(imageSrc)}
        onRetry={handleAnalyze}
        onReplaceImage={handleReplaceImage}
      />

      {!isAnalyzing && savedAnalysis && selectedPatient && (
        <div className={styles.postAnalysisStack}>
          <div className={styles.savedBanner} role="status">
            <div className={styles.savedBannerText}>
              <CheckCircle2 size={18} aria-hidden="true" />
              <span>
                <strong>Examen #{savedAnalysis.id}</strong> enregistré dans le
                dossier de <strong>{selectedPatient.full_name}</strong> (CIN{' '}
                <code className={styles.code}>{selectedPatient.cin}</code>).
              </span>
            </div>
            <Link
              to={`/history?cin=${encodeURIComponent(selectedPatient.cin)}`}
              className={styles.savedHistoryBtn}
            >
              <History size={15} aria-hidden="true" />
              <span>Consulter l&apos;historique</span>
            </Link>
          </div>

          <MedicalValidationPanel
            analysis={savedAnalysis}
            patientCin={selectedPatient.cin}
            onValidated={(updated) => setSavedAnalysis(updated)}
          />
        </div>
      )}

      <DisclaimerBanner />
    </div>
  );
}
