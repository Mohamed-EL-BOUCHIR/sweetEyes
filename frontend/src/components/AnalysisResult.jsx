import { Link } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock,
  EyeOff,
  FileWarning,
  GraduationCap,
  Info,
  RotateCw,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import { MODEL_INFO } from '../config/api';
import { getGradeInfo } from '../constants/drGrades';
import styles from './AnalysisResult.module.css';

const SEVERITY_CLASS = {
  none: styles.severityNone,
  low: styles.severityLow,
  moderate: styles.severityModerate,
  high: styles.severityHigh,
  critical: styles.severityCritical,
};

const SCORE_BAR_CLASS = {
  none: styles.barNone,
  low: styles.barLow,
  moderate: styles.barModerate,
  high: styles.barHigh,
  critical: styles.barCritical,
};

function SeverityIcon({ severity }) {
  if (severity === 'none') {
    return <CheckCircle2 size={22} aria-hidden="true" />;
  }
  if (severity === 'low') {
    return <Info size={22} aria-hidden="true" />;
  }
  return <ShieldAlert size={22} aria-hidden="true" />;
}

function ErrorKindIcon({ kind }) {
  if (kind === 'non_retinal') {
    return <EyeOff size={20} className={styles.errorIcon} aria-hidden="true" />;
  }
  if (kind === 'uncertain_retinal') {
    return (
      <AlertTriangle size={20} className={styles.errorIcon} aria-hidden="true" />
    );
  }
  if (kind === 'invalid_file') {
    return (
      <FileWarning size={20} className={styles.errorIcon} aria-hidden="true" />
    );
  }
  return <AlertCircle size={20} className={styles.errorIcon} aria-hidden="true" />;
}

function formatScorePercent(value) {
  const numeric = Number(value);
  if (Number.isNaN(numeric)) {
    return 0;
  }
  const percent = numeric <= 1 ? numeric * 100 : numeric;
  return Math.min(100, Math.max(0, percent));
}

function normalizeError(error) {
  if (!error) {
    return null;
  }
  if (typeof error === 'string') {
    return {
      kind: 'generic',
      title: 'Analyse indisponible',
      message: error,
      canRetry: true,
    };
  }
  return {
    kind: error.kind || 'generic',
    title: error.title || 'Analyse indisponible',
    message: error.message || "Une erreur est survenue lors de l'analyse.",
    canRetry: error.canRetry !== false,
  };
}

export default function AnalysisResult({
  isLoading,
  error,
  result,
  hasImage = false,
  onRetry,
  onReplaceImage,
}) {
  const gradeInfo = result ? getGradeInfo(result.grade) : null;
  const confidencePct = result ? formatScorePercent(result.confidence) : 0;
  const hasDetailedScores = Boolean(
    result?.scores && Array.isArray(result.scores) && result.scores.length === 5
  );
  const parsedError = normalizeError(error);
  const isWarningKind = parsedError?.kind === 'uncertain_retinal';

  return (
    <section className={styles.card} aria-labelledby="results-heading">
      <div className={styles.sectionHeader}>
        <h2 id="results-heading" className={styles.sectionTitle}>
          2. Résultat de l&apos;évaluation
        </h2>
        {!isLoading &&
          !parsedError &&
          result?.inferenceTime !== null &&
          result?.inferenceTime !== undefined && (
            <span className={styles.timeBadge}>
              <Clock size={14} aria-hidden="true" />
              <span>{result.inferenceTime.toFixed(2)} s</span>
            </span>
          )}
      </div>

      {isLoading && (
        <div className={styles.loadingBox} role="status" aria-live="polite">
          <span className={styles.spinner} aria-hidden="true" />
          <div className={styles.loadingTextGroup}>
            <span className={styles.loadingTitle}>
              Analyse de l&apos;image rétinienne en cours...
            </span>
            <span className={styles.loadingSubtitle}>
              Validation technique, filtrage rétinien et inférence
              EfficientNetB0 (fine-tuned).
            </span>
          </div>
        </div>
      )}

      {!isLoading && parsedError && (
        <div
          className={`${styles.errorBox} ${
            isWarningKind ? styles.warningBox : ''
          }`}
          role="alert"
        >
          <ErrorKindIcon kind={parsedError.kind} />
          <div className={styles.errorContent}>
            <p className={styles.errorTitle}>{parsedError.title}</p>
            <p className={styles.errorMessage}>{parsedError.message}</p>

            {(onReplaceImage || (onRetry && hasImage && parsedError.canRetry)) && (
              <div className={styles.errorActions}>
                {onReplaceImage && (
                  <button
                    type="button"
                    className={styles.errorPrimaryBtn}
                    onClick={onReplaceImage}
                  >
                    <Upload size={15} aria-hidden="true" />
                    <span>Changer d&apos;image</span>
                  </button>
                )}
                {onRetry && hasImage && parsedError.canRetry && (
                  <button
                    type="button"
                    className={styles.errorSecondaryBtn}
                    onClick={onRetry}
                  >
                    <RotateCw size={15} aria-hidden="true" />
                    <span>Réessayer l&apos;analyse</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {!isLoading && !parsedError && result && gradeInfo && (
        <div className={styles.resultsStack}>
          <div
            className={`${styles.resultBox} ${
              SEVERITY_CLASS[gradeInfo.severity] || ''
            }`}
            role="region"
            aria-live="polite"
            aria-label="Résultat de la prédiction"
          >
            <div className={styles.gradeHeader}>
              <span className={styles.gradeBadge}>
                <SeverityIcon severity={gradeInfo.severity} />
                <span>
                  {gradeInfo.fullTitle} ({gradeInfo.label})
                </span>
              </span>
              <span className={styles.confidencePill}>
                Score prédit : {confidencePct.toFixed(1)} %
              </span>
            </div>

            <div
              className={styles.progressTrack}
              role="progressbar"
              aria-label="Score de la classe prédite"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(confidencePct)}
            >
              <div
                className={styles.progressFill}
                style={{ inlineSize: `${confidencePct}%` }}
              />
            </div>

            <p className={styles.description}>{gradeInfo.description}</p>
          </div>

          {hasDetailedScores ? (
            <div
              className={styles.scoresPanel}
              role="region"
              aria-label="Distribution détaillée des scores par stade"
            >
              <div className={styles.scoresHeader}>
                <h3 className={styles.scoresTitle}>
                  <BarChart3 size={17} aria-hidden="true" />
                  <span>Distribution des scores du modèle (5 stades)</span>
                </h3>
                <span className={styles.scoresNote}>
                  Sorties Softmax (non calibrées cliniquement)
                </span>
              </div>

              <ul className={styles.scoresList}>
                {result.scores.map((item) => {
                  const info = getGradeInfo(item.grade);
                  const pct = formatScorePercent(item.score);
                  const isPredicted = item.grade === result.grade;
                  const severity = info?.severity || 'none';

                  return (
                    <li
                      key={item.grade}
                      className={`${styles.scoreRow} ${
                        isPredicted ? styles.scoreRowPredicted : ''
                      }`}
                    >
                      <div className={styles.scoreRowTop}>
                        <span className={styles.scoreLabel}>
                          <span
                            className={`${styles.scoreDot} ${
                              SCORE_BAR_CLASS[severity] || ''
                            }`}
                            aria-hidden="true"
                          />
                          <span>
                            Stade {item.grade} —{' '}
                            {info?.label || `Classe ${item.grade}`}
                          </span>
                          {isPredicted && (
                            <span className={styles.predictedTag}>Prédit</span>
                          )}
                        </span>
                        <span className={styles.scoreValue}>
                          {pct.toFixed(1)} %
                        </span>
                      </div>

                      <div
                        className={styles.scoreTrack}
                        role="progressbar"
                        aria-label={`Score pour le stade ${item.grade} (${
                          info?.label || ''
                        })`}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={Math.round(pct)}
                      >
                        <div
                          className={`${styles.scoreFill} ${
                            SCORE_BAR_CLASS[severity] || ''
                          }`}
                          style={{ inlineSize: `${pct}%` }}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : (
            <p className={styles.scoresPendingNote}>
              <Info size={15} aria-hidden="true" />
              <span>
                Score principal affiché. La distribution complète des 5 classes
                s&apos;affichera automatiquement dès que l&apos;API retournera
                le champ <code className={styles.inlineCode}>scores</code>.
              </span>
            </p>
          )}

          <aside
            className={styles.prototypeDisclaimer}
            aria-label="Avertissement prototype académique"
          >
            <GraduationCap
              size={17}
              className={styles.prototypeIcon}
              aria-hidden="true"
            />
            <div className={styles.prototypeBody}>
              <p className={styles.prototypeTitle}>
                Prototype académique — résultat indicatif uniquement
              </p>
              <p className={styles.prototypeText}>
                Prédiction générée par{' '}
                <strong>{MODEL_INFO.displayName}</strong> ({MODEL_INFO.version}
                ). Ce résultat ne constitue pas un diagnostic médical et doit
                être vérifié par un ophtalmologue.{' '}
                <Link to="/model" className={styles.prototypeLink}>
                  Consulter la source et les limites du modèle
                </Link>
              </p>
            </div>
          </aside>
        </div>
      )}

      {!isLoading && !parsedError && result && !gradeInfo && (
        <div className={styles.errorBox} role="alert">
          <AlertCircle size={20} className={styles.errorIcon} aria-hidden="true" />
          <div className={styles.errorContent}>
            <p className={styles.errorTitle}>Stade inattendu</p>
            <p className={styles.errorMessage}>
              Valeur reçue : &laquo; {String(result.grade)} &raquo; (attendu :
              un entier entre 0 et 4).
            </p>
          </div>
        </div>
      )}

      {!isLoading && !parsedError && !result && (
        <p className={styles.placeholder}>
          Importez et préparez une image du fond d&apos;œil ci-dessus, puis
          cliquez sur <strong>Analyser</strong> pour afficher le stade de
          rétinopathie diabétique prédit (0 à 4) et les scores du modèle.
        </p>
      )}
    </section>
  );
}
