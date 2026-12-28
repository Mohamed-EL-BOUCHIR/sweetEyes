import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Globe, LogIn, LogOut, Menu, UserCheck, X } from 'lucide-react';
import { MODEL_INFO } from '../config/api';
import { useAuth } from '../hooks/useAuth';
import { useLanguage } from '../hooks/useLanguage';
import styles from './Layout.module.css';

export default function Layout({ children }) {
  const { doctor, isAuthenticated, isInitializing, logout } = useAuth();
  const { lang, languages, setLang, t } = useLanguage();
  const navigate = useNavigate();
  const location = useLocation();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  useEffect(() => {
    setIsMobileMenuOpen(false);
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [location.pathname]);

  useEffect(() => {
    if (!isMobileMenuOpen) {
      return undefined;
    }
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setIsMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isMobileMenuOpen]);

  const handleLogout = async () => {
    setIsMobileMenuOpen(false);
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className={styles.shell}>
      <a href="#main-content" className="skip-link visually-hidden">
        {t('nav.skipToMain')}
      </a>

      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link to="/" className={styles.brand}>
            <span className={styles.brandIcon} aria-hidden="true">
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
            <span>{t('common.brand')}</span>
          </Link>

          <button
            type="button"
            className={styles.menuToggle}
            aria-expanded={isMobileMenuOpen}
            aria-controls="primary-navigation"
            aria-label={
              isMobileMenuOpen ? t('nav.closeMenu') : t('nav.openMenu')
            }
            onClick={() => setIsMobileMenuOpen((prev) => !prev)}
          >
            {isMobileMenuOpen ? (
              <X size={20} aria-hidden="true" />
            ) : (
              <Menu size={20} aria-hidden="true" />
            )}
          </button>

          <nav
            id="primary-navigation"
            aria-label={t('nav.mainNavLabel')}
            className={`${styles.nav} ${
              isMobileMenuOpen ? styles.navOpen : ''
            }`}
          >
            <ul className={styles.navList}>
              <li>
                <NavLink
                  to="/"
                  end
                  className={({ isActive }) =>
                    `${styles.navLink} ${isActive ? styles.navLinkActive : ''}`
                  }
                >
                  {t('nav.home')}
                </NavLink>
              </li>
              <li>
                <NavLink
                  to="/model"
                  className={({ isActive }) =>
                    `${styles.navLink} ${isActive ? styles.navLinkActive : ''}`
                  }
                >
                  {t('nav.model')}
                </NavLink>
              </li>
              {!isInitializing && isAuthenticated && doctor?.role === 'doctor' && (
                <li>
                  <NavLink
                    to="/dashboard"
                    className={({ isActive }) =>
                      `${styles.navLink} ${
                        isActive ? styles.navLinkActive : ''
                      }`
                    }
                  >
                    {t('nav.dashboard')}
                  </NavLink>
                </li>
              )}
              {!isInitializing && isAuthenticated && (
                <>
                  <li>
                    <NavLink
                      to="/analyze"
                      className={({ isActive }) =>
                        `${styles.navLink} ${isActive ? styles.navLinkActive : ''}`
                      }
                    >
                      {t('nav.analyze')}
                    </NavLink>
                  </li>
                  <li>
                    <NavLink
                      to="/history"
                      className={({ isActive }) =>
                        `${styles.navLink} ${isActive ? styles.navLinkActive : ''}`
                      }
                    >
                      {t('nav.history')}
                    </NavLink>
                  </li>
                  <li>
                    <NavLink
                      to="/reports"
                      className={({ isActive }) =>
                        `${styles.navLink} ${isActive ? styles.navLinkActive : ''}`
                      }
                    >
                      {t('nav.reports')}
                    </NavLink>
                  </li>
                  <li className={styles.doctorPill} title={doctor?.email || ''}>
                    <UserCheck size={15} aria-hidden="true" />
                    <span className={styles.doctorName}>
                      {doctor?.full_name || doctor?.email}
                    </span>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className={styles.logoutButton}
                    >
                      <LogOut size={15} aria-hidden="true" />
                      <span>{t('nav.logout')}</span>
                    </button>
                  </li>
                </>
              )}
              {!isInitializing && !isAuthenticated && (
                <li>
                  <NavLink
                    to="/login"
                    className={({ isActive }) =>
                      `${styles.loginLink} ${isActive ? styles.loginLinkActive : ''}`
                    }
                  >
                    <LogIn size={15} aria-hidden="true" />
                    <span>{t('nav.login')}</span>
                  </NavLink>
                </li>
              )}
              <li className={styles.langItem}>
                <div
                  className={styles.langSwitcher}
                  role="group"
                  aria-label={t('nav.languageLabel')}
                >
                  <Globe
                    size={14}
                    className={styles.langIcon}
                    aria-hidden="true"
                  />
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
              </li>
            </ul>
          </nav>
        </div>
      </header>

      <main id="main-content" className={styles.main} tabIndex={-1}>
        {children}
      </main>

      <footer className={styles.footer}>
        <span>
          {t('footer.modelSummary', {
            name: MODEL_INFO.name,
            classes: MODEL_INFO.outputClasses,
          })}
        </span>
        <span>{t('footer.disclaimer')}</span>
      </footer>
    </div>
  );
}
