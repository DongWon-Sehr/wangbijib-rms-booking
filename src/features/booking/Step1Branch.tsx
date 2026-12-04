import { ChevronRight, Clock, ExternalLink, MapPin, Sparkles, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { PublicBranch } from '../../api/queries';

interface Step1BranchProps {
  branches: PublicBranch[];
  deeplinkNotice?: string | null;
  onSelect: (branch: PublicBranch) => void;
}

function pickI18n(
  map: { en?: string; ko?: string; ja?: string; zh?: string } | null | undefined,
  lang: string,
): string {
  if (!map) return '';
  if (lang.startsWith('ko') && map.ko) return map.ko;
  return map.en ?? map.ko ?? '';
}

function formatHourRange(
  h: PublicBranch['operatingHours'][number],
  closedLabel: string,
  breakLabel: string,
): string {
  if (h.isClosed) return closedLabel;
  const br =
    h.breakStartTime && h.breakEndTime ? ` (${breakLabel} ${h.breakStartTime}–${h.breakEndTime})` : '';
  return `${h.openTime}–${h.closeTime}${br}`;
}

// Group consecutive/identical weekday schedules into concise 1-line summaries.
function summarizeOperatingHours(
  branch: PublicBranch,
  lang: string,
  closedLabel: string,
  breakLabel: string,
  days: string[],
): string {
  const byDow = new Map(branch.operatingHours.map((h) => [h.dayOfWeek, h]));
  const sig = (d: number) => {
    const h = byDow.get(d);
    return h ? formatHourRange(h, closedLabel, breakLabel) : closedLabel;
  };

  const allSame = [1, 2, 3, 4, 5, 6].every((d) => sig(d) === sig(0));
  if (allSame) {
    return `${lang.startsWith('ko') ? '매일' : 'Daily'} ${sig(0)}`;
  }

  const weekdaysSame = [2, 3, 4, 5].every((d) => sig(d) === sig(1));
  const weekendSame = sig(0) === sig(6);
  if (weekdaysSame && weekendSame) {
    const wkLabel = lang.startsWith('ko') ? '평일' : 'Mon–Fri';
    const weLabel = lang.startsWith('ko') ? '주말' : 'Sat–Sun';
    return `${wkLabel} ${sig(1)} · ${weLabel} ${sig(6)}`;
  }

  // Fallback: merge consecutive days with identical hours (Mon..Sun order)
  const order = [1, 2, 3, 4, 5, 6, 0];
  const groups: Array<{ start: number; end: number; text: string }> = [];
  for (const d of order) {
    const text = sig(d);
    const prev = groups[groups.length - 1];
    if (prev && prev.text === text) {
      prev.end = d;
    } else {
      groups.push({ start: d, end: d, text });
    }
  }
  return groups
    .map((g) => {
      const label =
        g.start === g.end ? (days[g.start] ?? '') : `${days[g.start] ?? ''}–${days[g.end] ?? ''}`;
      return `${label} ${g.text}`;
    })
    .join(' · ');
}

type AreaFilter = 'all' | 'myeongdong' | 'other';

function classifyArea(branch: PublicBranch): 'myeongdong' | 'other' {
  const key = `${branch.slug} ${branch.address}`.toLowerCase();
  return key.includes('myeongdong') || key.includes('central') || key.includes('yukho')
    ? 'myeongdong'
    : 'other';
}

export function Step1Branch({ branches, deeplinkNotice, onSelect }: Step1BranchProps) {
  const { t, i18n } = useTranslation(['booking', 'common']);
  const lang = i18n.language;
  const isKo = lang.startsWith('ko');
  const days = t('common:days', { returnObjects: true }) as string[];
  const [area, setArea] = useState<AreaFilter>('all');

  const onlineBranches = useMemo(
    () => branches.filter((b) => b.bookingMode === 'ONLINE'),
    [branches],
  );
  const walkInBranches = useMemo(
    () => branches.filter((b) => b.bookingMode === 'WALK_IN_ONLY'),
    [branches],
  );

  const filteredOnline = useMemo(() => {
    if (area === 'all') return onlineBranches;
    return onlineBranches.filter((b) => classifyArea(b) === area);
  }, [onlineBranches, area]);

  const myeongdongCount = useMemo(
    () => onlineBranches.filter((b) => classifyArea(b) === 'myeongdong').length,
    [onlineBranches],
  );
  const otherCount = onlineBranches.length - myeongdongCount;

  return (
    <section className="mx-auto max-w-3xl space-y-5">
      <div className="space-y-1">
        <h1 className="text-xl font-bold tracking-tight text-stone-900 sm:text-2xl">
          {t('booking:step1Title')}
        </h1>
        <p className="text-xs leading-relaxed text-stone-500 sm:text-sm">
          {t('booking:policyFooterNotice')}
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

      {/* Area filter tabs */}
      {otherCount > 0 && myeongdongCount > 0 && (
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Area filter">
          {(
            [
              { id: 'all', label: isKo ? `전체 (${onlineBranches.length})` : `All (${onlineBranches.length})` },
              {
                id: 'myeongdong',
                label: isKo ? `명동 (${myeongdongCount})` : `Myeongdong (${myeongdongCount})`,
              },
              {
                id: 'other',
                label: isKo ? `종로 · 시청 · 을지로 (${otherCount})` : `Jongno · City Hall · Euljiro (${otherCount})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={area === tab.id}
              onClick={() => setArea(tab.id)}
              className={`min-h-9 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                area === tab.id
                  ? 'bg-stone-900 text-white'
                  : 'border border-stone-200 bg-white text-stone-600 hover:border-stone-400'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {/* Online bookable branches — clean scannable list */}
      <div className="space-y-3">
        {filteredOnline.map((branch) => {
          const name = pickI18n(branch.nameI18n, lang);
          const desc = pickI18n(branch.descriptionI18n, lang);
          const promo = pickI18n(branch.promoTextI18n, lang);
          const hoursSummary = summarizeOperatingHours(
            branch,
            lang,
            t('booking:closedDay'),
            t('booking:breakTimeLabel'),
            days,
          );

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
                    <h2 className="text-base font-bold text-stone-900 sm:text-lg">{name}</h2>
                    {branch.isNew && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                        <Sparkles className="h-3 w-3" aria-hidden="true" />
                        {t('booking:newlyOpened')}
                      </span>
                    )}
                  </div>

                  {/* Promo highlight */}
                  {promo && <p className="text-xs font-semibold text-[#C2410C] sm:text-sm">{promo}</p>}

                  {/* Key metadata row */}
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-600">
                    <span className="inline-flex items-center gap-1 font-medium text-stone-700">
                      <Users className="h-3.5 w-3.5 text-stone-400" aria-hidden="true" />
                      {t('booking:upToGuests', { maxPax: branch.maxPax })}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-stone-400" aria-hidden="true" />
                      {hoursSummary}
                    </span>
                  </div>

                  {/* Address + map link */}
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-stone-500">
                    <span className="inline-flex items-start gap-1">
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-stone-400" aria-hidden="true" />
                      {branch.address}
                    </span>
                    {branch.googleMapLink && (
                      <a
                        href={branch.googleMapLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-0.5 font-medium text-[#8B2635] underline underline-offset-2"
                      >
                        {t('booking:viewOnMaps')}
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    )}
                  </div>

                  {desc && (
                    <p className="whitespace-pre-line border-t border-stone-100 pt-2 text-xs leading-relaxed text-stone-600">
                      {desc}
                    </p>
                  )}
                </div>

                <div className="shrink-0 sm:pl-2">
                  <button
                    type="button"
                    onClick={() => onSelect(branch)}
                    className="inline-flex min-h-11 w-full items-center justify-center gap-1 rounded-xl bg-[#8B2635] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#711E2A] sm:w-auto"
                  >
                    {t('booking:selectBranch')}
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Walk-in only branches separated clearly below */}
      {walkInBranches.length > 0 && (
        <div className="space-y-2.5 pt-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-400">
            {t('booking:walkInOnly')}
          </h3>
          {walkInBranches.map((branch) => {
            const name = pickI18n(branch.nameI18n, lang);
            return (
              <article
                key={branch.id}
                data-testid={`branch-card-${branch.slug}`}
                className="flex flex-col gap-3 rounded-2xl border border-stone-200 bg-stone-50/90 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-bold text-stone-700">{name}</h2>
                    <span className="rounded-full bg-stone-200 px-2 py-0.5 text-[11px] font-semibold text-stone-600">
                      {t('booking:walkInOnly')}
                    </span>
                  </div>
                  <p className="text-xs text-stone-500">{branch.address}</p>
                  <p className="text-xs text-stone-500">{t('booking:walkInNotice')}</p>
                </div>
                <button
                  type="button"
                  disabled
                  className="min-h-10 shrink-0 cursor-not-allowed rounded-xl bg-stone-200 px-4 py-2 text-xs font-semibold text-stone-500"
                >
                  {t('booking:notAvailable')}
                </button>
              </article>
            );
          })}
        </div>
      )}

      <div className="rounded-xl border border-[#E7E2DA] bg-white p-4 text-xs leading-relaxed text-stone-600">
        {t('booking:groupContactNotice')}{' '}
        <a href="mailto:wangbijib@gmail.com" className="font-semibold text-[#8B2635] underline">
          wangbijib@gmail.com
        </a>
      </div>
    </section>
  );
}
