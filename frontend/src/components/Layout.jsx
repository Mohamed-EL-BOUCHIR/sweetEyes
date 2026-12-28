import { useEffect } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Cpu,
  Home,
  LayoutDashboard,
  LogIn,
  LogOut,
  Microscope,
  Moon,
  Sun,
  Users,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useLanguage } from '../hooks/useLanguage';
import { useTheme } from '../hooks/useTheme';
import styles from './Layout.module.css';

function getInitials(nameOrEmail) {
  if (!nameOrEmail) {
    return 'MD';
  }
  const cleaned = nameOrEmail.replace(/^Dr\.?\s*/i, '').trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase();
}

export default function Layout({ children }) {
  const { doctor, isAuthenticated, isInitializing, logout } = useAuth();
  const { lang, languages, setLang, t } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [location.pathname]);

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const tabClass = ({ isActive }) =>
    `${styles.pageTab} ${isActive ? styles.pageTabActive : ''}`;

  return (
    <div className={styles.shell}>
      <a href="#main-content" className="skip-link visually-hidden">
        {t('nav.skipToMain')}
      </a>

      <header className={styles.header}>
        {/* Tier 1: Brand Logo on start, Theme + Language + User Session on end */}
        <div className={styles.topRow}>
          <Link to="/" className={styles.brand}>
            <span className={styles.brandMark} aria-hidden="true">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path stroke="none" d="M0 0h24v24H0z" fill="none" />
                <path d="M10 12a2 2 0 1 0 4 0a2 2 0 0 0 -4 0" />
                <path d="M12 18c-.328 0 -.652 -.017 -.97 -.05c-3.172 -.332 -5.85 -2.315 -8.03 -5.95c2.4 -4 5.4 -6 9 -6c3.465 0 6.374 1.853 8.727 5.558" />
                <path d="M15 18a3 3 0 1 0 6 0a3 3 0 1 0 -6 0" />
                <path d="M20.2 20.2l1.8 1.8" />
              </svg>
            </span>
            <span className={styles.brandName}>{t('common.brand')}</span>
          </Link>

          <div className={styles.utilityRow}>
            <button
              type="button"
              onClick={toggleTheme}
              className={styles.themeToggle}
              aria-label={t('nav.themeToggleAria')}
              title={
                theme === 'dark' ? t('nav.themeLight') : t('nav.themeDark')
              }
            >
              {theme === 'dark' ? (
                <>
                  <Sun size={15} aria-hidden="true" />
                  <span className={styles.themeLabel}>
                    {t('nav.themeLight')}
                  </span>
                </>
              ) : (
                <>
                  <Moon size={15} aria-hidden="true" />
                  <span className={styles.themeLabel}>
                    {t('nav.themeDark')}
                  </span>
                </>
              )}
            </button>

            <div
              className={styles.langSegmented}
              role="group"
              aria-label={t('nav.languageLabel')}
            >
              {languages.map((item) => (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => setLang(item.code)}
                  aria-pressed={lang === item.code}
                  title={item.nativeName}
                  className={`${styles.langBtn} ${
                    lang === item.code ? styles.langBtnActive : ''
                  }`}
                >
                  {item.shortLabel}
                </button>
              ))}
            </div>

            {!isInitializing && isAuthenticated && (
              <div className={styles.userCluster}>
                <div
                  className={styles.userBadge}
                  title={doctor?.email || ''}
                >
                  <span className={styles.userAvatar} aria-hidden="true">
                    {getInitials(doctor?.full_name || doctor?.email)}
                    <span className={styles.onlineDot} />
                  </span>
                  <div className={styles.userMeta}>
                    <span className={styles.userName}>
                      {doctor?.full_name || doctor?.email}
                    </span>
                    <span className={styles.userRole}>
                      {doctor?.role === 'admin'
                        ? t('nav.roleAdmin')
                        : t('nav.roleDoctor')}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleLogout}
                  className={styles.logoutBtn}
                  title={t('nav.logout')}
                >
                  <LogOut size={15} aria-hidden="true" />
                  <span className={styles.logoutLabel}>{t('nav.logout')}</span>
                </button>
              </div>
            )}

            {!isInitializing && !isAuthenticated && (
              <NavLink
                to="/login"
                className={({ isActive }) =>
                  `${styles.loginBtn} ${isActive ? styles.loginBtnActive : ''}`
                }
              >
                <LogIn size={15} aria-hidden="true" />
                <span>{t('nav.login')}</span>
              </NavLink>
            )}
          </div>
        </div>

        {/* Tier 2: Pages Navigation Strip directly below Logo & Utilities */}
        {!isInitializing && (
          <div className={styles.pagesBarWrap}>
            <nav
              aria-label={t('nav.mainNavLabel')}
              className={styles.pagesNav}
            >
              <ul className={styles.pagesList}>
                {isAuthenticated ? (
                  <>
                    {doctor?.role === 'doctor' && (
                      <li>
                        <NavLink to="/dashboard" className={tabClass}>
                          <LayoutDashboard size={16} aria-hidden="true" />
                          <span>{t('nav.dashboard')}</span>
                        </NavLink>
                      </li>
                    )}
                    <li>
                      <NavLink to="/analyze" className={tabClass}>
                        <Microscope size={16} aria-hidden="true" />
                        <span>{t('nav.analyze')}</span>
                      </NavLink>
                    </li>
                    <li>
                      <NavLink to="/history" className={tabClass}>
                        <Users size={16} aria-hidden="true" />
                        <span>{t('nav.history')}</span>
                      </NavLink>
                    </li>
                  </>
                ) : (
                  <>
                    <li>
                      <NavLink to="/" end className={tabClass}>
                        <Home size={16} aria-hidden="true" />
                        <span>{t('nav.home')}</span>
                      </NavLink>
                    </li>
                    <li>
                      <NavLink to="/model" className={tabClass}>
                        <Cpu size={16} aria-hidden="true" />
                        <span>{t('nav.model')}</span>
                      </NavLink>
                    </li>
                  </>
                )}
              </ul>
            </nav>
          </div>
        )}
      </header>

      <main id="main-content" className={styles.main} tabIndex={-1}>
        {children}
      </main>

      <footer className={styles.footer}>
        <div className={styles.footerInner}>
          <span>{t('footer.disclaimer')}</span>
          <Link to="/model" className={styles.footerLink}>
            {t('footer.modelLink')}
          </Link>
        </div>
      </footer>
    </div>
  );
}
