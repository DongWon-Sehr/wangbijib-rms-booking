import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { OFFICIAL_INSTAGRAM_URL, OFFICIAL_SITE_URL } from '../../config/env';
import { Modal } from '../ui/Modal';

/** Official Squarespace GNB order (booking-spec.md 1.2). Same-tab links; Reservations is this app. */
// Labels stay English in every language, like the official site (it has no language switch).
const OFFICIAL_NAV = [
  { label: 'Menu', path: '/menu' },
  { label: 'Branches', path: '/branches' },
] as const;
const RESERVATIONS_LABEL = 'Reservations';

const LOGO_SRC = '/brand/wangbijib-logo.png';
// Measured from the official header with Playwright: desktop layout from 800px, padding 2vw/4vw (mobile 6vw),
// logo 70px (45px under 768px), nav 15px/21px with 1.5vw gaps and 2.5vw before Instagram, no hover effect, active = 1px line 1.5px above the box bottom.
const ROW = 'flex items-center justify-between p-[6vw] min-[800px]:px-[4vw] min-[800px]:py-[2vw]';
const LOGO = 'h-[45px] w-auto md:h-[70px]';
const ACTIVE_UNDERLINE: React.CSSProperties = {
  backgroundImage: 'linear-gradient(currentColor, currentColor)',
  backgroundSize: '1px 1px',
  backgroundRepeat: 'repeat-x',
  backgroundPosition: '0 calc(100% - 1.5px)',
};

/** Squarespace's Instagram glyph (same path and visual size as the official header icon). */
function InstagramGlyph({ className }: { className: string }) {
  return (
    <svg viewBox="13.4 13.4 37.2 37.2" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M46.91,25.816c-0.073-1.597-0.326-2.687-0.697-3.641c-0.383-0.986-0.896-1.823-1.73-2.657c-0.834-0.834-1.67-1.347-2.657-1.73c-0.954-0.371-2.045-0.624-3.641-0.697C36.585,17.017,36.074,17,32,17s-4.585,0.017-6.184,0.09c-1.597,0.073-2.687,0.326-3.641,0.697c-0.986,0.383-1.823,0.896-2.657,1.73c-0.834,0.834-1.347,1.67-1.73,2.657c-0.371,0.954-0.624,2.045-0.697,3.641C17.017,27.415,17,27.926,17,32c0,4.074,0.017,4.585,0.09,6.184c0.073,1.597,0.326,2.687,0.697,3.641c0.383,0.986,0.896,1.823,1.73,2.657c0.834,0.834,1.67,1.347,2.657,1.73c0.954,0.371,2.045,0.624,3.641,0.697C27.415,46.983,27.926,47,32,47s4.585-0.017,6.184-0.09c1.597-0.073,2.687-0.326,3.641-0.697c0.986-0.383,1.823-0.896,2.657-1.73c0.834-0.834,1.347-1.67,1.73-2.657c0.371-0.954,0.624-2.045,0.697-3.641C46.983,36.585,47,36.074,47,32S46.983,27.415,46.91,25.816z M44.21,38.061c-0.067,1.462-0.311,2.257-0.516,2.785c-0.272,0.7-0.597,1.2-1.122,1.725c-0.525,0.525-1.025,0.85-1.725,1.122c-0.529,0.205-1.323,0.45-2.785,0.516c-1.581,0.072-2.056,0.087-6.061,0.087s-4.48-0.015-6.061-0.087c-1.462-0.067-2.257-0.311-2.785-0.516c-0.7-0.272-1.2-0.597-1.725-1.122c-0.525-0.525-0.85-1.025-1.122-1.725c-0.205-0.529-0.45-1.323-0.516-2.785c-0.072-1.582-0.087-2.056-0.087-6.061s0.015-4.48,0.087-6.061c0.067-1.462,0.311-2.257,0.516-2.785c0.272-0.7,0.597-1.2,1.122-1.725c0.525-0.525,1.025-0.85,1.725-1.122c0.529-0.205,1.323-0.45,2.785-0.516c1.582-0.072,2.056-0.087,6.061-0.087s4.48,0.015,6.061,0.087c1.462,0.067,2.257,0.311,2.785,0.516c0.7,0.272,1.2,0.597,1.725,1.122c0.525,0.525,0.85,1.025,1.122,1.725c0.205,0.529,0.45,1.323,0.516,2.785c0.072,1.582,0.087,2.056,0.087,6.061S44.282,36.48,44.21,38.061z M32,24.297c-4.254,0-7.703,3.449-7.703,7.703c0,4.254,3.449,7.703,7.703,7.703c4.254,0,7.703-3.449,7.703-7.703C39.703,27.746,36.254,24.297,32,24.297z M32,37c-2.761,0-5-2.239-5-5c0-2.761,2.239-5,5-5s5,2.239,5,5C37,34.761,34.761,37,32,37z M40.007,22.193c-0.994,0-1.8,0.806-1.8,1.8c0,0.994,0.806,1.8,1.8,1.8c0.994,0,1.8-0.806,1.8-1.8C41.807,22.999,41.001,22.193,40.007,22.193z" />
    </svg>
  );
}

export function BrandHeader() {
  const { t } = useTranslation('common');
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  const goBookingHome = (e: React.MouseEvent) => {
    e.preventDefault();
    setMenuOpen(false);
    navigate('/', { state: { resetWizard: Date.now() } });
  };

  const logo = (
    <a href={`${OFFICIAL_SITE_URL}/`} data-testid="brand-logo-link" className="shrink-0">
      <img src={LOGO_SRC} alt={t('brandName')} className={LOGO} />
    </a>
  );

  // 40px tap target around the official-size glyph; negative margin keeps the glyph where the official one sits.
  const instagram = (glyph: string) => (
    <a
      href={OFFICIAL_INSTAGRAM_URL}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Instagram"
      className="-m-2 inline-flex items-center justify-center p-2 text-black"
    >
      <InstagramGlyph className={glyph} />
    </a>
  );

  // Same 47px-wide box as the official burger (37px tall there; 44px here for the tap target, same centre).
  const burgerBox = 'relative inline-flex h-[44px] w-[47px] items-center justify-center';

  return (
    <header className="bg-white text-black">
      <div className={ROW}>
        {logo}

        <nav aria-label={t('siteNavLabel')} className="hidden items-center min-[800px]:flex">
          <ul className="flex items-center gap-[1.5vw] text-[15px] leading-[21px]">
            {OFFICIAL_NAV.map((item) => (
              <li key={item.path}>
                <a href={`${OFFICIAL_SITE_URL}${item.path}`} className="block py-[1.5px]">
                  {item.label}
                </a>
              </li>
            ))}
            <li>
              <Link
                to="/"
                onClick={goBookingHome}
                aria-current="page"
                className="block py-[1.5px]"
                style={ACTIVE_UNDERLINE}
              >
                {RESERVATIONS_LABEL}
              </Link>
            </li>
          </ul>
          <div className="ml-[2.5vw] flex items-center">{instagram('h-6 w-6')}</div>
        </nav>

        <button
          type="button"
          aria-label={t('openMenu')}
          aria-expanded={menuOpen}
          aria-haspopup="dialog"
          onClick={() => setMenuOpen(true)}
          className={`${burgerBox} flex-col gap-[10px] min-[800px]:hidden`}
        >
          <span className="block h-px w-[35px] bg-black" />
          <span className="block h-px w-[35px] bg-black" />
        </button>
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
          <div className={ROW}>
            {logo}
            <button
              type="button"
              data-autofocus
              aria-label={t('closeMenu')}
              onClick={() => setMenuOpen(false)}
              className={burgerBox}
            >
              <span className="absolute h-px w-7 rotate-45 bg-black" />
              <span className="absolute h-px w-7 -rotate-45 bg-black" />
            </button>
          </div>
          <nav aria-label={t('siteNavLabel')} className="flex flex-1 flex-col justify-center">
            <ul className="text-center text-[8.5vw] leading-none min-[576px]:text-[6.6vw] md:text-[6vw]">
              {OFFICIAL_NAV.map((item) => (
                <li key={item.path}>
                  <a href={`${OFFICIAL_SITE_URL}${item.path}`} className="inline-block py-[3vw]">
                    {item.label}
                  </a>
                </li>
              ))}
              <li>
                <Link to="/" onClick={goBookingHome} aria-current="page" className="inline-block py-[3vw]">
                  {RESERVATIONS_LABEL}
                </Link>
              </li>
            </ul>
          </nav>
          <div className="mb-[6vw] flex h-[55px] items-center justify-center">{instagram('h-[25px] w-[25px]')}</div>
        </Modal>
      )}
    </header>
  );
}
