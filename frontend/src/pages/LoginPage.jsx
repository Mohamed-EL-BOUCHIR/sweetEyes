import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Eye,
  EyeOff,
  Info,
  Lock,
  LogIn,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import styles from './LoginPage.module.css';

const DEMO_EMAIL = 'dr.demo@sweeteyes.local';
const DEMO_PASSWORD = 'SweetEyesDemo2026!';

export default function LoginPage() {
  const {
    isAuthenticated,
    isInitializing,
    sessionNotice,
    login,
    clearSessionNotice,
  } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  const redirectTo = location.state?.from?.pathname || '/analyze';

  useEffect(() => {
    document.title = 'Connexion médecin | Sweet Eyes';
  }, []);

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
      setError('Veuillez renseigner votre adresse e-mail et votre mot de passe.');
      return;
    }

    setIsSubmitting(true);
    try {
      await login(email, password);
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Une erreur inattendue est survenue lors de la connexion."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleFillDemo = () => {
    setEmail(DEMO_EMAIL);
    setPassword(DEMO_PASSWORD);
    setError('');
    clearSessionNotice();
  };

  return (
    <div className={styles.wrapper}>
      <section className={styles.card} aria-labelledby="login-heading">
        <header className={styles.header}>
          <div className={styles.badge}>
            <ShieldCheck size={16} aria-hidden="true" />
            <span>Accès sécurisé médecin</span>
          </div>
          <h1 id="login-heading" className={styles.title}>
            Connexion à Sweet Eyes
          </h1>
          <p className={styles.subtitle}>
            Authentifiez-vous pour accéder à l&apos;outil d&apos;analyse du fond
            d&apos;œil et sécuriser l&apos;accès aux données cliniques.
          </p>
        </header>

        {sessionNotice && !error && (
          <div className={styles.noticeBox} role="status">
            <Info size={18} className={styles.noticeIcon} aria-hidden="true" />
            <span>{sessionNotice}</span>
          </div>
        )}

        {error && (
          <div className={styles.errorBox} role="alert">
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
              Adresse e-mail
            </label>
            <div className={styles.inputGroup}>
              <Mail
                size={16}
                className={styles.inputIcon}
                aria-hidden="true"
              />
              <input
                id="doctor-email"
                name="email"
                type="email"
                autoComplete="email"
                required
                placeholder="dr.demo@sweeteyes.local"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={isSubmitting}
                className={styles.input}
              />
            </div>
          </div>

          <div className={styles.field}>
            <label htmlFor="doctor-password" className={styles.label}>
              Mot de passe
            </label>
            <div className={styles.inputGroup}>
              <Lock
                size={16}
                className={styles.inputIcon}
                aria-hidden="true"
              />
              <input
                id="doctor-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                placeholder="Votre mot de passe"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={isSubmitting}
                className={`${styles.input} ${styles.inputWithToggle}`}
              />
              <button
                type="button"
                className={styles.togglePassword}
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={
                  showPassword
                    ? 'Masquer le mot de passe'
                    : 'Afficher le mot de passe'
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
            type="submit"
            className={styles.submitButton}
            disabled={isSubmitting}
          >
            {isSubmitting ? (
              <>
                <span className={styles.spinner} aria-hidden="true" />
                <span>Connexion en cours...</span>
              </>
            ) : (
              <>
                <LogIn size={18} aria-hidden="true" />
                <span>Se connecter</span>
              </>
            )}
          </button>
        </form>

        <aside className={styles.demoBox} aria-label="Compte de démonstration">
          <div className={styles.demoHeader}>
            <span className={styles.demoTitle}>Compte de démonstration</span>
            <button
              type="button"
              onClick={handleFillDemo}
              className={styles.demoFillBtn}
              disabled={isSubmitting}
            >
              Remplir automatiquement
            </button>
          </div>
          <p className={styles.demoLine}>
            E-mail : <code className={styles.code}>{DEMO_EMAIL}</code>
          </p>
          <p className={styles.demoLine}>
            Mot de passe : <code className={styles.code}>{DEMO_PASSWORD}</code>
          </p>
        </aside>
      </section>
    </div>
  );
}
