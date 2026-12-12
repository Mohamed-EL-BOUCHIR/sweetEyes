import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AnalysisResult from '../components/AnalysisResult';
import DisclaimerBanner from '../components/DisclaimerBanner';
import ImageEditor from '../components/ImageEditor';
import { ENDPOINTS } from '../config/api';
import { useAuth } from '../hooks/useAuth';
import { predictRetinopathy } from '../services/predictionService';
import { getCroppedRotatedBlob } from '../utils/imageProcessing';
import styles from './AnalyzePage.module.css';

export default function AnalyzePage() {
  const { token, handleSessionExpired } = useAuth();
  const navigate = useNavigate();
  const [imageSrc, setImageSrc] = useState(null);
  const [fileName, setFileName] = useState('');
  const [fileError, setFileError] = useState('');

  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [paddingColor, setPaddingColor] = useState('black');
  const [croppedAreaPixels, setCroppedAreaPixels] = useState(null);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState('');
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
    if (!file.type || !file.type.startsWith('image/')) {
      setFileError(
        'Format de fichier invalide. Veuillez sélectionner une image (JPEG, PNG ou WebP).'
      );
      return;
    }

    setFileError('');
    setAnalysisError('');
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

  const handleCropComplete = useCallback((_, pixels) => {
    setCroppedAreaPixels(pixels);
  }, []);

  const handleResetEdits = () => {
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setRotation(0);
    setPaddingColor('black');
    setAnalysisError('');
  };

  const handleAnalyze = async () => {
    if (!imageSrc || !croppedAreaPixels) {
      setAnalysisError(
        "Veuillez importer une image et attendre la fin de son chargement."
      );
      return;
    }

    setIsAnalyzing(true);
    setAnalysisError('');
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
      setResult(prediction);
    } catch (err) {
      if (err?.status === 401) {
        handleSessionExpired();
        navigate('/login', { replace: true });
        return;
      }
      setAnalysisError(
        err instanceof Error
          ? err.message
          : "Une erreur inattendue est survenue lors de l'analyse."
      );
    } finally {
      setIsAnalyzing(false);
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
        onFileSelected={handleFileSelected}
        onCropChange={setCrop}
        onZoomChange={setZoom}
        onRotationChange={setRotation}
        onPaddingColorChange={setPaddingColor}
        onCropComplete={handleCropComplete}
        onResetEdits={handleResetEdits}
        onAnalyze={handleAnalyze}
      />

      <AnalysisResult
        isLoading={isAnalyzing}
        error={analysisError}
        result={result}
      />

      <DisclaimerBanner />
    </div>
  );
}
