import { Check } from 'lucide-react';
import styles from './ProgressMap.module.css';

/**
 * Subtle, non-overpowering step progress map.
 *
 * @param {{
 *   steps: Array<{ id: number, label: string }>,
 *   currentStep: number,
 *   maxReachedStep?: number,
 *   onSelectStep?: (stepId: number) => void,
 *   ariaLabel: string
 * }} props
 */
export default function ProgressMap({
  steps,
  currentStep,
  maxReachedStep = currentStep,
  onSelectStep,
  ariaLabel,
}) {
  return (
    <nav className={styles.nav} aria-label={ariaLabel}>
      <ol className={styles.list}>
        {steps.map((step, index) => {
          const isCurrent = step.id === currentStep;
          const isCompleted = step.id < currentStep;
          const isClickable =
            Boolean(onSelectStep) &&
            step.id !== currentStep &&
            step.id <= maxReachedStep;

          const content = (
            <>
              <span
                className={`${styles.dot} ${
                  isCurrent
                    ? styles.dotCurrent
                    : isCompleted
                      ? styles.dotDone
                      : ''
                }`}
                aria-hidden="true"
              >
                {isCompleted ? (
                  <Check size={11} strokeWidth={2.8} />
                ) : (
                  index + 1
                )}
              </span>
              <span
                className={`${styles.label} ${
                  isCurrent
                    ? styles.labelCurrent
                    : isCompleted
                      ? styles.labelDone
                      : ''
                }`}
              >
                {step.label}
              </span>
            </>
          );

          return (
            <li key={step.id} className={styles.item}>
              {isClickable ? (
                <button
                  type="button"
                  className={styles.stepButton}
                  onClick={() => onSelectStep(step.id)}
                >
                  {content}
                </button>
              ) : (
                <span
                  className={styles.stepStatic}
                  aria-current={isCurrent ? 'step' : undefined}
                >
                  {content}
                </span>
              )}

              {index < steps.length - 1 && (
                <span
                  className={`${styles.connector} ${
                    isCompleted ? styles.connectorDone : ''
                  }`}
                  aria-hidden="true"
                />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
