import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { en } from './locales/en';
import { ko } from './locales/ko';

export const SUPPORTED_LOCALES = ['en', 'ko'] as const;
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

/** Native names for the language selector (booking-spec.md 1.2). */
export const LOCALE_LABELS: Record<SupportedLocale, string> = {
  en: 'English',
  ko: '한국어',
};

const isSupported = (v: string | null | undefined): v is SupportedLocale =>
  !!v && (SUPPORTED_LOCALES as readonly string[]).includes(v);

/** Current UI locale, normalized to a supported code. */
export function currentLocale(): SupportedLocale {
  const lang = i18n.resolvedLanguage ?? i18n.language ?? 'en';
  return isSupported(lang) ? lang : 'en';
}

const LOCALE_STORAGE_KEY = 'wbj_locale';

/** First browser language whose primary subtag is supported (e.g. ko-KR -> ko), else null. */
export function matchBrowserLocale(tags: readonly (string | undefined)[]): SupportedLocale | null {
  for (const tag of tags) {
    const primary = tag?.toLowerCase().split('-')[0];
    if (isSupported(primary)) return primary;
  }
  return null;
}

function detectInitialLocale(): SupportedLocale {
  if (typeof window !== 'undefined') {
    const param = new URLSearchParams(window.location.search).get('lang');
    if (isSupported(param)) {
      try {
        localStorage.setItem(LOCALE_STORAGE_KEY, param);
      } catch {
        // Ignore
      }
      return param;
    }
    try {
      const saved = localStorage.getItem(LOCALE_STORAGE_KEY);
      if (isSupported(saved)) return saved;
    } catch {
      // Ignore
    }
    const browser = matchBrowserLocale(navigator.languages?.length ? navigator.languages : [navigator.language]);
    if (browser) return browser;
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
  if (typeof document === 'undefined') return;
  document.title = i18n.t('common:pageTitle');
  document.documentElement.lang = i18n.language;
};
i18n.on('languageChanged', syncDocumentTitle);
syncDocumentTitle();

export default i18n;
