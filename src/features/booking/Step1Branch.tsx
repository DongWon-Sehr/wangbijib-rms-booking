import { ExternalLink, MapPin, Sparkles, Users } from 'lucide-react';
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

function summarizeHours(branch: PublicBranch, closedLabel: string, breakLabel: string, days: string[]) {
  const openDays = branch.operatingHours.filter((h) => !h.isClosed);
  if (!openDays.length) return closedLabel;
  const first = openDays[0]!;
  const allSame =
    openDays.length === 7 &&
    openDays.every(
      (h) =>
        h.openTime === first.openTime &&
        h.closeTime === first.closeTime &&
        h.breakStartTime === first.breakStartTime &&
        h.breakEndTime === first.breakEndTime,
    );

  if (allSame) {
    const br = first.breakStartTime && first.breakEndTime
      ? ` · ${breakLabel} ${first.breakStartTime}-${first.breakEndTime}`
      : '';
    return `${first.openTime}–${first.closeTime}${br}`;
  }

  return branch.operatingHours
    .map((h) => {
      const d = days[h.dayOfWeek] ?? String(h.dayOfWeek);
      if (h.isClosed) return `${d}: ${closedLabel}`;
      const br = h.breakStartTime && h.breakEndTime ? ` (${breakLabel} ${h.breakStartTime}-${h.breakEndTime})` : '';
      return `${d}: ${h.openTime}–${h.closeTime}${br}`;
    })
    .join(' · ');
}

export function Step1Branch({ branches, deeplinkNotice, onSelect }: Step1BranchProps) {
  const { t, i18n } = useTranslation(['booking', 'common']);
  const lang = i18n.language;
  const days = t('common:days', { returnObjects: true }) as string[];

  return (
    <section className="space-y-5">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-stone-900 sm:text-2xl">
          {t('booking:step1Title')}
        </h1>
        <p className="mt-1 text-sm text-stone-600">{t('booking:policyFooterNotice')}</p>
      </div>

      {deeplinkNotice && (
        <div
          role="status"
          className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          {deeplinkNotice}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {branches.map((branch) => {
          const isWalkIn = branch.bookingMode === 'WALK_IN_ONLY';
          const name = pickI18n(branch.nameI18n, lang);
          const desc = pickI18n(branch.descriptionI18n, lang);
          const promo = pickI18n(branch.promoTextI18n, lang);
          const hoursSummary = summarizeHours(
            branch,
            t('booking:closedDay'),
            t('booking:breakTimeLabel'),
            days,
          );

          return (
            <article
              key={branch.id}
              data-testid={`branch-card-${branch.slug}`}
              className={`flex flex-col justify-between rounded-2xl border p-5 shadow-xs transition ${
                isWalkIn
                  ? 'border-stone-200 bg-stone-50/80'
                  : 'border-[#E7E2DA] bg-white hover:border-[#8B2635]/50'
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  {branch.isNew && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                      <Sparkles className="h-3 w-3" aria-hidden="true" />
                      {t('booking:newlyOpened')}
                    </span>
                  )}
                  {isWalkIn && (
                    <span className="inline-flex items-center rounded-full bg-stone-200 px-2.5 py-0.5 text-xs font-semibold text-stone-700">
                      {t('booking:walkInOnly')}
                    </span>
                  )}
                </div>

                <h2 className="text-base font-bold text-stone-900 sm:text-lg">{name}</h2>

                {promo && <p className="text-sm font-semibold text-[#C2410C]">{promo}</p>}

                <div className="flex items-start gap-1.5 text-xs text-stone-600">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-stone-400" aria-hidden="true" />
                  <div>
                    <span>{branch.address}</span>
                    {branch.googleMapLink && (
                      <a
                        href={branch.googleMapLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="ml-2 inline-flex items-center gap-0.5 font-medium text-[#8B2635] underline underline-offset-2"
                      >
                        {t('booking:viewOnMaps')}
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                </div>

                {!isWalkIn && (
                  <div className="flex items-center gap-1.5 text-xs font-medium text-stone-700">
                    <Users className="h-3.5 w-3.5 text-stone-400" aria-hidden="true" />
                    <span>{t('booking:upToGuests', { maxPax: branch.maxPax })}</span>
                  </div>
                )}

                <p className="text-xs leading-relaxed text-stone-500">{hoursSummary}</p>

                {desc && (
                  <p className="whitespace-pre-line text-xs leading-relaxed text-stone-600">{desc}</p>
                )}

                {isWalkIn && (
                  <p className="rounded-lg bg-stone-100 px-3 py-2 text-xs text-stone-600">
                    {t('booking:walkInNotice')}
                  </p>
                )}
              </div>

              <div className="mt-4 pt-2">
                <button
                  type="button"
                  disabled={isWalkIn}
                  onClick={() => onSelect(branch)}
                  className={`min-h-11 w-full rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
                    isWalkIn
                      ? 'cursor-not-allowed bg-stone-200 text-stone-500'
                      : 'bg-[#8B2635] text-white hover:bg-[#711E2A]'
                  }`}
                >
                  {isWalkIn ? t('booking:notAvailable') : t('booking:selectBranch')}
                </button>
              </div>
            </article>
          );
        })}
      </div>

      <div className="rounded-xl border border-[#E7E2DA] bg-white p-4 text-xs leading-relaxed text-stone-600">
        {t('booking:groupContactNotice')}{' '}
        <a href="mailto:wangbijib@gmail.com" className="font-semibold text-[#8B2635] underline">
          wangbijib@gmail.com
        </a>
      </div>
    </section>
  );
}
