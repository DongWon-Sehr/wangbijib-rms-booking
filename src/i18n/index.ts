import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { en } from './locales/en';
import { ko } from './locales/ko';
import { ja } from './locales/ja';
import { zhHans } from './locales/zh-Hans';
import { zhHant } from './locales/zh-Hant';

export const SUPPORTED_LOCALES = ['en', 'ko', 'ja', 'zh-Hans', 'zh-Hant'] as const;
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

/** Native names for the language selector (booking-spec.md 1.2). */
export const LOCALE_LABELS: Record<SupportedLocale, string> = {
  en: 'English',
  ko: '한국어',
  ja: '日本語',
  'zh-Hans': '简体中文',
  'zh-Hant': '繁體中文',
};

const isSupported = (v: string | null | undefined): v is SupportedLocale =>
  !!v && (SUPPORTED_LOCALES as readonly string[]).includes(v);

/** Case-insensitive exact code (e.g. ?lang=zh-hant -> zh-Hant), else null. */
function normalizeLocale(v: string | null | undefined): SupportedLocale | null {
  const lower = v?.toLowerCase();
  return SUPPORTED_LOCALES.find((code) => code.toLowerCase() === lower) ?? null;
}

/** BCP 47 tag -> supported locale: zh script/region decides Hans vs Hant (bare zh -> Hans), others by primary subtag. */
function matchTag(tag: string | undefined): SupportedLocale | null {
  const parts = tag?.toLowerCase().split(/[-_]/) ?? [];
  if (parts[0] === 'zh') {
    if (parts.includes('hant') || parts.some((p) => ['tw', 'hk', 'mo'].includes(p))) return 'zh-Hant';
    return 'zh-Hans'; // zh, zh-CN, zh-SG, zh-Hans*
  }
  return normalizeLocale(parts[0]);
}

/** Current UI locale, normalized to a supported code. */
export function currentLocale(): SupportedLocale {
  const lang = i18n.resolvedLanguage ?? i18n.language ?? 'en';
  return isSupported(lang) ? lang : 'en';
}

const LOCALE_STORAGE_KEY = 'wbj_locale';

/** First browser language that maps to a supported locale (ko-KR -> ko, zh-TW -> zh-Hant), else null. */
export function matchBrowserLocale(tags: readonly (string | undefined)[]): SupportedLocale | null {
  for (const tag of tags) {
    const match = matchTag(tag);
    if (match) return match;
  }
  return null;
}

function detectInitialLocale(): SupportedLocale {
  if (typeof window !== 'undefined') {
    const param = normalizeLocale(new URLSearchParams(window.location.search).get('lang'));
    if (param) {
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
  resources: { en, ko, ja, 'zh-Hans': zhHans, 'zh-Hant': zhHant },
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
