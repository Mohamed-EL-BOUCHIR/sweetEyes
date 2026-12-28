import {
  AlertCircle,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock,
  EyeOff,
  FileWarning,
  Info,
  RotateCw,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import { useLanguage } from '../hooks/useLanguage';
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

function normalizeError(error, defaultTitle, defaultMessage) {
  if (!error) {
    return null;
  }
  if (typeof error === 'string') {
    return {
      kind: 'generic',
      title: defaultTitle,
      message: error,
      canRetry: true,
    };
  }
  return {
    kind: error.kind || 'generic',
    title: error.title || defaultTitle,
    message: error.message || defaultMessage,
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
  const { t, getLocalizedGrade } = useLanguage();
  const gradeInfo = result ? getLocalizedGrade(result.grade) : null;
  const confidencePct = result ? formatScorePercent(result.confidence) : 0;
  const hasDetailedScores = Boolean(
    result?.scores && Array.isArray(result.scores) && result.scores.length === 5
  );
  const parsedError = normalizeError(
    error,
    t('analyze.genericErrorTitle'),
    t('analyze.genericErrorMsg')
  );
  const isWarningKind = parsedError?.kind === 'uncertain_retinal';

  return (
    <section className={styles.card} aria-labelledby="results-heading">
      <div className={styles.sectionHeader}>
        <h2 id="results-heading" className={styles.sectionTitle}>
          {t('result.heading')}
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
              {t('result.loadingTitle')}
            </span>
            <span className={styles.loadingSubtitle}>
              {t('result.loadingSubtitle')}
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
                    <span>{t('result.changeImage')}</span>
                  </button>
                )}
                {onRetry && hasImage && parsedError.canRetry && (
                  <button
                    type="button"
                    className={styles.errorSecondaryBtn}
                    onClick={onRetry}
                  >
                    <RotateCw size={15} aria-hidden="true" />
                    <span>{t('result.retryAnalysis')}</span>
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
            aria-label={t('result.predictionRegionAria')}
          >
            <div className={styles.gradeHeader}>
              <span className={styles.gradeBadge}>
                <SeverityIcon severity={gradeInfo.severity} />
                <span>
                  {gradeInfo.fullTitle} ({gradeInfo.label})
                </span>
              </span>
              <span className={styles.confidencePill}>
                {t('result.predictedScore', { pct: confidencePct.toFixed(1) })}
              </span>
            </div>

            <div
              className={styles.progressTrack}
              role="progressbar"
              aria-label={t('result.predictedBarAria')}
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
              aria-label={t('result.scoresRegionAria')}
            >
              <div className={styles.scoresHeader}>
                <h3 className={styles.scoresTitle}>
                  <BarChart3 size={17} aria-hidden="true" />
                  <span>{t('result.scoresTitle')}</span>
                </h3>
                <span className={styles.scoresNote}>
                  {t('result.scoresNote')}
                </span>
              </div>

              <ul className={styles.scoresList}>
                {result.scores.map((item) => {
                  const info = getLocalizedGrade(item.grade);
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
                            {t('common.stage', { grade: item.grade })} —{' '}
                            {info?.label || item.grade}
                          </span>
                          {isPredicted && (
                            <span className={styles.predictedTag}>
                              {t('common.predictedTag')}
                            </span>
                          )}
                        </span>
                        <span className={styles.scoreValue}>
                          {pct.toFixed(1)} %
                        </span>
                      </div>

                      <div
                        className={styles.scoreTrack}
                        role="progressbar"
                        aria-label={`${t('common.stage', {
                          grade: item.grade,
                        })} (${info?.label || ''})`}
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
                {t('result.scoresPendingBefore')}{' '}
                <code className={styles.inlineCode}>scores</code>.
              </span>
            </p>
          )}
        </div>
      )}

      {!isLoading && !parsedError && result && !gradeInfo && (
        <div className={styles.errorBox} role="alert">
          <AlertCircle size={20} className={styles.errorIcon} aria-hidden="true" />
          <div className={styles.errorContent}>
            <p className={styles.errorTitle}>
              {t('result.unexpectedGradeTitle')}
            </p>
            <p className={styles.errorMessage}>
              {t('result.unexpectedGradeMsg', { grade: String(result.grade) })}
            </p>
          </div>
        </div>
      )}

      {!isLoading && !parsedError && !result && (
        <p className={styles.placeholder}>
          {t('result.placeholderBefore')}{' '}
          <strong>{t('result.placeholderAction')}</strong>{' '}
          {t('result.placeholderAfter')}
        </p>
      )}
    </section>
  );
}
