import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { en } from './locales/en';
import { ko } from './locales/ko';

export const SUPPORTED_LOCALES = ['en', 'ko'] as const;
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

const LOCALE_STORAGE_KEY = 'wbj_locale';

function detectInitialLocale(): SupportedLocale {
  if (typeof window !== 'undefined') {
    const param = new URLSearchParams(window.location.search).get('lang');
    if (param === 'en' || param === 'ko') {
      try {
        localStorage.setItem(LOCALE_STORAGE_KEY, param);
      } catch {
        // Ignore
      }
      return param;
    }
    try {
      const saved = localStorage.getItem(LOCALE_STORAGE_KEY);
      if (saved === 'en' || saved === 'ko') return saved;
    } catch {
      // Ignore
    }
    if (navigator.language?.toLowerCase().startsWith('ko')) return 'ko';
  }
  return 'en';
}

export function setAppLocale(locale: SupportedLocale): void {
  void i18n.changeLanguage(locale);
  try {
    localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    // Ignore
  }
  if (typeof document !== 'undefined') {
    document.documentElement.lang = locale;
  }
}

void i18n.use(initReactI18next).init({
  resources: { en, ko },
  lng: detectInitialLocale(),
  fallbackLng: 'en',
  ns: ['common', 'booking', 'manage', 'errors'],
  defaultNS: 'common',
  interpolation: { escapeValue: false },
});

// Official-site title pattern: "<Page> | <Site>" (booking-spec.md 1.2).
const syncDocumentTitle = () => {
  if (typeof document !== 'undefined') document.title = i18n.t('common:pageTitle');
};
i18n.on('languageChanged', syncDocumentTitle);
syncDocumentTitle();

export default i18n;
