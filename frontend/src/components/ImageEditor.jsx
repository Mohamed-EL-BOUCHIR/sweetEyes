import { useId, useRef, useState } from 'react';
import Cropper from 'react-easy-crop';
import {
  FileWarning,
  ImagePlus,
  Microscope,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Upload,
} from 'lucide-react';
import styles from './ImageEditor.module.css';

const PADDING_OPTIONS = [
  { id: 'black', label: 'Noir', swatchClass: styles.swatchBlack },
  { id: 'white', label: 'Blanc', swatchClass: styles.swatchWhite },
];

export default function ImageEditor({
  imageSrc,
  fileName,
  crop,
  zoom,
  rotation,
  paddingColor,
  isAnalyzing,
  fileError,
  fileInputRef: externalFileInputRef,
  onFileSelected,
  onCropChange,
  onZoomChange,
  onRotationChange,
  onPaddingColorChange,
  onCropComplete,
  onResetEdits,
  onAnalyze,
}) {
  const internalFileInputRef = useRef(null);
  const fileInputRef = externalFileInputRef || internalFileInputRef;
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputId = useId();
  const zoomInputId = useId();

  const triggerFilePicker = () => {
    if (!isAnalyzing) {
      fileInputRef.current?.click();
    }
  };

  const handleFileInputChange = (event) => {
    const file = event.target.files?.[0];
    if (file) {
      onFileSelected(file);
    }
    event.target.value = '';
  };

  const handleDrop = (event) => {
    event.preventDefault();
    setIsDragOver(false);
    if (isAnalyzing) {
      return;
    }
    const file = event.dataTransfer.files?.[0];
    if (file) {
      onFileSelected(file);
    }
  };

  const handleDragOver = (event) => {
    event.preventDefault();
    if (!isAnalyzing) {
      setIsDragOver(true);
    }
  };

  const handleDragLeave = () => {
    setIsDragOver(false);
  };

  const rotateCounterClockwise = () => {
    onRotationChange((prev) => (prev - 90 + 360) % 360);
  };

  const rotateClockwise = () => {
    onRotationChange((prev) => (prev + 90) % 360);
  };

  const stageBackground = paddingColor === 'white' ? '#ffffff' : '#000000';

  return (
    <section className={styles.wrapper} aria-labelledby="editor-heading">
      <div className={styles.headerRow}>
        <h2 id="editor-heading" className={styles.sectionTitle}>
          1. Préparation de l&apos;image (224 x 224)
        </h2>
        {fileName && (
          <span className={styles.fileMeta} aria-label="Fichier sélectionné">
            {fileName} ({rotation}°)
          </span>
        )}
      </div>

      <input
        ref={fileInputRef}
        id={fileInputId}
        type="file"
        accept="image/jpeg,image/png,.jpg,.jpeg,.png,.jfif"
        className="visually-hidden"
        onChange={handleFileInputChange}
      />

      {fileError && (
        <div role="alert" className={styles.validationError}>
          <FileWarning
            size={18}
            className={styles.validationErrorIcon}
            aria-hidden="true"
          />
          <div className={styles.validationErrorBody}>
            <p className={styles.validationErrorTitle}>Fichier non accepté</p>
            <p className={styles.validationErrorMessage}>{fileError}</p>
          </div>
          <button
            type="button"
            className={styles.validationRetryBtn}
            onClick={triggerFilePicker}
            disabled={isAnalyzing}
          >
            <Upload size={14} aria-hidden="true" />
            Choisir un autre fichier
          </button>
        </div>
      )}

      {!imageSrc ? (
        <div
          className={`${styles.dropzone} ${
            isDragOver ? styles.dropzoneActive : ''
          }`}
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
        >
          <span className={styles.dropzoneIcon} aria-hidden="true">
            <ImagePlus size={28} />
          </span>
          <p className={styles.dropzoneText}>
            Sélectionnez ou déposez une photographie du fond d&apos;œil (formats{' '}
            <strong>JPEG ou PNG</strong>, 10 Mo max.) pour la recadrer en 224 x
            224 et l&apos;analyser.
          </p>
          <button
            type="button"
            className={styles.uploadButton}
            onClick={triggerFilePicker}
          >
            <Upload size={18} aria-hidden="true" />
            Importer une image du fond d&apos;œil
          </button>
        </div>
      ) : (
        <>
          <div
            className={styles.stage}
            role="region"
            aria-label="Éditeur interactif de recadrage du fond d'œil 224 par 224"
            aria-busy={isAnalyzing}
          >
            <Cropper
              image={imageSrc}
              crop={crop}
              zoom={zoom}
              minZoom={0.4}
              maxZoom={3}
              rotation={rotation}
              aspect={1}
              restrictPosition={false}
              onCropChange={onCropChange}
              onZoomChange={onZoomChange}
              onCropComplete={onCropComplete}
              style={{
                containerStyle: { backgroundColor: stageBackground },
              }}
            />
            {isAnalyzing && (
              <div className={styles.stageOverlay} role="status" aria-live="polite">
                <span className={styles.stageSpinner} aria-hidden="true" />
                <span>Analyse en cours...</span>
              </div>
            )}
          </div>

          <div className={styles.controlsGrid}>
            <div className={styles.controlGroup}>
              <span className={styles.controlLabel}>
                Rotation (pas de 90°)
              </span>
              <div className={styles.buttonRow}>
                <button
                  type="button"
                  className={styles.toolButton}
                  onClick={rotateCounterClockwise}
                  disabled={isAnalyzing}
                  aria-label="Pivoter de 90 degrés dans le sens antihoraire"
                >
                  <RotateCcw size={16} aria-hidden="true" />
                  -90°
                </button>
                <button
                  type="button"
                  className={styles.toolButton}
                  onClick={rotateClockwise}
                  disabled={isAnalyzing}
                  aria-label="Pivoter de 90 degrés dans le sens horaire"
                >
                  <RotateCw size={16} aria-hidden="true" />
                  +90°
                </button>
              </div>
            </div>

            <div className={styles.controlGroup}>
              <span className={styles.controlLabel}>
                Couleur de marge (padding)
              </span>
              <div
                className={styles.buttonRow}
                role="group"
                aria-label="Couleur de marge"
              >
                {PADDING_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`${styles.toolButton} ${
                      paddingColor === opt.id ? styles.toolButtonActive : ''
                    }`}
                    onClick={() => onPaddingColorChange(opt.id)}
                    disabled={isAnalyzing}
                    aria-pressed={paddingColor === opt.id}
                  >
                    <span
                      className={`${styles.colorSwatch} ${opt.swatchClass}`}
                      aria-hidden="true"
                    />
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className={styles.controlGroup}>
              <label htmlFor={zoomInputId} className={styles.controlLabel}>
                Zoom ({zoom.toFixed(2)}x)
              </label>
              <input
                id={zoomInputId}
                type="range"
                min={0.4}
                max={3}
                step={0.05}
                value={zoom}
                onChange={(e) => onZoomChange(Number(e.target.value))}
                disabled={isAnalyzing}
                className={styles.rangeInput}
              />
            </div>
          </div>

          <div className={styles.footerActions}>
            <div className={styles.buttonRow}>
              <button
                type="button"
                className={styles.toolButton}
                onClick={triggerFilePicker}
                disabled={isAnalyzing}
              >
                <Upload size={16} aria-hidden="true" />
                Changer d&apos;image
              </button>
              <button
                type="button"
                className={styles.toolButton}
                onClick={onResetEdits}
                disabled={isAnalyzing}
              >
                <RefreshCw size={16} aria-hidden="true" />
                Réinitialiser
              </button>
            </div>

            <button
              type="button"
              className={styles.analyzeButton}
              onClick={onAnalyze}
              disabled={isAnalyzing}
            >
              {isAnalyzing ? (
                <>
                  <span className={styles.buttonSpinner} aria-hidden="true" />
                  <span>Analyse en cours...</span>
                </>
              ) : (
                <>
                  <Microscope size={18} aria-hidden="true" />
                  <span>Analyser</span>
                </>
              )}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
