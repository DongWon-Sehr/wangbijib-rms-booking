import { ChevronDown, Globe, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import { currentLocale, LOCALE_LABELS, setAppLocale, SUPPORTED_LOCALES, type SupportedLocale } from '../../i18n';

const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B2635]';

/**
 * Lookup link + language selector. Kept out of the GNB so the header matches the official site
 * (booking-spec.md 1.2); rendered under the header on every page, above the step indicator.
 */
export function LocaleBar() {
  const { t } = useTranslation('common'); // subscribes to language changes
  const { pathname } = useLocation();

  return (
    <div
      data-testid="locale-bar"
      className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 pt-3 text-[13px] text-stone-600 sm:text-sm"
    >
      <Link
        to="/manage/find"
        aria-current={pathname === '/manage/find' ? 'page' : undefined}
        className={`inline-flex min-h-10 min-w-0 items-center gap-1.5 rounded underline-offset-4 hover:text-stone-900 hover:underline aria-[current=page]:text-stone-900 ${FOCUS}`}
      >
        <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="truncate">{t('findReservation')}</span>
      </Link>
      <div className="relative inline-flex shrink-0 items-center hover:text-stone-900">
        <Globe className="pointer-events-none absolute left-0 h-4 w-4" aria-hidden="true" />
        <select
          aria-label={t('languageLabel')}
          value={currentLocale()}
          onChange={(e) => setAppLocale(e.target.value as SupportedLocale)}
          className={`min-h-10 cursor-pointer appearance-none rounded bg-transparent pr-5 pl-[22px] ${FOCUS}`}
        >
          {SUPPORTED_LOCALES.map((code) => (
            <option key={code} value={code} lang={code}>
              {LOCALE_LABELS[code]}
            </option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-0 h-3.5 w-3.5" aria-hidden="true" />
      </div>
    </div>
  );
}
