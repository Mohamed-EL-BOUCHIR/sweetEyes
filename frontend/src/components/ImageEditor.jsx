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
import { useLanguage } from '../hooks/useLanguage';
import styles from './ImageEditor.module.css';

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
  const { t } = useLanguage();
  const internalFileInputRef = useRef(null);
  const fileInputRef = externalFileInputRef || internalFileInputRef;
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputId = useId();
  const zoomInputId = useId();

  const paddingOptions = [
    { id: 'black', label: t('editor.paddingBlack'), swatchClass: styles.swatchBlack },
    { id: 'white', label: t('editor.paddingWhite'), swatchClass: styles.swatchWhite },
  ];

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
          {t('editor.heading')}
        </h2>
        {fileName && (
          <span
            className={styles.fileMeta}
            aria-label={t('editor.selectedFileAria')}
          >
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
            <p className={styles.validationErrorTitle}>
              {t('editor.fileRejected')}
            </p>
            <p className={styles.validationErrorMessage}>{fileError}</p>
          </div>
          <button
            type="button"
            className={styles.validationRetryBtn}
            onClick={triggerFilePicker}
            disabled={isAnalyzing}
          >
            <Upload size={14} aria-hidden="true" />
            {t('editor.chooseAnother')}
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
            {t('editor.dropzoneBefore')}{' '}
            <strong>{t('editor.dropzoneFormats')}</strong>
            {t('editor.dropzoneAfter')}
          </p>
          <button
            type="button"
            className={styles.uploadButton}
            onClick={triggerFilePicker}
          >
            <Upload size={18} aria-hidden="true" />
            {t('editor.importBtn')}
          </button>
        </div>
      ) : (
        <>
          <div
            className={styles.stage}
            role="region"
            aria-label={t('editor.stageAria')}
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
                <span>{t('editor.analyzing')}</span>
              </div>
            )}
          </div>

          <div className={styles.controlsGrid}>
            <div className={styles.controlGroup}>
              <span className={styles.controlLabel}>
                {t('editor.rotationLabel')}
              </span>
              <div className={styles.buttonRow}>
                <button
                  type="button"
                  className={styles.toolButton}
                  onClick={rotateCounterClockwise}
                  disabled={isAnalyzing}
                  aria-label={t('editor.rotateLeftAria')}
                >
                  <RotateCcw size={16} aria-hidden="true" />
                  -90°
                </button>
                <button
                  type="button"
                  className={styles.toolButton}
                  onClick={rotateClockwise}
                  disabled={isAnalyzing}
                  aria-label={t('editor.rotateRightAria')}
                >
                  <RotateCw size={16} aria-hidden="true" />
                  +90°
                </button>
              </div>
            </div>

            <div className={styles.controlGroup}>
              <span className={styles.controlLabel}>
                {t('editor.paddingLabel')}
              </span>
              <div
                className={styles.buttonRow}
                role="group"
                aria-label={t('editor.paddingAria')}
              >
                {paddingOptions.map((opt) => (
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
                {t('editor.zoomLabel', { zoom: zoom.toFixed(2) })}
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
                {t('editor.changeImage')}
              </button>
              <button
                type="button"
                className={styles.toolButton}
                onClick={onResetEdits}
                disabled={isAnalyzing}
              >
                <RefreshCw size={16} aria-hidden="true" />
                {t('editor.reset')}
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
                  <span>{t('editor.analyzing')}</span>
                </>
              ) : (
                <>
                  <Microscope size={18} aria-hidden="true" />
                  <span>{t('editor.analyzeBtn')}</span>
                </>
              )}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
