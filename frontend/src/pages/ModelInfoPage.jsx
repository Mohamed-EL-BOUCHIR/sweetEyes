import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Cpu,
  Database,
  ExternalLink,
  Eye,
  Filter,
  GraduationCap,
  Lock,
  Scale,
  ShieldAlert,
} from 'lucide-react';
import DisclaimerBanner from '../components/DisclaimerBanner';
import { MODEL_INFO } from '../config/api';
import { useLanguage } from '../hooks/useLanguage';
import styles from './ModelInfoPage.module.css';

const LIMITATION_ICONS = [
  GraduationCap,
  AlertTriangle,
  Database,
  Eye,
  Filter,
  Scale,
];

export default function ModelInfoPage() {
  const { t } = useLanguage();

  useEffect(() => {
    document.title = t('model.pageTitle');
  }, [t]);

  const limitations = t('model.limitations');

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <span className={styles.badge}>
          <ShieldAlert size={15} aria-hidden="true" />
          <span>{t('model.badge')}</span>
        </span>
        <h1 className={styles.title}>{t('model.title')}</h1>
        <p className={styles.subtitle}>{t('model.subtitle')}</p>
      </header>

      <section className={styles.section} aria-labelledby="source-heading">
        <h2 id="source-heading" className={styles.sectionTitle}>
          <Cpu size={19} aria-hidden="true" />
          <span>{t('model.sec1Title')}</span>
        </h2>

        <div className={styles.specCard}>
          <dl className={styles.specGrid}>
            <div className={styles.specRow}>
              <dt>{t('model.mainModel')}</dt>
              <dd>{MODEL_INFO.displayName}</dd>
            </div>
            <div className={styles.specRow}>
              <dt>{t('model.publishedSource')}</dt>
              <dd>
                <a
                  href={MODEL_INFO.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className={styles.externalLink}
                >
                  <span>{MODEL_INFO.source}</span>
                  <ExternalLink size={14} aria-hidden="true" />
                </a>
              </dd>
            </div>
            <div className={styles.specRow}>
              <dt>{t('model.versionRevision')}</dt>
              <dd>
                <code className={styles.code}>{MODEL_INFO.version}</code>
              </dd>
            </div>
            <div className={styles.specRow}>
              <dt>{t('model.license')}</dt>
              <dd>{MODEL_INFO.license}</dd>
            </div>
            <div className={styles.specRow}>
              <dt>{t('model.preFilter')}</dt>
              <dd>{MODEL_INFO.retinalFilter}</dd>
            </div>
            <div className={styles.specRow}>
              <dt>{t('model.architecture')}</dt>
              <dd>{MODEL_INFO.architecture}</dd>
            </div>
            <div className={styles.specRow}>
              <dt>{t('model.frameworkInput')}</dt>
              <dd>
                {MODEL_INFO.framework} · {MODEL_INFO.inputShape}
              </dd>
            </div>
            <div className={styles.specRow}>
              <dt>{t('model.trainingSet')}</dt>
              <dd>{MODEL_INFO.dataset}</dd>
            </div>
            <div className={styles.specRow}>
              <dt>{t('model.outputs')}</dt>
              <dd>{MODEL_INFO.outputClasses}</dd>
            </div>
          </dl>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="metrics-heading">
        <h2 id="metrics-heading" className={styles.sectionTitle}>
          <Database size={19} aria-hidden="true" />
          <span>{t('model.sec2Title')}</span>
        </h2>

        <div className={styles.kpiGrid}>
          <article className={styles.kpiCard}>
            <span className={styles.kpiLabel}>{t('model.kpiQwkAptos')}</span>
            <strong className={styles.kpiValue}>{MODEL_INFO.metrics.qwk}</strong>
            <span className={styles.kpiHint}>
              {t('model.kpiQwkAptosHint', {
                r0: MODEL_INFO.metrics.grade0Recall,
                r4: MODEL_INFO.metrics.grade4Recall,
              })}
            </span>
          </article>

          <article className={styles.kpiCard}>
            <span className={styles.kpiLabel}>{t('model.kpiQwkIdrid')}</span>
            <strong className={styles.kpiValue}>
              {MODEL_INFO.externalEvaluation.qwk}
            </strong>
            <span className={styles.kpiHint}>
              {MODEL_INFO.externalEvaluation.dataset}
            </span>
          </article>

          <article className={styles.kpiCard}>
            <span className={styles.kpiLabel}>{t('model.kpiWithinOne')}</span>
            <strong className={styles.kpiValue}>
              {MODEL_INFO.externalEvaluation.accuracyWithinOneGrade}
            </strong>
            <span className={styles.kpiHint}>{t('model.kpiWithinOneHint')}</span>
          </article>

          <article className={styles.kpiCard}>
            <span className={styles.kpiLabel}>{t('model.kpiLatency')}</span>
            <strong className={styles.kpiValue}>
              {MODEL_INFO.externalEvaluation.avgInferenceTime}
            </strong>
            <span className={styles.kpiHint}>{t('model.kpiLatencyHint')}</span>
          </article>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="limits-heading">
        <h2 id="limits-heading" className={styles.sectionTitle}>
          <Lock size={19} aria-hidden="true" />
          <span>{t('model.sec3Title')}</span>
        </h2>

        <div className={styles.limitsGrid}>
          {Array.isArray(limitations) &&
            limitations.map((item, idx) => {
              const Icon = LIMITATION_ICONS[idx] || AlertTriangle;
              return (
                <article key={item.title} className={styles.limitCard}>
                  <div className={styles.limitHeader}>
                    <Icon
                      size={18}
                      className={styles.limitIcon}
                      aria-hidden="true"
                    />
                    <h3 className={styles.limitTitle}>{item.title}</h3>
                  </div>
                  <p className={styles.limitText}>{item.description}</p>
                </article>
              );
            })}
        </div>
      </section>

      <DisclaimerBanner showDetailsLink={false} />

      <div className={styles.ctaRow}>
        <Link to="/analyze" className={styles.ctaButton}>
          <span>{t('model.ctaAnalyze')}</span>
          <ArrowRight size={17} className="rtl-flip" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
