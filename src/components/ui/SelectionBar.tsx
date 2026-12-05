import type { HTMLAttributes, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { getKstWeekdayIndex } from '../../utils/kst';

interface SelectionBarProps extends HTMLAttributes<HTMLDivElement> {
  branchName: string;
  date: string;
  slotTime: string | null;
  pax: number;
  /** Right side (mobile: below): the step's primary action or the Step 4 countdown. */
  children: ReactNode;
}

/** Bottom floating selection summary shared by Steps 2–4 (sticky, so it never covers the page end). */
export function SelectionBar({ branchName, date, slotTime, pax, children, ...rest }: SelectionBarProps) {
  const { t } = useTranslation(['booking', 'common']);
  const days = t('common:days', { returnObjects: true }) as string[];
  return (
    <div
      data-testid="selection-bar"
      {...rest}
      className="sticky bottom-3 z-20 flex flex-col gap-3 rounded-2xl border border-[#E7E2DA] bg-white/95 p-4 shadow-lg backdrop-blur sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="min-w-0 leading-snug">
        <div className="truncate text-sm font-bold text-[#8B2635]" translate="no">
          {branchName}
        </div>
        <div className="text-lg font-bold text-stone-900 sm:text-xl">
          <span translate="no">
            {date} ({days[getKstWeekdayIndex(date)]})
          </span>{' '}
          · {slotTime ? <span translate="no">{slotTime} KST</span> : t('booking:selectTime')}
        </div>
        <div className="text-sm text-stone-600">{t('common:guestCount', { count: pax })}</div>
      </div>
      {children}
    </div>
  );
}

/** Primary action inside the bar (full width on mobile). */
export const CTA_BTN =
  'min-h-12 w-full shrink-0 rounded-xl bg-[#8B2635] px-6 py-3 text-base font-semibold text-white transition hover:bg-[#711E2A] disabled:cursor-not-allowed disabled:bg-stone-300 sm:w-auto';
