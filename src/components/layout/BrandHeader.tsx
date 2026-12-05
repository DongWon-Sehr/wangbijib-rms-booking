import { ExternalLink, Globe, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { OFFICIAL_SITE_URL } from '../../config/env';
import { setAppLocale, type SupportedLocale } from '../../i18n';

export function BrandHeader() {
  const { t, i18n } = useTranslation('common');
  const navigate = useNavigate();
  const currentLang: SupportedLocale = i18n.language.startsWith('ko') ? 'ko' : 'en';

  return (
    <header className="sticky top-0 z-30 border-b border-[#E7E2DA] bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-4xl items-center justify-between gap-2 px-4 py-3">
        <Link
          to="/"
          onClick={(e) => {
            e.preventDefault();
            navigate('/', { state: { resetWizard: Date.now() } });
          }}
          data-testid="brand-logo-link"
          className="flex items-center gap-2 text-stone-900 hover:opacity-85"
        >
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#8B2635] text-sm font-bold text-white">
            W
          </span>
          <div className="leading-tight">
            <div className="text-base font-bold tracking-tight">{t('brandName')}</div>
            <div className="text-[11px] font-medium text-stone-500">{t('reservations')}</div>
          </div>
        </Link>

        <nav className="flex items-center gap-2 sm:gap-3">
          <Link
            to="/manage/find"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-100 sm:text-sm"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">{t('findReservation')}</span>
          </Link>

          <a
            href={OFFICIAL_SITE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-10 items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-stone-600 hover:bg-stone-100 sm:text-sm"
          >
            <span className="hidden md:inline">{t('officialSite')}</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>

          <label className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-stone-200 bg-stone-50 px-2 py-1 text-xs font-medium text-stone-700">
            <Globe className="h-3.5 w-3.5 text-stone-500" aria-hidden="true" />
            <select
              aria-label={t('common:languageLabel')}
              value={currentLang}
              onChange={(e) => setAppLocale(e.target.value as SupportedLocale)}
              className="bg-transparent text-xs font-medium outline-none"
            >
              <option value="en">EN</option>
              <option value="ko">한국어</option>
            </select>
          </label>
        </nav>
      </div>
    </header>
  );
}
