import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { LogIn, LogOut, Menu, UserCheck, X } from 'lucide-react';
import { MODEL_INFO } from '../config/api';
import { useAuth } from '../hooks/useAuth';
import styles from './Layout.module.css';

export default function Layout({ children }) {
  const { doctor, isAuthenticated, isInitializing, logout } = useAuth();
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
        Aller au contenu principal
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
            <span>Sweet Eyes</span>
          </Link>

          <button
            type="button"
            className={styles.menuToggle}
            aria-expanded={isMobileMenuOpen}
            aria-controls="primary-navigation"
            aria-label={
              isMobileMenuOpen
                ? 'Fermer le menu de navigation'
                : 'Ouvrir le menu de navigation'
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
            aria-label="Navigation principale"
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
                  Présentation
                </NavLink>
              </li>
              <li>
                <NavLink
                  to="/model"
                  className={({ isActive }) =>
                    `${styles.navLink} ${isActive ? styles.navLinkActive : ''}`
                  }
                >
                  Modèle &amp; Limites
                </NavLink>
              </li>
              {doctor?.role === 'doctor' && (
                <li>
                <NavLink
                  to="/dashboard"
                  className={({ isActive }) =>
                    `${styles.navLink} ${
                      isActive ? styles.navLinkActive : ''
                    }`
                  }
                >
                  Tableau de bord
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
                      Analyser une image
                    </NavLink>
                  </li>
                  <li>
                    <NavLink
                      to="/history"
                      className={({ isActive }) =>
                        `${styles.navLink} ${isActive ? styles.navLinkActive : ''}`
                      }
                    >
                      Historique patients
                    </NavLink>
                  </li>
                  <li>
                    <NavLink
                      to="/reports"
                      className={({ isActive }) =>
                        `${styles.navLink} ${isActive ? styles.navLinkActive : ''}`
                      }
                    >
                      Rapport &amp; Ordonnance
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
                      <span>Déconnexion</span>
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
                    <span>Connexion</span>
                  </NavLink>
                </li>
              )}
            </ul>
          </nav>
        </div>
      </header>

      <main id="main-content" className={styles.main} tabIndex={-1}>
        {children}
      </main>

      <footer className={styles.footer}>
        <span>
          Sweet Eyes | {MODEL_INFO.name} ({MODEL_INFO.outputClasses})
        </span>
        <span>
          Assistant de triage rétinien. Ne remplace pas un diagnostic clinique.
        </span>
      </footer>
    </div>
  );
}
