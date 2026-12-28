import { useCallback, useEffect, useMemo, useState } from 'react';
import { DR_GRADES } from '../constants/drGrades';
import ar from '../i18n/translations/ar';
import en from '../i18n/translations/en';
import fr from '../i18n/translations/fr';
import { LanguageContext, SUPPORTED_LANGUAGES } from './languageContext';

const STORAGE_KEY = 'sweeteyes_lang';

const TRANSLATIONS = { fr, en, ar };

function readStoredLanguage() {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved && TRANSLATIONS[saved]) {
      return saved;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'fr';
}

function getByPath(obj, path) {
  return path.split('.').reduce((acc, part) => {
    if (acc && Object.prototype.hasOwnProperty.call(acc, part)) {
      return acc[part];
    }
    return undefined;
  }, obj);
}

function interpolate(template, params) {
  if (typeof template !== 'string' || !params) {
    return template;
  }
  return template.replace(/\{(\w+)\}/g, (_, key) =>
    params[key] !== undefined && params[key] !== null ? String(params[key]) : ''
  );
}

export default function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(readStoredLanguage);

  const meta = useMemo(
    () =>
      SUPPORTED_LANGUAGES.find((item) => item.code === lang) ||
      SUPPORTED_LANGUAGES[0],
    [lang]
  );

  useEffect(() => {
    document.documentElement.lang = meta.code;
    document.documentElement.dir = meta.dir;
    try {
      window.localStorage.setItem(STORAGE_KEY, meta.code);
    } catch {
      // Ignore storage access errors
    }
  }, [meta]);

  const setLang = useCallback((nextLang) => {
    if (TRANSLATIONS[nextLang]) {
      setLangState(nextLang);
    }
  }, []);

  const t = useCallback(
    (key, params) => {
      const currentDict = TRANSLATIONS[lang] || fr;
      const value = getByPath(currentDict, key) ?? getByPath(fr, key) ?? key;
      return interpolate(value, params);
    },
    [lang]
  );

  const getLocalizedGrade = useCallback(
    (grade) => {
      const numericGrade = Number(grade);
      const base = DR_GRADES[numericGrade];
      if (!Number.isInteger(numericGrade) || !base) {
        return null;
      }
      const currentDict = TRANSLATIONS[lang] || fr;
      const localized = currentDict.grades?.[numericGrade] || fr.grades[numericGrade];
      return {
        ...base,
        ...localized,
      };
    },
    [lang]
  );

  const value = useMemo(
    () => ({
      lang: meta.code,
      dir: meta.dir,
      locale: meta.locale,
      languages: SUPPORTED_LANGUAGES,
      setLang,
      t,
      getLocalizedGrade,
    }),
    [meta, setLang, t, getLocalizedGrade]
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}
