import { createContext } from 'react';

export const SUPPORTED_LANGUAGES = [
  { code: 'fr', shortLabel: 'FR', nativeName: 'Français', dir: 'ltr', locale: 'fr-FR' },
  { code: 'en', shortLabel: 'EN', nativeName: 'English', dir: 'ltr', locale: 'en-US' },
  { code: 'ar', shortLabel: 'عربي', nativeName: 'العربية', dir: 'rtl', locale: 'ar-MA' },
];

export const LanguageContext = createContext(null);
