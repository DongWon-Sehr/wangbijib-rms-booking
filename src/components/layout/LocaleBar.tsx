import { Globe, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import { Combobox } from '../ui/Combobox';
import { LiveKstClock } from '../ui/LiveKstClock';
import { currentLocale, LOCALE_LABELS, setAppLocale, SUPPORTED_LOCALES, type SupportedLocale } from '../../i18n';

const LOCALE_OPTIONS = SUPPORTED_LOCALES.map((code) => ({ value: code, label: LOCALE_LABELS[code], lang: code }));

const FOCUS ='focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B2635]';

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
      className="mx-auto flex max-w-4xl flex-wrap items-center justify-end gap-x-3 px-4 pt-3 text-[13px] text-stone-600 sm:text-sm"
    >
      <LiveKstClock className="order-last w-full sm:order-first sm:mr-auto sm:w-auto" />
      <Link
        to="/manage/find"
        aria-current={pathname === '/manage/find' ? 'page' : undefined}
        className={`inline-flex min-h-10 min-w-0 items-center gap-1.5 rounded underline-offset-4 hover:text-stone-900 hover:underline aria-[current=page]:text-stone-900 ${FOCUS}`}
      >
        <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="truncate">{t('findReservation')}</span>
      </Link>
      <Combobox
        label={t('languageLabel')}
        options={LOCALE_OPTIONS}
        value={currentLocale()}
        onSelect={(code) => setAppLocale(code as SupportedLocale)}
        leading={<Globe className="h-4 w-4" />}
        className="shrink-0"
        fieldClassName={`min-h-10 cursor-pointer rounded bg-transparent pr-7 pl-8 hover:text-stone-900 ${FOCUS}`}
        listClassName="right-0 w-40"
      />
    </div>
  );
}
