import { useTranslation } from 'react-i18next';
import { OFFICIAL_FACEBOOK_URL, OFFICIAL_INSTAGRAM_URL } from '../../config/env';

const LOCATION_KEYS = ['footerMyeongdong', 'footerJongro', 'footerCityHall', 'footerEuljiro'] as const;

/** Mirrors the official Squarespace footer (booking-spec.md 1.2). Social links open in a new tab, as on the official site. */
export function BrandFooter() {
  const { t } = useTranslation('common');
  const social = [
    { label: 'FACEBOOK', href: OFFICIAL_FACEBOOK_URL },
    { label: 'INSTAGRAM', href: OFFICIAL_INSTAGRAM_URL },
  ];
  const tickerItems = [t('footerTickerHours'), t('footerTickerLastOrder')];

  return (
    <footer className="mt-16 overflow-hidden bg-white pt-14 text-center text-[16px] leading-[21px] text-black uppercase">
      <div className="mx-auto grid max-w-4xl gap-10 px-6 sm:grid-cols-3">
        <section>
          <h2 className="mb-12 text-[19.5px] font-semibold">{t('footerHoursTitle')}</h2>
          <p className="mb-[15px]">{t('footerHours')}</p>
          <p>{t('footerLastOrder')}</p>
        </section>
        <section>
          <h2 className="mb-12 text-[19.5px] font-semibold">{t('footerLocationTitle')}</h2>
          {LOCATION_KEYS.map((key) => (
            <p key={key} className="mb-[15px]">
              {t(key)}
            </p>
          ))}
        </section>
        <section>
          <h2 className="mb-12 text-[19.5px] font-semibold">{t('footerConnectTitle')}</h2>
          {social.map((s) => (
            <p key={s.label} className="mb-[15px]">
              <a href={s.href} target="_blank" rel="noopener noreferrer" className="text-[#1C1C1C] underline">
                {s.label}
              </a>
            </p>
          ))}
        </section>
      </div>
      <img src="/brand/wangbijib-logo.png" alt="" className="mx-auto mt-24 h-[70px] w-auto" />
      {/* Static version of the official scrolling ticker. */}
      <p aria-hidden="true" className="mt-8 pb-4 text-[22px] whitespace-nowrap">
        {[0, 1, 2].flatMap((n) =>
          tickerItems.map((item, i) => (
            <span key={`${n}-${i}`}>
              {item}
              <span className="mx-10">✸</span>
            </span>
          )),
        )}
      </p>
      <p className="sr-only">{tickerItems.join(' · ')}</p>
    </footer>
  );
}
