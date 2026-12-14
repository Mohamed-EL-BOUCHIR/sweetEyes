import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AnalysisResult from '../components/AnalysisResult';
import DisclaimerBanner from '../components/DisclaimerBanner';
import ImageEditor from '../components/ImageEditor';
import { ENDPOINTS } from '../config/api';
import { useAuth } from '../hooks/useAuth';
import { predictRetinopathy } from '../services/predictionService';
import { getCroppedRotatedBlob } from '../utils/imageProcessing';
import styles from './AnalyzePage.module.css';

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png']);
const ALLOWED_EXTENSIONS = /\.(jpe?g|png|jfif)$/i;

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
  const { token, handleSessionExpired } = useAuth();
  const navigate = useNavigate();
  const analysisRequestIdRef = useRef(0);
  const fileInputRef = useRef(null);

  const [imageSrc, setImageSrc] = useState(null);
  const [fileName, setFileName] = useState('');
  const [fileError, setFileError] = useState('');

  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [paddingColor, setPaddingColor] = useState('black');
  const [croppedAreaPixels, setCroppedAreaPixels] = useState(null);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState(null);
  const [result, setResult] = useState(null);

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
  };

  const handleRotationChange = (nextRotation) => {
    setRotation(nextRotation);
    setResult(null);
    setAnalysisError(null);
  };

  const handlePaddingColorChange = (nextColor) => {
    setPaddingColor(nextColor);
    setResult(null);
    setAnalysisError(null);
  };

  const handleAnalyze = async () => {
    if (!imageSrc || !croppedAreaPixels) {
      setResult(null);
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

    try {
      const paddingHex = paddingColor === 'white' ? '#ffffff' : '#000000';
      const processedBlob = await getCroppedRotatedBlob(
        imageSrc,
        croppedAreaPixels,
        rotation,
        paddingHex
      );
      const prediction = await predictRetinopathy(
        processedBlob,
        fileName || 'fundus-processed.jpg',
        token
      );
      if (analysisRequestIdRef.current !== requestId) {
        return;
      }
      setResult(prediction);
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

  return (
    <div className={styles.page}>
      <header className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Analyse du fond d&apos;œil</h1>
        <p className={styles.pageSubtitle}>
          Importez une photographie rétinienne, recadrez et orientez la zone
          d&apos;intérêt, puis soumettez-la pour obtenir une classification en 5
          stades de sévérité.
        </p>
        <p className={styles.endpointNote}>
          Endpoint configuré :{' '}
          <code className={styles.code}>{ENDPOINTS.PREDICT}</code>
        </p>
      </header>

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

      <DisclaimerBanner />
    </div>
  );
}
