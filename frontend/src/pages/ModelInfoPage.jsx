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
import styles from './ModelInfoPage.module.css';

const KNOWN_LIMITATIONS = [
  {
    icon: GraduationCap,
    title: 'Prototype académique non validé cliniquement',
    description:
      "Sweet Eyes est un prototype développé dans un cadre universitaire. Il n'est pas certifié comme dispositif médical et ne remplace jamais l'examen d'un ophtalmologue.",
  },
  {
    icon: AlertTriangle,
    title: 'Performances réduites sur les stades intermédiaires',
    description:
      'Lors de notre évaluation externe initiale sur IDRiD, le modèle distingue mieux les cas extrêmes que les stades intermédiaires (Légère et Modérée), où des faux négatifs restent possibles.',
  },
  {
    icon: Database,
    title: 'Décalage de distribution (hors APTOS 2019)',
    description:
      "Le modèle ayant été entraîné sur APTOS 2019, ses performances peuvent varier selon les caméras rétiniennes, les conditions d'acquisition et les populations de patients.",
  },
  {
    icon: Eye,
    title: 'Pathologies oculaires non couvertes',
    description:
      "Le classifieur estime uniquement les 5 stades de rétinopathie diabétique. Il ne détecte pas l'œdème maculaire diabétique (OMD, qui nécessite une OCT), ni le glaucome ou la DMLA.",
  },
  {
    icon: Filter,
    title: "Qualité d'image et filtrage pré-analyse",
    description:
      "Bien qu'un filtre MobileNetV2 rejette les images non rétiniennes ou incertaines, une photographie floue, mal centrée ou mal éclairée peut dégrader la fiabilité de la prédiction.",
  },
  {
    icon: Scale,
    title: 'Scores Softmax non calibrés & confidentialité',
    description:
      "Les pourcentages affichés sont des sorties Softmax brutes et non des probabilités cliniques calibrées. Par confidentialité, les photographies ne sont pas conservées de façon permanente.",
  },
];

export default function ModelInfoPage() {
  useEffect(() => {
    document.title = 'Modèle IA & Limites | Sweet Eyes';
  }, []);

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <span className={styles.badge}>
          <ShieldAlert size={15} aria-hidden="true" />
          <span>Transparence &amp; Limites IA</span>
        </span>
        <h1 className={styles.title}>
          Informations sur le modèle et limites connues
        </h1>
        <p className={styles.subtitle}>
          Traçabilité complète du modèle d&apos;intelligence artificielle utilisé
          par Sweet Eyes, de sa source et de ses limites d&apos;interprétation
          dans un contexte académique.
        </p>
      </header>

      <section className={styles.section} aria-labelledby="source-heading">
        <h2 id="source-heading" className={styles.sectionTitle}>
          <Cpu size={19} aria-hidden="true" />
          <span>1. Source, version et pipeline d&apos;analyse</span>
        </h2>

        <div className={styles.specCard}>
          <dl className={styles.specGrid}>
            <div className={styles.specRow}>
              <dt>Modèle principal</dt>
              <dd>{MODEL_INFO.displayName}</dd>
            </div>
            <div className={styles.specRow}>
              <dt>Source publiée</dt>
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
              <dt>Version &amp; révision</dt>
              <dd>
                <code className={styles.code}>{MODEL_INFO.version}</code>
              </dd>
            </div>
            <div className={styles.specRow}>
              <dt>Licence</dt>
              <dd>{MODEL_INFO.license}</dd>
            </div>
            <div className={styles.specRow}>
              <dt>Filtre pré-analyse</dt>
              <dd>{MODEL_INFO.retinalFilter}</dd>
            </div>
            <div className={styles.specRow}>
              <dt>Architecture</dt>
              <dd>{MODEL_INFO.architecture}</dd>
            </div>
            <div className={styles.specRow}>
              <dt>Framework &amp; entrée</dt>
              <dd>
                {MODEL_INFO.framework} — {MODEL_INFO.inputShape}
              </dd>
            </div>
            <div className={styles.specRow}>
              <dt>Jeu d&apos;entraînement</dt>
              <dd>{MODEL_INFO.dataset}</dd>
            </div>
            <div className={styles.specRow}>
              <dt>Sorties</dt>
              <dd>{MODEL_INFO.outputClasses}</dd>
            </div>
          </dl>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="metrics-heading">
        <h2 id="metrics-heading" className={styles.sectionTitle}>
          <Database size={19} aria-hidden="true" />
          <span>2. Performances publiées et évaluation externe</span>
        </h2>

        <div className={styles.kpiGrid}>
          <article className={styles.kpiCard}>
            <span className={styles.kpiLabel}>QWK publié (APTOS 2019)</span>
            <strong className={styles.kpiValue}>{MODEL_INFO.metrics.qwk}</strong>
            <span className={styles.kpiHint}>
              Rappel Stade 0 : {MODEL_INFO.metrics.grade0Recall} · Stade 4 :{' '}
              {MODEL_INFO.metrics.grade4Recall}
            </span>
          </article>

          <article className={styles.kpiCard}>
            <span className={styles.kpiLabel}>QWK externe (IDRiD)</span>
            <strong className={styles.kpiValue}>
              {MODEL_INFO.externalEvaluation.qwk}
            </strong>
            <span className={styles.kpiHint}>
              {MODEL_INFO.externalEvaluation.dataset}
            </span>
          </article>

          <article className={styles.kpiCard}>
            <span className={styles.kpiLabel}>Précision à ±1 stade</span>
            <strong className={styles.kpiValue}>
              {MODEL_INFO.externalEvaluation.accuracyWithinOneGrade}
            </strong>
            <span className={styles.kpiHint}>
              7/8 erreurs à un seul grade d&apos;écart
            </span>
          </article>

          <article className={styles.kpiCard}>
            <span className={styles.kpiLabel}>Temps moyen d&apos;inférence</span>
            <strong className={styles.kpiValue}>
              {MODEL_INFO.externalEvaluation.avgInferenceTime}
            </strong>
            <span className={styles.kpiHint}>
              Exécution locale vérifiée sans GPU
            </span>
          </article>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="limits-heading">
        <h2 id="limits-heading" className={styles.sectionTitle}>
          <Lock size={19} aria-hidden="true" />
          <span>3. Limites connues et précautions</span>
        </h2>

        <div className={styles.limitsGrid}>
          {KNOWN_LIMITATIONS.map((item) => {
            const Icon = item.icon;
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
          <span>Aller à l&apos;outil d&apos;analyse</span>
          <ArrowRight size={17} aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
