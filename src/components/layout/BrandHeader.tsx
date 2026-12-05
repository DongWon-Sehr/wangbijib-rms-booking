import { Instagram, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { OFFICIAL_INSTAGRAM_URL, OFFICIAL_SITE_URL } from '../../config/env';
import { setAppLocale, type SupportedLocale } from '../../i18n';
import { Modal } from '../ui/Modal';

/** Official Squarespace GNB order (booking-spec.md 1.2). Same-tab links; Reservations is this app. */
const OFFICIAL_NAV = [
  { key: 'navMenu', path: '/menu' },
  { key: 'navBranches', path: '/branches' },
] as const;

const LOGO_SRC = '/brand/wangbijib-logo.png';
// Squarespace active/hover style: 1px underline in the text colour.
const NAV_LINK = 'border-b border-transparent py-[1.5px] hover:border-current';
const NAV_LINK_ACTIVE = 'border-b border-current py-[1.5px]';

export function BrandHeader() {
  const { t, i18n } = useTranslation('common');
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const currentLang: SupportedLocale = i18n.language.startsWith('ko') ? 'ko' : 'en';

  const goBookingHome = (e: React.MouseEvent) => {
    e.preventDefault();
    setMenuOpen(false);
    navigate('/', { state: { resetWizard: Date.now() } });
  };

  const logo = (className: string) => (
    <a href={`${OFFICIAL_SITE_URL}/`} data-testid="brand-logo-link" className="shrink-0">
      <img src={LOGO_SRC} alt={t('brandName')} className={className} />
    </a>
  );

  const languageSelect = (
    <select
      aria-label={t('languageLabel')}
      value={currentLang}
      onChange={(e) => setAppLocale(e.target.value as SupportedLocale)}
      className="min-h-10 cursor-pointer bg-transparent text-[15px] text-black outline-none"
    >
      <option value="en">EN</option>
      <option value="ko">한국어</option>
    </select>
  );

  const instagram = (size: string) => (
    <a
      href={OFFICIAL_INSTAGRAM_URL}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Instagram"
      className="inline-flex min-h-10 min-w-10 items-center justify-center text-black hover:opacity-70"
    >
      <Instagram className={size} strokeWidth={1.75} aria-hidden="true" />
    </a>
  );

  return (
    <header className="bg-white text-black">
      <div className="flex items-center justify-between px-[6vw] py-[23px] md:px-[4vw] md:py-[29px]">
        {logo('h-[45px] w-auto md:h-[70px]')}

        <nav aria-label={t('siteNavLabel')} className="hidden items-center md:flex">
          <ul className="flex items-center gap-[21.6px] text-[16px] leading-[21px]">
            {OFFICIAL_NAV.map((item) => (
              <li key={item.key}>
                <a href={`${OFFICIAL_SITE_URL}${item.path}`} className={NAV_LINK}>
                  {t(item.key)}
                </a>
              </li>
            ))}
            <li>
              <Link to="/" onClick={goBookingHome} aria-current="page" className={NAV_LINK_ACTIVE}>
                {t('reservations')}
              </Link>
            </li>
          </ul>
          <div className="ml-9 flex items-center gap-5 border-l border-stone-300 pl-5 text-[16px]">
            <Link to="/manage/find" className={NAV_LINK}>
              {t('findReservation')}
            </Link>
            {languageSelect}
            {instagram('h-6 w-6')}
          </div>
        </nav>

        <div className="flex items-center gap-3 md:hidden">
          {languageSelect}
          <button
            type="button"
            aria-label={t('openMenu')}
            aria-expanded={menuOpen}
            aria-haspopup="dialog"
            onClick={() => setMenuOpen(true)}
            className="inline-flex h-[44px] w-[47px] flex-col items-center justify-center gap-[14px]"
          >
            <span className="block h-px w-[35px] bg-black" />
            <span className="block h-px w-[35px] bg-black" />
          </button>
        </div>
      </div>

      {menuOpen && (
        <Modal
          labelledBy="mobile-menu-title"
          onClose={() => setMenuOpen(false)}
          testId="mobile-menu"
          panelClassName="fixed inset-0 flex flex-col rounded-none! p-0! shadow-none!"
        >
          <h2 id="mobile-menu-title" className="sr-only">
            {t('siteNavLabel')}
          </h2>
          <div className="flex items-center justify-between px-[6vw] py-[23px]">
            {logo('h-[45px] w-auto')}
            <button
              type="button"
              data-autofocus
              aria-label={t('closeMenu')}
              onClick={() => setMenuOpen(false)}
              className="inline-flex h-[44px] w-[47px] items-center justify-center text-black"
            >
              <X className="h-8 w-8" strokeWidth={1} aria-hidden="true" />
            </button>
          </div>
          <nav aria-label={t('siteNavLabel')} className="flex flex-1 flex-col items-center justify-center gap-6">
            <ul className="flex flex-col items-center gap-[23px] text-[33px] leading-none">
              {OFFICIAL_NAV.map((item) => (
                <li key={item.key}>
                  <a href={`${OFFICIAL_SITE_URL}${item.path}`}>{t(item.key)}</a>
                </li>
              ))}
              <li>
                <Link to="/" onClick={goBookingHome} aria-current="page" className="border-b border-current">
                  {t('reservations')}
                </Link>
              </li>
            </ul>
            <Link
              to="/manage/find"
              onClick={() => setMenuOpen(false)}
              className="mt-4 text-[18px] text-stone-700 underline underline-offset-4"
            >
              {t('findReservation')}
            </Link>
          </nav>
          <div className="flex justify-center pb-10">{instagram('h-6 w-6')}</div>
        </Modal>
      )}
    </header>
  );
}
