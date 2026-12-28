import { useLanguage } from '../hooks/useLanguage';
import styles from '../pages/ReportPrescriptionPage.module.css';

function formatDate(value, locale, options) {
  if (!value) return '-';
  const date = new Date(
    /^\d{4}-\d{2}-\d{2}$/.test(String(value)) ? `${value}T00:00:00` : value
  );
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat(locale, options).format(date);
}

/**
 * Printable medical document sheet (report or prescription).
 */
export default function DocumentSheet({ doc }) {
  const { t, locale, getLocalizedGrade } = useLanguage();
  const items = doc.items || [];
  const isRx = doc.document_type === 'prescription' || items.length > 0;
  const aiInfo =
    doc.predicted_grade !== null && doc.predicted_grade !== undefined
      ? getLocalizedGrade(doc.predicted_grade)
      : null;
  const validatedInfo =
    doc.validated_grade !== null && doc.validated_grade !== undefined
      ? getLocalizedGrade(doc.validated_grade)
      : null;

  return (
    <article className={styles.documentSheet}>
      <header className={styles.docHeader}>
        <div>
          <p className={styles.docBrand}>{t('reports.docBrand')}</p>
          <h2 className={styles.docTitle}>
            {isRx
              ? t('reports.docTitlePrescription')
              : t('reports.docTitleReport')}
          </h2>
        </div>
        <div className={styles.docMetaRight}>
          <p>
            {t('reports.docDate')}{' '}
            <strong>
              {formatDate(doc.issued_at, locale, { dateStyle: 'long' })}
            </strong>
          </p>
          {doc.reference && (
            <p>
              {t('reports.docReference')}{' '}
              <code className={styles.docCode}>{doc.reference}</code>
            </p>
          )}
        </div>
      </header>

      <div className={styles.docPartiesGrid}>
        <div className={styles.docPartyBox}>
          <h4>{t('reports.docSignerTitle')}</h4>
          <p className={styles.docStrong}>{doc.doctor?.full_name}</p>
          <p>{doc.doctor?.specialty}</p>
          {doc.doctor?.email && (
            <p className={styles.docMuted}>{doc.doctor.email}</p>
          )}
        </div>
        <div className={styles.docPartyBox}>
          <h4>{t('reports.docPatientTitle')}</h4>
          <p className={styles.docStrong}>{doc.patient?.full_name}</p>
          <p>
            CIN : <code className={styles.docCode}>{doc.patient?.cin}</code>
          </p>
          {doc.analysis_id && (
            <p className={styles.docMuted}>
              {t('reports.docExamMeta', {
                id: doc.analysis_id,
                date: formatDate(doc.analyzed_at, locale, {
                  dateStyle: 'medium',
                }),
              })}
            </p>
          )}
        </div>
      </div>

      {(aiInfo || validatedInfo) && (
        <div className={styles.docBlock}>
          <h4>{t('reports.docEvalTitle')}</h4>
          <div className={styles.docEvalGrid}>
            {aiInfo && (
              <div>
                <span className={styles.docLabel}>
                  {t('reports.docAiInitial')}
                </span>
                <p>
                  {t('common.stage', { grade: doc.predicted_grade })} ·{' '}
                  {aiInfo.label}
                </p>
              </div>
            )}
            {validatedInfo && (
              <div>
                <span className={styles.docLabel}>
                  {t('reports.docValidatedByDoctor')}
                </span>
                <p className={styles.docStrong}>
                  {t('common.stage', { grade: doc.validated_grade })} ·{' '}
                  {validatedInfo.label}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {doc.diagnosis_note && (
        <div className={styles.docBlock}>
          <h4>{t('reports.docObsTitle')}</h4>
          <p className={styles.docParagraph}>{doc.diagnosis_note}</p>
        </div>
      )}

      {items.length > 0 && (
        <div className={styles.docBlock}>
          <h4>{t('reports.docRxTitle')}</h4>
          <div className={styles.docTableWrap}>
            <table className={styles.docTable}>
              <thead>
                <tr>
                  <th scope="col">{t('reports.thItem')}</th>
                  <th scope="col">{t('reports.thDosage')}</th>
                  <th scope="col">{t('reports.thFrequency')}</th>
                  <th scope="col">{t('reports.thDuration')}</th>
                  <th scope="col">{t('reports.thInstructions')}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item, idx) => (
                  <tr key={item.id ?? idx}>
                    <td>
                      <strong>{item.item_name}</strong>
                    </td>
                    <td>{item.dosage || '-'}</td>
                    <td>{item.frequency || '-'}</td>
                    <td>{item.duration || '-'}</td>
                    <td>{item.instructions || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {doc.recommendations && (
        <div className={styles.docBlock}>
          <h4>{t('reports.docRecTitle')}</h4>
          <p className={styles.docParagraph}>{doc.recommendations}</p>
        </div>
      )}

      <div className={styles.docFooterMeta}>
        <p>
          <strong>{t('reports.docFollowUp')}</strong>{' '}
          {doc.follow_up_date
            ? formatDate(doc.follow_up_date, locale, { dateStyle: 'long' })
            : t('common.notSpecified')}
        </p>
        <p className={styles.docDisclaimer}>{t('reports.docDisclaimer')}</p>
      </div>
    </article>
  );
}
