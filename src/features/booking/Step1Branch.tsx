import { ChevronDown, ChevronUp, Clock, Map as MapIcon, MapPin, Users } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { fetchSiteSettings, type PublicBranch } from '../../api/queries';
import { formatTimeRange, getTodayKst } from '../../utils/kst';
import { cutoffTextVars } from '../../utils/policy';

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

/** Card title without a trailing " Branch" (the button already says "Select Branch"); display only, full name if nothing is left. */
function cardTitle(name: string): string {
  return name.replace(/\s+Branch$/i, '') || name;
}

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
  const [mapCardOpen, setMapCardOpen] = useState(false);
  // The iframe mounts on first open and then stays, so closing can animate out.
  const [mapCardMounted, setMapCardMounted] = useState(false);
  const mapUnitRef = useRef<HTMLDivElement>(null);
  const mapTabRef = useRef<HTMLButtonElement>(null);
  const mapCardRef = useRef<HTMLDivElement>(null);
  const showAllLocationsMap = useQuery({ queryKey: ['site-settings'], queryFn: fetchSiteSettings, staleTime: 60_000 }).data?.allLocationsMap;
  const [expandedMapId, setExpandedMapId] = useState<string | null>(null);
  const [expandedHoursId, setExpandedHoursId] = useState<string | null>(null);

  const onlineBranches = useMemo(
    () => branches.filter((b) => b.bookingMode === 'ONLINE'),
    [branches],
  );
  // Booking rules are one global setting copied onto every branch, so any branch carries them; no bookable branch, no window line.
  const advanceDays = onlineBranches[0]?.maxAdvanceDays;
  const advanceNotice = advanceDays ? t('booking:policyFooterNotice', { days: advanceDays }) : null;
  const rules = branches[0];

  // Same numbers as the pins on the all-branches map: the map's pins are numbered by hand in this list order
  // (the API's admin order, walk-in branches in place), so the badge is shown only while that map is.
  const pinNumber = (branch: Step1BranchProps['branches'][number]) => {
    if (!showAllLocationsMap) return null;
    const n = branches.findIndex((b) => b.id === branch.id) + 1;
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

  const allLocationsFrame = (testId: string, sizeClassName: string) => (
    <iframe
      data-testid={testId}
      title="Wangbijib Locations map"
      src={ALL_LOCATIONS_MAP_URL}
      className={`w-full border-0 ${sizeClassName}`}
      loading="lazy"
      referrerPolicy="no-referrer-when-downgrade"
    />
  );

  const openMapCard = () => {
    setMapCardMounted(true);
    setMapCardOpen(true);
  };
  const closeMapCard = () => {
    setMapCardOpen(false);
    mapTabRef.current?.focus();
  };

  useEffect(() => {
    if (!mapCardOpen) return;
    mapCardRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeMapCard();
    const onPointer = (e: PointerEvent) => {
      const target = e.target as Node;
      // Touches inside the iframe never reach this document, so map panning/pinching is unaffected.
      if (!mapUnitRef.current?.contains(target)) setMapCardOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [mapCardOpen]);

  return (
    <section className="relative mx-auto max-w-4xl space-y-5">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-stone-900">
          {t('booking:step1Title')}
        </h1>
        <p className="text-base leading-relaxed text-stone-800">
          {advanceNotice && `${advanceNotice} `}{rules && t('booking:policyDeadlines', cutoffTextVars(t, rules))}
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

      {/* One list in the API's (admin) order; walk-in-only branches keep their own card in place.
          Below 2368px the right padding keeps card buttons clear of the fixed map tab. */}
      <div className={`space-y-3 ${showAllLocationsMap ? 'max-[2368px]:pr-8' : ''}`}>
        {branches.map((branch) => {
          if (branch.bookingMode === 'WALK_IN_ONLY') {
            const name = cardTitle(branch.nameI18n.en);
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
          }
          const name = cardTitle(branch.nameI18n.en);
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
                      <span className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-sm font-semibold leading-5 border-transparent bg-[var(--badge-new-bg)] text-[var(--badge-new-text)]">
                        <span aria-hidden="true" className="text-[1.15em] leading-none [filter:drop-shadow(0_0_0.5px_var(--badge-new-emoji-outline))_drop-shadow(0_0_0.5px_var(--badge-new-emoji-outline))]">✨</span>
                        {t('booking:newlyOpened')}
                      </span>
                    )}
                  </div>

                  {/* Promo highlight */}
                  {promo && (
                    // Badge then text; the text's 3px padding matches the 30px badge so one line centres and wrapped lines start beside it.
                    <p className="flex items-start gap-2 text-base font-semibold text-[#B03A0A]">
                      <span data-testid={`promo-badge-${branch.slug}`} className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-transparent bg-[var(--badge-promo-bg)] px-2.5 py-1 text-sm font-semibold leading-5 text-[var(--badge-promo-text)]">
                        <span aria-hidden="true" className="leading-none">🎁</span>
                        {t('booking:promoBadge')}
                      </span>
                      <span className="min-w-0 py-[3px] leading-6">{promo}</span>
                    </p>
                  )}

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
                                {formatTimeRange(todayHours.openTime, todayHours.closeTime)}
                                {todayHours.breakStartTime && todayHours.breakEndTime
                                  ? ` (${t('booking:breakTimeLabel')} ${formatTimeRange(todayHours.breakStartTime, todayHours.breakEndTime)})`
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
                                    {formatTimeRange(h.openTime, h.closeTime)}
                                    {h.breakStartTime && h.breakEndTime
                                      ? ` · ${t('booking:breakTimeLabel')} ${formatTimeRange(h.breakStartTime, h.breakEndTime)}`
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

      {/* Inline only when the right margin fits the floating card's md+ size: list 54rem + 2 x (1.5rem gap + 44rem + 1.5rem) = 148rem (2368px).
          Below that it opens from a fixed tab on the right edge. */}
      {showAllLocationsMap && (
        <div className="hidden min-[2368px]:absolute min-[2368px]:inset-y-0 min-[2368px]:left-full min-[2368px]:!mt-0 min-[2368px]:ml-6 min-[2368px]:block min-[2368px]:w-[44rem]">
          <div className="space-y-2 min-[2368px]:sticky min-[2368px]:top-6">
            <h3 className="text-base font-semibold text-stone-700">{t('booking:allLocationsTitle')}</h3>
            <div className="overflow-hidden rounded-xl border border-stone-200 bg-stone-50">
              {allLocationsFrame('all-locations-map', 'h-[calc(min(48rem,85dvh)-2rem-2px)]' /* title + gap + frame border, so the block matches the card */)}
            </div>
          </div>
        </div>
      )}
      {/* Tab + card slide as one unit, like a folder pulled from behind the right edge: closed, only the tab shows;
          open, the tab becomes the collapse handle on the card's left. The off-screen card is inert. */}
      {showAllLocationsMap && (
        <div
          ref={mapUnitRef}
          className={`fixed right-0 top-1/2 z-30 flex -translate-y-1/2 items-center transition-transform duration-300 ease-out motion-reduce:transition-none min-[2368px]:hidden ${
            mapCardOpen ? 'translate-x-0' : 'translate-x-[calc(100%-2rem)]'
          }`}
        >
          <button
            ref={mapTabRef}
            type="button"
            data-testid="all-locations-tab"
            aria-expanded={mapCardOpen}
            aria-controls="all-locations-card"
            onClick={() => (mapCardOpen ? closeMapCard() : openMapCard())}
            className="flex w-8 shrink-0 flex-col items-center gap-1.5 rounded-l-lg bg-stone-700 py-3 text-white shadow-lg transition-colors hover:bg-stone-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-700"
          >
            <MapIcon className="h-4 w-4" aria-hidden="true" />
            <span className="text-sm font-semibold [writing-mode:vertical-rl]">{t('booking:allLocationsTab')}</span>
          </button>
          <div
            ref={mapCardRef}
            id="all-locations-card"
            role="dialog"
            aria-labelledby="all-locations-card-title"
            data-testid="all-locations-card"
            tabIndex={-1}
            inert={!mapCardOpen}
            aria-hidden={!mapCardOpen || undefined}
            className={`flex h-[min(30rem,80dvh)] w-[min(28rem,calc(100vw-2rem-12px))] flex-col md:h-[min(48rem,85dvh)] md:w-[min(44rem,calc(100vw-2rem-24px))] gap-2 rounded-l-xl border border-r-0 border-stone-200 bg-white p-3 outline-none transition-shadow duration-300 motion-reduce:transition-none ${
              mapCardOpen ? 'shadow-2xl' : '' /* no shadow bleeding in from off-screen */
            }`}
          >
            <h2 id="all-locations-card-title" className="text-base font-semibold text-stone-700">
              {t('booking:allLocationsTitle')}
            </h2>
            <div className="min-h-0 flex-1 overflow-hidden rounded-xl border border-stone-200 bg-stone-50">
              {mapCardMounted && allLocationsFrame('all-locations-card-map', 'h-full')}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
