import { ChevronDown, ChevronUp, Clock, MapPin, Sparkles, Users } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { fetchSiteSettings, type PublicBranch } from '../../api/queries';
import { formatTime12, getTodayKst } from '../../utils/kst';
import { CONTACT_EMAIL } from '../../utils/policy';

interface Step1BranchProps {
  branches: PublicBranch[];
  deeplinkNotice?: string | null;
  onSelect: (branch: PublicBranch) => void;
}

// Google My Maps custom map with every branch pinned (labels typed in English); hl=en keeps the base map English.
const ALL_LOCATIONS_MAP_URL =
  'https://www.google.com/maps/d/embed?mid=1vjNaSvfDteXNHsUTlmXeglI28ymmclg&ehbc=2E312F&hl=en&ll=37.5667,126.9826&z=15';

// Select Branch and Not Available share one size: full width on phones, the same fixed width from sm up.
const BRANCH_BUTTON =
  'inline-flex min-h-12 w-full items-center justify-center rounded-xl px-6 py-3 text-base font-semibold sm:w-44';

function pickI18n(
  map: { en?: string; ko?: string; ja?: string; zh?: string } | null | undefined,
  lang: string,
): string {
  if (!map) return '';
  if (lang.startsWith('ko') && map.ko) return map.ko;
  return map.en ?? map.ko ?? '';
}

function getTodayDowKst(): number {
  return new Date(`${getTodayKst()}T12:00:00Z`).getUTCDay();
}

function isSafeGoogleMapEmbedUrl(url: string | null | undefined): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === 'https:' &&
      ((parsed.hostname === 'www.google.com' && parsed.pathname.startsWith('/maps/embed')) ||
        (parsed.hostname === 'maps.google.com' && parsed.pathname.startsWith('/maps')))
    );
  } catch {
    return false;
  }
}

function resolveMapEmbedUrl(
  embedUrl: string | null | undefined,
  address: string,
  lang: string,
): string | null {
  if (isSafeGoogleMapEmbedUrl(embedUrl)) return embedUrl;
  const cleanAddress = address.replace(/^(?:B?\d+(?:st|nd|rd|th)?\s*Floor,\s*)/i, '').trim();
  if (!cleanAddress) return null;
  const hl = ({ ko: 'ko', ja: 'ja', 'zh-Hans': 'zh-CN', 'zh-Hant': 'zh-TW' } as Record<string, string>)[lang] ?? 'en';
  return `https://maps.google.com/maps?q=${encodeURIComponent(cleanAddress)}&hl=${hl}&z=16&output=embed`;
}

export function Step1Branch({ branches, deeplinkNotice, onSelect }: Step1BranchProps) {
  const { t, i18n } = useTranslation(['booking', 'common']);
  const lang = i18n.language;
  const days = t('common:days', { returnObjects: true }) as string[];
  const todayDow = getTodayDowKst();
  // Switched on and off in the console (settings > branches); hidden until the answer arrives.
  const showAllLocationsMap = useQuery({ queryKey: ['site-settings'], queryFn: fetchSiteSettings, staleTime: 60_000 }).data?.allLocationsMap;
  const [expandedMapId, setExpandedMapId] = useState<string | null>(null);
  const [expandedHoursId, setExpandedHoursId] = useState<string | null>(null);

  const onlineBranches = useMemo(
    () => branches.filter((b) => b.bookingMode === 'ONLINE'),
    [branches],
  );
  const walkInBranches = useMemo(
    () => branches.filter((b) => b.bookingMode === 'WALK_IN_ONLY'),
    [branches],
  );

  // Same numbers as the pins on the all-branches map: the map's pins are numbered by hand in this list order
  // (online branches first, then walk-in), so the badge is shown only while that map is.
  const pinNumber = (branch: Step1BranchProps['branches'][number]) => {
    if (!showAllLocationsMap) return null;
    const n = [...onlineBranches, ...walkInBranches].findIndex((b) => b.id === branch.id) + 1;
    return (
      <span
        data-testid={`branch-pin-${branch.slug}`}
        aria-hidden="true"
        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#757575] text-sm font-bold text-white"
      >
        {n}
      </span>
    );
  };

  // Shared by online and walk-in cards: only one map is open at a time.
  const mapToggle = (branch: Step1BranchProps['branches'][number]) => (
    <button
      type="button"
      data-testid={`toggle-map-${branch.slug}`}
      aria-expanded={expandedMapId === branch.id}
      onClick={() => setExpandedMapId((prev) => (prev === branch.id ? null : branch.id))}
      className="inline-flex min-h-8 items-center gap-0.5 font-semibold text-[#8B2635] underline-offset-2 hover:underline"
    >
      {expandedMapId === branch.id ? t('booking:hideLocation') : t('booking:viewLocation')}
      {expandedMapId === branch.id ? (
        <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
      ) : (
        <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
      )}
    </button>
  );
  const mapPanel = (branch: Step1BranchProps['branches'][number], mapEmbedUrl: string) => (
    <div
      data-testid={`branch-map-${branch.slug}`}
      className="mt-4 overflow-hidden rounded-xl border border-stone-200 bg-stone-50"
    >
      <iframe
        title={`${branch.nameI18n.en} map`}
        src={mapEmbedUrl}
        className="h-56 w-full border-0 sm:h-64"
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
      />
    </div>
  );

  return (
    <section className="relative mx-auto max-w-4xl space-y-5">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-stone-900">
          {t('booking:step1Title')}
        </h1>
        <p className="text-base leading-relaxed text-stone-800">
          {t('booking:policyFooterNotice')} {t('booking:policyDeadlines')}
        </p>
      </div>

      {deeplinkNotice && (
        <div
          role="status"
          className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          {deeplinkNotice}
        </div>
      )}

      {/* Online bookable branches — clean scannable list */}
      <div className="space-y-3">
        {onlineBranches.map((branch) => {
          const name = branch.nameI18n.en;
          const desc = pickI18n(branch.descriptionI18n, lang);
          const promo = pickI18n(branch.promoTextI18n, lang);
          const todayHours = branch.operatingHours.find((h) => h.dayOfWeek === todayDow);
          const hoursOpen = expandedHoursId === branch.id;

          const mapEmbedUrl = resolveMapEmbedUrl(branch.googleMapEmbedUrl, branch.address, lang);

          return (
            <article
              key={branch.id}
              data-testid={`branch-card-${branch.slug}`}
              className="group rounded-2xl border border-[#E7E2DA] bg-white p-4 shadow-xs transition hover:border-[#8B2635]/60 sm:p-5"
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 flex-1 space-y-2">
                  {/* Title + badges */}
                  <div className="flex flex-wrap items-center gap-2">
                    {pinNumber(branch)}
                    <h2 className="text-lg font-bold text-stone-900 sm:text-xl" translate="no">
                      {name}
                    </h2>
                    {branch.isNew && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-sm font-semibold text-amber-900">
                        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                        {t('booking:newlyOpened')}
                      </span>
                    )}
                  </div>

                  {/* Promo highlight */}
                  {promo && <p className="text-base font-semibold text-[#B03A0A]">{promo}</p>}

                  {/* Key metadata row: max guests + today's operating hours toggle */}
                  <div className="space-y-1.5 text-[15px] text-stone-800 sm:text-base">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                      <span className="inline-flex items-center gap-1.5 font-medium text-stone-800">
                        <Users className="h-4 w-4 text-stone-600" aria-hidden="true" />
                        {t('booking:upToGuests', { maxPax: branch.maxPax })}
                      </span>
                      {todayHours && (
                        <button
                          type="button"
                          data-testid={`toggle-hours-${branch.slug}`}
                          aria-expanded={hoursOpen}
                          onClick={() =>
                            setExpandedHoursId((prev) => (prev === branch.id ? null : branch.id))
                          }
                          className="inline-flex items-start gap-1.5 text-left text-stone-800 hover:text-stone-950"
                        >
                          <Clock className="mt-0.5 h-4 w-4 shrink-0 text-stone-600" aria-hidden="true" />
                          <span className="font-medium">
                            {t('common:todayWithDay', { day: days[todayDow] })} ·{' '}
                            {todayHours.isClosed ? (
                              <span className="text-rose-700">{t('booking:closedDay')}</span>
                            ) : (
                              <>
                                {formatTime12(todayHours.openTime)}–{formatTime12(todayHours.closeTime)}
                                {todayHours.breakStartTime && todayHours.breakEndTime
                                  ? ` (${t('booking:breakTimeLabel')} ${formatTime12(todayHours.breakStartTime)}–${formatTime12(todayHours.breakEndTime)})`
                                  : ''}
                              </>
                            )}
                          </span>
                          {hoursOpen ? (
                            <ChevronUp className="mt-0.5 h-4 w-4 shrink-0 text-stone-600" aria-hidden="true" />
                          ) : (
                            <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-stone-600" aria-hidden="true" />
                          )}
                        </button>
                      )}
                    </div>

                    {hoursOpen && (
                      <ul
                        data-testid={`weekly-hours-${branch.slug}`}
                        className="space-y-1 rounded-lg bg-stone-50 px-3 py-2 text-[15px]"
                      >
                        {[1, 2, 3, 4, 5, 6, 0].map((dow) => {
                          const h = branch.operatingHours.find((item) => item.dayOfWeek === dow);
                          if (!h) return null;
                          const isToday = dow === todayDow;
                          return (
                            <li
                              key={dow}
                              className={`flex items-baseline gap-3 ${
                                isToday ? 'font-bold text-[#8B2635]' : 'text-stone-700'
                              }`}
                            >
                              <span className="w-8 shrink-0">{days[dow]}</span>
                              <span className="tabular-nums">
                                {h.isClosed ? (
                                  t('booking:closedDay')
                                ) : (
                                  <>
                                    {formatTime12(h.openTime)}–{formatTime12(h.closeTime)}
                                    {h.breakStartTime && h.breakEndTime
                                      ? ` · ${t('booking:breakTimeLabel')} ${formatTime12(h.breakStartTime)}–${formatTime12(h.breakEndTime)}`
                                      : ''}
                                  </>
                                )}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>

                  {/* Address + collapsible embedded map */}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px] text-stone-700 sm:text-base">
                    <span className="inline-flex items-start gap-1.5">
                      <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-stone-600" aria-hidden="true" />
                      {branch.address}
                    </span>
                    {mapEmbedUrl && mapToggle(branch)}
                  </div>

                  {desc && (
                    <p className="whitespace-pre-line border-t border-stone-100 pt-2 text-[15px] leading-relaxed text-stone-700 sm:text-base">
                      {desc}
                    </p>
                  )}
                </div>

                <div className="shrink-0 sm:pl-2">
                  <button
                    type="button"
                    onClick={() => onSelect(branch)}
                    className={`${BRANCH_BUTTON} bg-[#8B2635] text-white transition hover:bg-[#711E2A]`}
                  >
                    {t('booking:selectBranch')}
                  </button>
                </div>
              </div>

              {expandedMapId === branch.id && mapEmbedUrl && mapPanel(branch, mapEmbedUrl)}
            </article>
          );
        })}
      </div>

      {/* Walk-in only branches separated clearly below */}
      {walkInBranches.length > 0 && (
        <div className="space-y-2.5 pt-2">
          <h3 className="text-base font-semibold text-stone-700">
            {t('booking:walkInOnly')}
          </h3>
          {walkInBranches.map((branch) => {
            const name = branch.nameI18n.en;
            const mapEmbedUrl = resolveMapEmbedUrl(branch.googleMapEmbedUrl, branch.address, lang);

          return (
              <article
                key={branch.id}
                data-testid={`branch-card-${branch.slug}`}
                className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-5"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {pinNumber(branch)}
                    <h2 className="text-lg font-bold text-stone-800" translate="no">
                      {name}
                    </h2>
                    <span className="rounded-full bg-stone-200 px-2.5 py-0.5 text-sm font-semibold text-stone-700">
                      {t('booking:walkInOnly')}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px] text-stone-700">
                    <span>{branch.address}</span>
                    {mapEmbedUrl && mapToggle(branch)}
                  </div>
                  <p className="text-[15px] text-stone-700">{t('booking:walkInNotice')}</p>
                </div>
                <div className="shrink-0 sm:pl-2">
                  <button type="button" disabled className={`${BRANCH_BUTTON} cursor-not-allowed bg-stone-200 text-stone-600`}>
                    {t('booking:notAvailable')}
                  </button>
                </div>
                </div>
                {expandedMapId === branch.id && mapEmbedUrl && mapPanel(branch, mapEmbedUrl)}
              </article>
            );
          })}
        </div>
      )}

      {/* Below the list on narrow screens; from 1600px it sits in the right margin and follows the scroll. */}
      {showAllLocationsMap && (
        <div className="min-[1600px]:absolute min-[1600px]:inset-y-0 min-[1600px]:left-full min-[1600px]:!mt-0 min-[1600px]:ml-6 min-[1600px]:w-[calc((100vw-54rem)/2-3rem)]">
          <div className="space-y-2 min-[1600px]:sticky min-[1600px]:top-6">
            <h3 className="text-base font-semibold text-stone-700">{t('booking:allLocationsTitle')}</h3>
            <div className="overflow-hidden rounded-xl border border-stone-200 bg-stone-50">
              <iframe
                data-testid="all-locations-map"
                title="Wangbijib Locations map"
                src={ALL_LOCATIONS_MAP_URL}
                className="h-[30rem] w-full border-0"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
            </div>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-[#E7E2DA] bg-white p-4 text-base leading-relaxed text-stone-800">
        <Trans
          i18nKey="booking:groupContactNotice"
          components={{
            mail: <a href={`mailto:${CONTACT_EMAIL}`} className="font-semibold text-[#8B2635] underline" translate="no" />,
          }}
        />
      </div>
    </section>
  );
}
