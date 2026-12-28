import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Info,
  Lock,
  LogIn,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useLanguage } from '../hooks/useLanguage';
import styles from './LoginPage.module.css';

const DEMO_ACCOUNTS = [
  {
    name: 'Dr. Mohamed SOUABNI',
    role: 'Ophthalmology',
    email: 'dr.souabni@sweeteyes.local',
    password: 'SouabniEyes2026!',
  },
  {
    name: 'Dr. Mohamed EL BOUCHIR',
    role: 'Admin',
    email: 'dr.elbouchir@sweeteyes.local',
    password: 'ElBouchirEyes2026!',
  },
  {
    name: 'Dr. Yahya BERGHABI',
    role: 'Retina Specialist',
    email: 'dr.berghabi@sweeteyes.local',
    password: 'BerghabiEyes2026!',
  },
  {
    name: 'Dr. Amine JABRANE',
    role: 'Endocrinology',
    email: 'dr.jabrane@sweeteyes.local',
    password: 'JabraneEyes2026!',
  },
];

export default function LoginPage() {
  const {
    isAuthenticated,
    isInitializing,
    sessionNotice,
    login,
    clearSessionNotice,
  } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const location = useLocation();
  const emailInputRef = useRef(null);
  const passwordInputRef = useRef(null);
  const submitBtnRef = useRef(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  const redirectTo = location.state?.from?.pathname || '/analyze';

  useEffect(() => {
    document.title = t('login.pageTitle');
  }, [t]);

  useEffect(() => {
    if (!isInitializing && isAuthenticated) {
      navigate(redirectTo, { replace: true });
    }
  }, [isAuthenticated, isInitializing, navigate, redirectTo]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    clearSessionNotice();

    if (!email.trim() || !password) {
      setError(t('login.missingFields'));
      if (!email.trim()) {
        emailInputRef.current?.focus();
      } else {
        passwordInputRef.current?.focus();
      }
      return;
    }

    setIsSubmitting(true);
    try {
      await login(email.trim(), password);
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : t('login.genericError'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleFillDemo = (account) => {
    setEmail(account.email);
    setPassword(account.password);
    setError('');
    clearSessionNotice();
    submitBtnRef.current?.focus();
  };

  return (
    <div className={styles.wrapper}>
      <section className={styles.card} aria-labelledby="login-heading">
        <header className={styles.header}>
          <div className={styles.badge}>
            <ShieldCheck size={16} aria-hidden="true" />
            <span>{t('login.badge')}</span>
          </div>
          <h1 id="login-heading" className={styles.title}>
            {t('login.title')}
          </h1>
          <p className={styles.subtitle}>{t('login.subtitle')}</p>
        </header>

        {sessionNotice && !error && (
          <div className={styles.noticeBox} role="status">
            <Info size={18} className={styles.noticeIcon} aria-hidden="true" />
            <span>{sessionNotice}</span>
          </div>
        )}

        {error && (
          <div id="login-form-error" className={styles.errorBox} role="alert">
            <AlertCircle
              size={18}
              className={styles.errorIcon}
              aria-hidden="true"
            />
            <span>{error}</span>
          </div>
        )}

        <form className={styles.form} onSubmit={handleSubmit} noValidate>
          <div className={styles.field}>
            <label htmlFor="doctor-email" className={styles.label}>
              {t('login.emailLabel')}
            </label>
            <div className={styles.inputGroup}>
              <Mail
                size={16}
                className={styles.inputIcon}
                aria-hidden="true"
              />
              <input
                ref={emailInputRef}
                id="doctor-email"
                name="email"
                type="email"
                autoComplete="email"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                enterKeyHint="next"
                required
                aria-invalid={Boolean(error && !email.trim()) || undefined}
                aria-describedby={error ? 'login-form-error' : undefined}
                placeholder="dr.elbouchir@sweeteyes.local"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (error) setError('');
                }}
                disabled={isSubmitting}
                className={styles.input}
              />
            </div>
          </div>

          <div className={styles.field}>
            <label htmlFor="doctor-password" className={styles.label}>
              {t('login.passwordLabel')}
            </label>
            <div className={styles.inputGroup}>
              <Lock
                size={16}
                className={styles.inputIcon}
                aria-hidden="true"
              />
              <input
                ref={passwordInputRef}
                id="doctor-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                enterKeyHint="done"
                required
                aria-invalid={Boolean(error && !password) || undefined}
                aria-describedby={error ? 'login-form-error' : undefined}
                placeholder={t('login.passwordPlaceholder')}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError('');
                }}
                disabled={isSubmitting}
                className={`${styles.input} ${styles.inputWithToggle}`}
              />
              <button
                type="button"
                className={styles.togglePassword}
                onClick={() => setShowPassword((prev) => !prev)}
                aria-pressed={showPassword}
                aria-label={
                  showPassword
                    ? t('login.hidePassword')
                    : t('login.showPassword')
                }
                disabled={isSubmitting}
              >
                {showPassword ? (
                  <EyeOff size={16} aria-hidden="true" />
                ) : (
                  <Eye size={16} aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <button
            ref={submitBtnRef}
            type="submit"
            className={styles.submitButton}
            disabled={isSubmitting}
          >
            {isSubmitting ? (
              <>
                <span className={styles.spinner} aria-hidden="true" />
                <span>{t('login.submitting')}</span>
              </>
            ) : (
              <>
                <LogIn size={18} aria-hidden="true" />
                <span>{t('login.submit')}</span>
              </>
            )}
          </button>
        </form>

        <aside className={styles.demoBox} aria-label={t('login.demoAria')}>
          <div className={styles.demoHeader}>
            <span className={styles.demoTitle}>{t('login.demoTitle')}</span>
            <p className={styles.demoHint}>{t('login.demoHint')}</p>
          </div>
          <div className={styles.demoAccountsGrid}>
            {DEMO_ACCOUNTS.map((account) => {
              const isSelected = email === account.email && password === account.password;
              return (
                <button
                  key={account.email}
                  type="button"
                  onClick={() => handleFillDemo(account)}
                  aria-pressed={isSelected}
                  className={`${styles.demoFillBtn} ${
                    isSelected ? styles.demoFillBtnActive : ''
                  }`}
                  disabled={isSubmitting}
                >
                  <span className={styles.demoTopRow}>
                    <span className={styles.demoName}>{account.name}</span>
                    {isSelected && (
                      <span className={styles.demoSelectedPill}>
                        <CheckCircle2 size={11} aria-hidden="true" />
                        <span>{t('login.demoSelectedTag')}</span>
                      </span>
                    )}
                  </span>
                  <span className={styles.demoRole}>{account.role}</span>
                </button>
              );
            })}
          </div>
        </aside>
      </section>
    </div>
  );
}
