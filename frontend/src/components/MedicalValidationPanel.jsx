import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FolderOpen,
  Info,
  Lock,
  Pencil,
  RotateCcw,
} from 'lucide-react';
import { DR_GRADES } from '../constants/drGrades';
import { useAuth } from '../hooks/useAuth';
import { useLanguage } from '../hooks/useLanguage';
import { validateAnalysisGrade } from '../services/analysisService';
import styles from './MedicalValidationPanel.module.css';

const SEVERITY_BADGE_CLASS = {
  none: styles.badgeNone,
  low: styles.badgeLow,
  moderate: styles.badgeModerate,
  high: styles.badgeHigh,
  critical: styles.badgeCritical,
};

function formatDateTime(isoString, locale) {
  if (!isoString) {
    return '-';
  }
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export default function MedicalValidationPanel({
  analysis,
  patientCin = '',
  onValidated,
  compact = false,
  hideFollowUpLink = false,
}) {
  const { token, doctor, handleSessionExpired } = useAuth();
  const { t, locale, getLocalizedGrade } = useLanguage();
  const navigate = useNavigate();

  const isAlreadyValidated =
    analysis?.validated_grade !== null &&
    analysis?.validated_grade !== undefined;

  const initialGrade = isAlreadyValidated
    ? analysis.validated_grade
    : analysis?.predicted_grade ?? 0;

  const [selectedGrade, setSelectedGrade] = useState(initialGrade);
  const [notesDraft, setNotesDraft] = useState(analysis?.notes ?? '');
  const [notesDirty, setNotesDirty] = useState(false);
  const [clearNotesRequested, setClearNotesRequested] = useState(false);

  const [isEditingDecision, setIsEditingDecision] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [isLockedByPrescription, setIsLockedByPrescription] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');

  useEffect(() => {
    const validated =
      analysis?.validated_grade !== null &&
      analysis?.validated_grade !== undefined;
    setSelectedGrade(
      validated ? analysis.validated_grade : analysis?.predicted_grade ?? 0
    );
    setNotesDraft(analysis?.notes ?? '');
    setNotesDirty(false);
    setClearNotesRequested(false);
    setIsEditingDecision(false);
    setErrorMessage('');
    setIsLockedByPrescription(false);
    setSuccessMessage('');
  }, [
    analysis?.id,
    analysis?.validated_grade,
    analysis?.predicted_grade,
    analysis?.notes,
  ]);

  if (!analysis) {
    return null;
  }

  const aiInfo = getLocalizedGrade(analysis.predicted_grade);
  const validatedInfo = isAlreadyValidated
    ? getLocalizedGrade(analysis.validated_grade)
    : null;
  const isCorrected =
    isAlreadyValidated && analysis.validated_grade !== analysis.predicted_grade;
  const willCorrectAi = selectedGrade !== analysis.predicted_grade;
  const canDoctorValidate = doctor?.role === 'doctor';

  const handleNotesChange = (event) => {
    setNotesDraft(event.target.value);
    setNotesDirty(true);
    setClearNotesRequested(false);
    setErrorMessage('');
    setSuccessMessage('');
  };

  const handleClearNotes = () => {
    setNotesDraft('');
    setNotesDirty(true);
    setClearNotesRequested(true);
    setErrorMessage('');
    setSuccessMessage('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');

    const numericGrade = Number(selectedGrade);
    if (!Number.isInteger(numericGrade) || numericGrade < 0 || numericGrade > 4) {
      setErrorMessage(t('validation.invalidGrade'));
      return;
    }

    let notesPayload;
    if (!notesDirty) {
      notesPayload = undefined;
    } else if (clearNotesRequested || notesDraft.trim() === '') {
      notesPayload = analysis.notes !== null || clearNotesRequested ? null : undefined;
    } else {
      notesPayload = notesDraft.trim();
    }

    setIsSubmitting(true);
    try {
      const updatedAnalysis = await validateAnalysisGrade(
        analysis.id,
        {
          validatedGrade: numericGrade,
          notes: notesPayload,
        },
        token
      );

      setNotesDirty(false);
      setClearNotesRequested(false);
      setIsEditingDecision(false);
      setSuccessMessage(
        updatedAnalysis.validated_grade === updatedAnalysis.predicted_grade
          ? t('validation.confirmSuccess', {
              grade: updatedAnalysis.validated_grade,
              id: updatedAnalysis.id,
            })
          : t('validation.correctSuccess', {
              validated: updatedAnalysis.validated_grade,
              predicted: updatedAnalysis.predicted_grade,
            })
      );
      onValidated?.(updatedAnalysis);
    } catch (err) {
      if (err?.status === 401) {
        handleSessionExpired();
        navigate('/login', { replace: true });
        return;
      }
      if (err?.status === 409) {
        setIsLockedByPrescription(true);
      }
      setErrorMessage(
        err instanceof Error ? err.message : t('validation.genericError')
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section
      className={`${styles.panel} ${compact ? styles.panelCompact : ''}`}
      aria-labelledby={`validation-heading-${analysis.id}`}
    >
      <div className={styles.header}>
        <div className={styles.titleRow}>
          <ClipboardCheck size={18} className={styles.titleIcon} aria-hidden="true" />
          <h3 id={`validation-heading-${analysis.id}`} className={styles.title}>
            {t('validation.title')}
          </h3>
        </div>
        <div className={styles.headerActions}>
          {isAlreadyValidated &&
            canDoctorValidate &&
            !isLockedByPrescription &&
            !isEditingDecision && (
              <button
                type="button"
                className={styles.editToggleBtn}
                onClick={() => {
                  setIsEditingDecision(true);
                  setErrorMessage('');
                  setSuccessMessage('');
                }}
              >
                <Pencil size={13} aria-hidden="true" />
                <span>{t('validation.editDecisionBtn')}</span>
              </button>
            )}
          <span className={styles.examChip}>
            {t('validation.examChip', { id: analysis.id })}
          </span>
        </div>
      </div>

      <div className={styles.comparisonGrid}>
        <div className={styles.gradeCard}>
          <span className={styles.cardLabel}>
            {t('validation.aiPredictionLabel')}
          </span>
          <div className={styles.badgeRow}>
            <span
              className={`${styles.severityBadge} ${
                SEVERITY_BADGE_CLASS[aiInfo?.severity || 'none']
              }`}
            >
              {t('common.stage', { grade: analysis.predicted_grade })} ·{' '}
              {aiInfo?.label || '?'}
            </span>
          </div>
        </div>

        <div className={styles.gradeCard}>
          <span className={styles.cardLabel}>
            {t('validation.validationStatusLabel')}
          </span>
          {isAlreadyValidated && validatedInfo ? (
            <div className={styles.badgeRow}>
              <span
                className={`${styles.severityBadge} ${
                  SEVERITY_BADGE_CLASS[validatedInfo.severity]
                }`}
              >
                {t('common.stage', { grade: analysis.validated_grade })} ·{' '}
                {validatedInfo.label}
              </span>
              <span
                className={
                  isCorrected ? styles.tagCorrected : styles.tagConfirmed
                }
              >
                {isCorrected ? t('common.corrected') : t('common.confirmed')}
              </span>
              {analysis.validated_at && (
                <span className={styles.validatedDate}>
                  {t('validation.validatedOn', {
                    date: formatDateTime(analysis.validated_at, locale),
                  })}
                </span>
              )}
            </div>
          ) : (
            <div className={styles.badgeRow}>
              <span className={styles.tagPending}>
                <Clock size={14} aria-hidden="true" />
                <span>{t('common.pendingValidation')}</span>
              </span>
            </div>
          )}
        </div>
      </div>

      {isAlreadyValidated && !isEditingDecision ? (
        analysis.notes ? (
          <div className={styles.field}>
            <span className={styles.cardLabel}>
              {t('validation.notesLabel')}
            </span>
            <p className={styles.readOnlyNotes}>{analysis.notes}</p>
          </div>
        ) : null
      ) : !canDoctorValidate ? (
        <div className={styles.infoBox} role="status">
          <Info size={16} className={styles.alertIcon} aria-hidden="true" />
          <span>{t('validation.adminNotice')}</span>
        </div>
      ) : isLockedByPrescription ? (
        <div className={styles.warningBox} role="alert">
          <Lock size={16} className={styles.alertIcon} aria-hidden="true" />
          <span>{errorMessage || t('validation.lockedFallback')}</span>
        </div>
      ) : (
        <form className={styles.form} onSubmit={handleSubmit} noValidate>
          <div className={styles.field}>
            <span
              id={`validated-grade-label-${analysis.id}`}
              className={styles.label}
            >
              {t('validation.gradeLabel')}
            </span>
            <div
              className={styles.gradeChoices}
              role="radiogroup"
              aria-labelledby={`validated-grade-label-${analysis.id}`}
            >
              {Object.values(DR_GRADES).map((baseItem) => {
                const item = getLocalizedGrade(baseItem.grade) || baseItem;
                const isSelected = selectedGrade === item.grade;
                const isAiPick = analysis.predicted_grade === item.grade;
                return (
                  <button
                    key={item.grade}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    className={`${styles.gradeOptionBtn} ${
                      isSelected ? styles.gradeOptionSelected : ''
                    }`}
                    onClick={() => {
                      setSelectedGrade(item.grade);
                      setErrorMessage('');
                      setSuccessMessage('');
                    }}
                    disabled={isSubmitting}
                  >
                    <span className={styles.gradeOptionTop}>
                      <strong>{t('common.stage', { grade: item.grade })}</strong>
                      {isAiPick && (
                        <span className={styles.aiMiniTag}>
                          {t('common.aiTag')}
                        </span>
                      )}
                    </span>
                    <span className={styles.gradeOptionLabel}>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className={styles.field}>
            <div className={styles.notesLabelRow}>
              <label
                htmlFor={`validation-notes-${analysis.id}`}
                className={styles.label}
              >
                {t('validation.notesLabel')}
              </label>
              {(notesDraft.length > 0 || analysis.notes) && (
                <button
                  type="button"
                  className={styles.clearNotesBtn}
                  onClick={handleClearNotes}
                  disabled={isSubmitting}
                >
                  <RotateCcw size={13} aria-hidden="true" />
                  <span>{t('validation.clearNotes')}</span>
                </button>
              )}
            </div>
            <textarea
              id={`validation-notes-${analysis.id}`}
              rows={compact ? 2 : 3}
              maxLength={2000}
              value={notesDraft}
              onChange={handleNotesChange}
              placeholder={t('validation.notesPlaceholder')}
              className={styles.textarea}
              disabled={isSubmitting}
            />
            <span className={styles.fieldHint}>
              {clearNotesRequested
                ? t('validation.clearNotesHint')
                : !notesDirty && analysis.notes
                  ? t('validation.unchangedNotesHint')
                  : t('common.charactersCount', {
                      count: notesDraft.length,
                      max: '2 000',
                    })}
            </span>
          </div>

          {errorMessage && (
            <div className={styles.errorBox} role="alert">
              <AlertCircle size={16} className={styles.alertIcon} aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          )}

          {successMessage && (
            <div className={styles.successBox} role="status">
              <CheckCircle2 size={16} className={styles.alertIcon} aria-hidden="true" />
              <span>{successMessage}</span>
            </div>
          )}

          <div className={styles.actionsRow}>
            <button
              type="submit"
              className={styles.primaryBtn}
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <>
                  <span className={styles.spinner} aria-hidden="true" />
                  <span>{t('validation.submitting')}</span>
                </>
              ) : (
                <>
                  <CheckCircle2 size={16} aria-hidden="true" />
                  <span>
                    {willCorrectAi
                      ? t('validation.correctBtn', { grade: selectedGrade })
                      : t('validation.confirmBtn')}
                  </span>
                </>
              )}
            </button>

            {isAlreadyValidated && isEditingDecision && (
              <button
                type="button"
                className={styles.cancelEditBtn}
                disabled={isSubmitting}
                onClick={() => {
                  setSelectedGrade(analysis.validated_grade);
                  setNotesDraft(analysis.notes ?? '');
                  setNotesDirty(false);
                  setClearNotesRequested(false);
                  setErrorMessage('');
                  setIsEditingDecision(false);
                }}
              >
                {t('validation.cancelEditBtn')}
              </button>
            )}

            {!hideFollowUpLink && isAlreadyValidated && patientCin && (
              <Link
                to={`/history/${encodeURIComponent(patientCin)}`}
                className={styles.secondaryLinkBtn}
              >
                <FolderOpen size={15} aria-hidden="true" />
                <span>{t('validation.writeReport')}</span>
              </Link>
            )}
          </div>
        </form>
      )}
    </section>
  );
}
