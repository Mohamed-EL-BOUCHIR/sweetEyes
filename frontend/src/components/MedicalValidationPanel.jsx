import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileText,
  Info,
  Lock,
  RotateCcw,
} from 'lucide-react';
import { DR_GRADES, getGradeInfo } from '../constants/drGrades';
import { useAuth } from '../hooks/useAuth';
import { validateAnalysisGrade } from '../services/analysisService';
import styles from './MedicalValidationPanel.module.css';

const SEVERITY_BADGE_CLASS = {
  none: styles.badgeNone,
  low: styles.badgeLow,
  moderate: styles.badgeModerate,
  high: styles.badgeHigh,
  critical: styles.badgeCritical,
};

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

/**
 * Panneau réutilisable de validation médicale du stade IA (SCRUM-71 / US20).
 * - Affiche toujours le stade IA original séparément du stade validé.
 * - Gère explicitement le stade 0 (valide) vs null (non validé).
 * - Omet `notes` si non modifié (préserve l'existant), envoie `null` si effacé.
 * - Attend HTTP 200 avant d'afficher l'examen comme validé.
 */
export default function MedicalValidationPanel({
  analysis,
  patientCin = '',
  onValidated,
  compact = false,
}) {
  const { token, doctor, handleSessionExpired } = useAuth();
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

  const aiInfo = getGradeInfo(analysis.predicted_grade);
  const validatedInfo = isAlreadyValidated
    ? getGradeInfo(analysis.validated_grade)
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
      setErrorMessage(
        'Veuillez choisir un stade médical valide compris entre 0 et 4.'
      );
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
      setSuccessMessage(
        updatedAnalysis.validated_grade === updatedAnalysis.predicted_grade
          ? `Stade ${updatedAnalysis.validated_grade} confirmé médicalement (Examen #${updatedAnalysis.id}).`
          : `Stade corrigé médicalement au Stade ${updatedAnalysis.validated_grade} (prédiction IA initiale conservée : Stade ${updatedAnalysis.predicted_grade}).`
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
        err instanceof Error
          ? err.message
          : 'Impossible de valider médicalement cet examen.'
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
          <h3
            id={`validation-heading-${analysis.id}`}
            className={styles.title}
          >
            Validation médicale du stade (US20)
          </h3>
        </div>
        <span className={styles.examChip}>Examen #{analysis.id}</span>
      </div>

      <div className={styles.comparisonGrid}>
        <div className={styles.gradeCard}>
          <span className={styles.cardLabel}>Prédiction IA (originale)</span>
          <div className={styles.badgeRow}>
            <span
              className={`${styles.severityBadge} ${
                SEVERITY_BADGE_CLASS[aiInfo?.severity || 'none']
              }`}
            >
              Stade {analysis.predicted_grade} — {aiInfo?.label || 'Inconnu'}
            </span>
          </div>
        </div>

        <div className={styles.gradeCard}>
          <span className={styles.cardLabel}>Statut de validation médicale</span>
          {isAlreadyValidated && validatedInfo ? (
            <div className={styles.badgeRow}>
              <span
                className={`${styles.severityBadge} ${
                  SEVERITY_BADGE_CLASS[validatedInfo.severity]
                }`}
              >
                Stade {analysis.validated_grade} — {validatedInfo.label}
              </span>
              <span
                className={
                  isCorrected ? styles.tagCorrected : styles.tagConfirmed
                }
              >
                {isCorrected ? 'Corrigé' : 'Confirmé'}
              </span>
              {analysis.validated_at && (
                <span className={styles.validatedDate}>
                  le {formatDateTime(analysis.validated_at)}
                </span>
              )}
            </div>
          ) : (
            <div className={styles.badgeRow}>
              <span className={styles.tagPending}>
                <Clock size={14} aria-hidden="true" />
                <span>En attente de validation médecin</span>
              </span>
            </div>
          )}
        </div>
      </div>

      {!canDoctorValidate ? (
        <div className={styles.infoBox} role="status">
          <Info size={16} className={styles.alertIcon} aria-hidden="true" />
          <span>
            Connecté avec un compte administrateur : seul le médecin
            propriétaire de l&apos;examen (rôle <code>doctor</code>) peut
            confirmer ou corriger le stade prédit.
          </span>
        </div>
      ) : isLockedByPrescription ? (
        <div className={styles.warningBox} role="alert">
          <Lock size={16} className={styles.alertIcon} aria-hidden="true" />
          <span>
            {errorMessage ||
              "Cet examen est déjà associé à une ordonnance et sa validation médicale est verrouillée."}
          </span>
        </div>
      ) : (
        <form className={styles.form} onSubmit={handleSubmit} noValidate>
          <div className={styles.field}>
            <span
              id={`validated-grade-label-${analysis.id}`}
              className={styles.label}
            >
              Stade retenu par le médecin (0 à 4)
            </span>
            <div
              className={styles.gradeChoices}
              role="radiogroup"
              aria-labelledby={`validated-grade-label-${analysis.id}`}
            >
              {Object.values(DR_GRADES).map((item) => {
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
                      <strong>Stade {item.grade}</strong>
                      {isAiPick && <span className={styles.aiMiniTag}>IA</span>}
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
                Observations médicales (optionnel)
              </label>
              {(notesDraft.length > 0 || analysis.notes) && (
                <button
                  type="button"
                  className={styles.clearNotesBtn}
                  onClick={handleClearNotes}
                  disabled={isSubmitting}
                >
                  <RotateCcw size={13} aria-hidden="true" />
                  <span>Effacer les observations</span>
                </button>
              )}
            </div>
            <textarea
              id={`validation-notes-${analysis.id}`}
              rows={compact ? 2 : 3}
              maxLength={2000}
              value={notesDraft}
              onChange={handleNotesChange}
              placeholder="Ex. Hémorragies intrarétiniennes confirmées, contrôle recommandé sous 3 mois."
              className={styles.textarea}
              disabled={isSubmitting}
            />
            <span className={styles.fieldHint}>
              {clearNotesRequested
                ? 'Les observations existantes seront effacées lors de la validation.'
                : !notesDirty && analysis.notes
                  ? 'Non modifié : les observations existantes seront conservées.'
                  : `${notesDraft.length} / 2 000 caractères`}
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
                  <span>Validation en cours...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 size={16} aria-hidden="true" />
                  <span>
                    {willCorrectAi
                      ? `Corriger et valider (Stade ${selectedGrade})`
                      : `Confirmer le stade IA (Stade ${selectedGrade})`}
                  </span>
                </>
              )}
            </button>

            {isAlreadyValidated && patientCin && (
              <Link
                to={`/reports?cin=${encodeURIComponent(
                  patientCin
                )}&analysisId=${analysis.id}`}
                className={styles.secondaryLinkBtn}
              >
                <FileText size={15} aria-hidden="true" />
                <span>Rédiger un rapport / ordonnance</span>
              </Link>
            )}
          </div>
        </form>
      )}
    </section>
  );
}
