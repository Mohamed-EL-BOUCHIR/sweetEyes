import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ChevronRight,
  Search,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useLanguage } from '../hooks/useLanguage';
import {
  listPatients,
  registerPatient,
  validateCinFormat,
} from '../services/patientService';
import styles from './PatientHistoryPage.module.css';

function getInitials(fullName) {
  if (!fullName) return 'PT';
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return fullName.slice(0, 2).toUpperCase();
}

export default function PatientHistoryPage() {
  const { token, handleSessionExpired } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const legacyCinParam = searchParams.get('cin') || '';

  const [patients, setPatients] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [filterQuery, setFilterQuery] = useState('');

  const [showAddForm, setShowAddForm] = useState(false);
  const [regCin, setRegCin] = useState('');
  const [regName, setRegName] = useState('');
  const [isRegistering, setIsRegistering] = useState(false);
  const [regError, setRegError] = useState('');

  useEffect(() => {
    document.title = t('history.pageTitle');
  }, [t]);

  useEffect(() => {
    if (!token || legacyCinParam) {
      return undefined;
    }
    const controller = new AbortController();
    setIsLoading(true);
    setLoadError('');

    listPatients(token, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setPatients(Array.isArray(data) ? data : []);
        }
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        if (err?.status === 401) {
          handleSessionExpired();
          navigate('/login', { replace: true });
          return;
        }
        setLoadError(
          err instanceof Error ? err.message : t('dashboard.genericError')
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      });

    return () => controller.abort();
  }, [token, legacyCinParam, handleSessionExpired, navigate, t]);

  const filteredPatients = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    if (!q) return patients;
    return patients.filter(
      (p) =>
        p.full_name.toLowerCase().includes(q) ||
        p.cin.toLowerCase().includes(q)
    );
  }, [patients, filterQuery]);

  if (legacyCinParam) {
    return (
      <Navigate
        to={`/history/${encodeURIComponent(legacyCinParam.trim().toUpperCase())}`}
        replace
      />
    );
  }

  const handleRegisterSubmit = async (event) => {
    event.preventDefault();
    setRegError('');

    const cinErr = validateCinFormat(regCin);
    if (cinErr) {
      setRegError(cinErr);
      return;
    }
    if (!regName.trim()) {
      setRegError(t('history.missingName'));
      return;
    }

    setIsRegistering(true);
    try {
      const { patient } = await registerPatient(
        { cin: regCin, fullName: regName },
        token
      );
      navigate(`/history/${encodeURIComponent(patient.cin)}`);
    } catch (err) {
      if (err?.status === 401) {
        handleSessionExpired();
        navigate('/login', { replace: true });
        return;
      }
      setRegError(
        err instanceof Error ? err.message : t('dashboard.genericError')
      );
    } finally {
      setIsRegistering(false);
    }
  };

  return (
    <div className={styles.page}>
      <header className={styles.topBar}>
        <h1 className={styles.title}>{t('history.title')}</h1>

        <button
          type="button"
          className={showAddForm ? styles.secondaryBtn : styles.primaryBtn}
          onClick={() => {
            setShowAddForm((prev) => !prev);
            setRegError('');
          }}
          aria-expanded={showAddForm}
        >
          {showAddForm ? (
            <>
              <X size={16} aria-hidden="true" />
              <span>{t('history.closeForm')}</span>
            </>
          ) : (
            <>
              <UserPlus size={16} aria-hidden="true" />
              <span>{t('history.newPatient')}</span>
            </>
          )}
        </button>
      </header>

      {showAddForm && (
        <section
          className={styles.addCard}
          aria-labelledby="new-patient-heading"
        >
          <h2 id="new-patient-heading" className={styles.addCardTitle}>
            {t('history.registerTitle')}
          </h2>

          {regError && (
            <div className={styles.errorBox} role="alert">
              <AlertCircle size={16} aria-hidden="true" />
              <span>{regError}</span>
            </div>
          )}

          <form
            className={styles.addForm}
            onSubmit={handleRegisterSubmit}
            noValidate
          >
            <div className={styles.field}>
              <label htmlFor="new-patient-cin" className={styles.label}>
                {t('history.cinLabel')}
              </label>
              <input
                id="new-patient-cin"
                type="text"
                autoFocus
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="characters"
                spellCheck={false}
                value={regCin}
                onChange={(e) => setRegCin(e.target.value.toUpperCase())}
                placeholder="D145678912"
                maxLength={32}
                disabled={isRegistering}
                className={styles.input}
                required
              />
            </div>

            <div className={styles.field}>
              <label htmlFor="new-patient-name" className={styles.label}>
                {t('history.fullNameLabel')}
              </label>
              <input
                id="new-patient-name"
                type="text"
                value={regName}
                onChange={(e) => setRegName(e.target.value)}
                placeholder={t('history.fullNamePlaceholder')}
                maxLength={200}
                disabled={isRegistering}
                className={styles.input}
                required
              />
            </div>

            <button
              type="submit"
              className={styles.primaryBtn}
              disabled={isRegistering}
            >
              <UserPlus size={16} aria-hidden="true" />
              <span>
                {isRegistering
                  ? t('history.registering')
                  : t('history.registerSubmit')}
              </span>
            </button>
          </form>
        </section>
      )}

      <div className={styles.searchBar}>
        <label htmlFor="patients-filter-input" className="visually-hidden">
          {t('history.filterPlaceholder')}
        </label>
        <Search size={16} className={styles.searchIcon} aria-hidden="true" />
        <input
          id="patients-filter-input"
          type="search"
          value={filterQuery}
          onChange={(e) => setFilterQuery(e.target.value)}
          placeholder={t('history.filterPlaceholder')}
          className={styles.searchInput}
        />
      </div>

      {loadError && (
        <div className={styles.errorBox} role="alert">
          <AlertCircle size={17} aria-hidden="true" />
          <span>{loadError}</span>
        </div>
      )}

      {isLoading ? (
        <div className={styles.skeletonList} role="status">
          <span className="visually-hidden">{t('common.loading')}</span>
          <div className={styles.skeletonRow} aria-hidden="true" />
          <div className={styles.skeletonRow} aria-hidden="true" />
          <div className={styles.skeletonRow} aria-hidden="true" />
        </div>
      ) : patients.length === 0 ? (
        <div className={styles.emptyCard}>
          <Users size={26} aria-hidden="true" />
          <p>{t('history.noPatientsYet')}</p>
          <button
            type="button"
            className={styles.primaryBtn}
            onClick={() => setShowAddForm(true)}
          >
            <UserPlus size={16} aria-hidden="true" />
            <span>{t('history.newPatient')}</span>
          </button>
        </div>
      ) : filteredPatients.length === 0 ? (
        <div className={styles.emptyCard}>
          <Search size={24} aria-hidden="true" />
          <p>{t('history.noPatientsMatch')}</p>
        </div>
      ) : (
        <ul className={styles.patientList}>
          {filteredPatients.map((patient) => (
            <li key={patient.id}>
              <Link
                to={`/history/${encodeURIComponent(patient.cin)}`}
                className={styles.patientRow}
              >
                <div className={styles.patientMain}>
                  <span className={styles.avatar} aria-hidden="true">
                    {getInitials(patient.full_name)}
                  </span>
                  <div className={styles.patientText}>
                    <strong className={styles.patientName}>
                      {patient.full_name}
                    </strong>
                    <code className={styles.cinBadge}>{patient.cin}</code>
                  </div>
                </div>

                <div className={styles.patientMeta}>
                  {patient.pending_analyses > 0 && (
                    <span className={styles.reviewPill}>
                      {t('history.needsReviewBadge', {
                        count: patient.pending_analyses,
                      })}
                    </span>
                  )}
                  <span className={styles.countPill}>
                    {t('history.docsCount', { count: patient.total_documents })}
                  </span>
                  <span className={styles.countPill}>
                    {t('history.examsCount', { count: patient.total_analyses })}
                  </span>
                  <ChevronRight
                    size={18}
                    className={`${styles.chevron} rtl-flip`}
                    aria-hidden="true"
                  />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
