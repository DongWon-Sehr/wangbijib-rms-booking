import { Calendar, ChevronDown, ChevronUp, Clock, Minus, Plus, Users } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { ApiError } from '../../api/client';
import { useAvailability, type PublicBranch } from '../../api/queries';
import { useBookingSession } from '../../api/useBookingSession';
import { BackButton } from '../../components/ui/BackButton';
import { CTA_BTN, SelectionBar } from '../../components/ui/SelectionBar';
import { TurnstileBox } from '../../components/ui/TurnstileBox';
import { addDaysYmd, formatDateLabel, formatTime12, getTodayKst, groupSlotsLunchDinner } from '../../utils/kst';
import { CONTACT_EMAIL, DEPOSIT_MIN_PAX, getPaxIssue, MAX_PUBLIC_PAX, sanitizePaxInput } from '../../utils/policy';

const STEP_BTN =
  'flex h-12 w-12 items-center justify-center rounded-full border border-stone-300 text-stone-800 transition hover:border-[#8B2635] hover:text-[#8B2635] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B2635] disabled:cursor-not-allowed disabled:border-stone-200 disabled:text-stone-300 disabled:hover:border-stone-200';

interface Step2DateTimePaxProps {
  branch: PublicBranch;
  pax: number;
  date: string;
  slotTime: string | null;
  errorBanner?: string | null;
  onChangePax: (pax: number) => void;
  onChangeDate: (date: string) => void;
  onSelectSlot: (slotTime: string) => void;
  /** The selected slot was cleared because fresh availability no longer offers it. */
  onSlotLost?: () => void;
  onBack: () => void;
  onContinue: () => void;
}

function getWeekdayIndex(ymd: string): number {
  return new Date(`${ymd}T12:00:00Z`).getUTCDay();
}

function groupByHour<T extends { slotTime: string }>(slots: T[]): Array<{ hour: string; items: T[] }> {
  const map = new Map<string, T[]>();
  for (const s of slots) {
    const hour = s.slotTime.slice(0, 2);
    const list = map.get(hour) ?? [];
    list.push(s);
    map.set(hour, list);
  }
  return Array.from(map.entries()).map(([hour, items]) => ({ hour, items }));
}

export function Step2DateTimePax({
  branch,
  pax,
  date,
  slotTime,
  errorBanner,
  onChangePax,
  onChangeDate,
  onSelectSlot,
  onSlotLost,
  onBack,
  onContinue,
}: Step2DateTimePaxProps) {
  const { t, i18n } = useTranslation(['booking', 'common', 'errors']);
  const days = t('common:days', { returnObjects: true }) as string[];
  const session = useBookingSession(true);
  const sessionReady = session.ready;
  const sessionError =
    session.error == null
      ? null
      : session.error instanceof ApiError
        ? t(`errors:${session.error.code}`, { defaultValue: t('errors:TURNSTILE_FAILED') })
        : t('errors:TURNSTILE_FAILED');
  const [mealTab, setMealTab] = useState<'lunch' | 'dinner'>('dinner');
  const [showWeeklyHours, setShowWeeklyHours] = useState(false);

  const effectiveMaxPax = Math.min(MAX_PUBLIC_PAX, branch.maxPax);
  const todayKst = getTodayKst();
  const maxDateKst = addDaysYmd(todayKst, branch.maxAdvanceDays);

  const dateOptions = useMemo(() => {
    const list: Array<{ ymd: string; dow: number; dayNum: string; monthLabel: string; isToday: boolean }> = [];
    for (let i = 0; i <= branch.maxAdvanceDays; i++) {
      const ymd = addDaysYmd(todayKst, i);
      const dow = getWeekdayIndex(ymd);
      const [, , dd] = ymd.split('-');
      list.push({
        ymd,
        dow,
        dayNum: String(Number(dd)),
        // Day number is already above; show only the month word ("Dec" / "12월") so 12/9 vs 9/12 never comes up.
        monthLabel: new Intl.DateTimeFormat(i18n.language === 'en' ? 'en-US' : i18n.language, { timeZone: 'UTC', month: 'short' }).format(
          new Date(`${ymd}T12:00:00Z`),
        ),
        isToday: i === 0,
      });
    }
    return list;
  }, [todayKst, branch.maxAdvanceDays, i18n.language]);

  const paxValid = getPaxIssue(pax, branch.maxPax) === null;
  const atMax = pax >= effectiveMaxPax;
  // Field text separate from pax so the field can be empty while retyping; pax keeps the last valid value.
  const [paxText, setPaxText] = useState(String(pax));
  useEffect(() => setPaxText(String(pax)), [pax]);
  // A pax carried over from a branch with a higher max is pulled down to this branch's max.
  useEffect(() => {
    if (pax > effectiveMaxPax) onChangePax(effectiveMaxPax);
  }, [pax, effectiveMaxPax, onChangePax]);
  const isGroup9Plus = pax >= DEPOSIT_MIN_PAX;
  const dateValid = date >= todayKst && date <= maxDateKst;

  const availabilityQuery = useAvailability(
    branch.slug,
    date,
    pax,
    sessionReady && paxValid && dateValid,
    session.ensure,
  );

  // Keep ALL server slots (AVAILABLE, FULL, BREAK_TIME, CLOSED) so users see why each slot is unavailable.
  const allSlots = useMemo(() => availabilityQuery.data?.slots ?? [], [availabilityQuery.data]);
  const { lunch, dinner } = useMemo(() => groupSlotsLunchDinner(allSlots), [allSlots]);

  // Only pick the initial meal tab when date or branch changes (never fight user clicks).
  useEffect(() => {
    if (!availabilityQuery.data) return;
    const lunchAvail = lunch.some((s) => s.status === 'AVAILABLE');
    const dinnerAvail = dinner.some((s) => s.status === 'AVAILABLE');
    if (!lunchAvail && dinnerAvail) {
      setMealTab('dinner');
    } else if (lunchAvail) {
      setMealTab('lunch');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, branch.slug, Boolean(availabilityQuery.data)]);

  // Clear selected slot if it is no longer available after date/pax change.
  useEffect(() => {
    if (!slotTime || !availabilityQuery.data) return;
    const match = availabilityQuery.data.slots.find((s) => s.slotTime === slotTime);
    if (!match || match.status !== 'AVAILABLE') {
      onSelectSlot('');
      onSlotLost?.();
    }
  }, [availabilityQuery.data, slotTime, onSelectSlot, onSlotLost]);

  const activeTabSlots = mealTab === 'lunch' ? lunch : dinner;
  const hourlyGroups = useMemo(() => groupByHour(activeTabSlots), [activeTabSlots]);
  const hasAnyAvailable = allSlots.some((s) => s.status === 'AVAILABLE');
  // Tabs show only a state (Closed / Full), never how many slots are left.
  const tabState = (operates: boolean, slots: typeof lunch) =>
    !operates
      ? t('booking:tabNotOperating')
      : slots.some((s) => s.status === 'AVAILABLE')
        ? null
        : t('booking:tabSoldOut');

  const opHours = availabilityQuery.data?.operatingHours;
  const hasBreakSlots = useMemo(
    () => allSlots.some((s) => s.status === 'BREAK_TIME'),
    [allSlots],
  );
  const lunchOperates = Boolean(opHours && !opHours.isClosed && opHours.openTime < '17:00');
  const dinnerOperates = Boolean(opHours && !opHours.isClosed && opHours.closeTime >= '17:00');
  const lunchState = tabState(lunchOperates, lunch);
  const dinnerState = tabState(dinnerOperates, dinner);
  const activeTabOperates = mealTab === 'lunch' ? lunchOperates : dinnerOperates;

  // Merge consecutive all-break hours into a single clean break block (e.g. 14:00–17:00).
  const displayRows = useMemo(() => {
    type Row =
      | { kind: 'hour'; hour: string; items: typeof activeTabSlots }
      | { kind: 'break'; start: string; end: string };
    const rows: Row[] = [];
    for (const g of hourlyGroups) {
      const allBreak = g.items.every((s) => s.status === 'BREAK_TIME');
      if (allBreak) {
        const start = opHours?.breakStartTime ?? `${g.hour}:00`;
        const end = opHours?.breakEndTime ?? `${String(Number(g.hour) + 1).padStart(2, '0')}:00`;
        const prev = rows[rows.length - 1];
        if (prev && prev.kind === 'break') {
          prev.end = end;
        } else {
          rows.push({ kind: 'break', start, end });
        }
      } else {
        rows.push({ kind: 'hour', hour: g.hour, items: g.items });
      }
    }
    return rows;
  }, [hourlyGroups, opHours]);

  const branchName = branch.nameI18n.en;

  return (
    <section className="mx-auto max-w-2xl space-y-5">
      {/* Selected branch bar + selected date operating hours */}
      <div className="space-y-2 rounded-2xl border border-[#E7E2DA] bg-white px-4 py-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-stone-600">{t('booking:step1Title')}</p>
            <h1 className="text-lg font-bold sm:text-xl text-stone-900" translate="no">
              {branchName}
            </h1>
          </div>
          <BackButton onClick={onBack} />
        </div>

        {opHours && (
          <div className="border-t border-stone-100 pt-2 text-base text-stone-700">
            <button
              type="button"
              data-testid="selected-date-hours"
              aria-expanded={showWeeklyHours}
              onClick={() => setShowWeeklyHours((v) => !v)}
              className="flex w-full items-center justify-between gap-2 text-left hover:text-stone-900"
            >
              <span className="flex items-start gap-1.5">
                <Clock className="mt-1 h-4 w-4 shrink-0 text-[#8B2635]" aria-hidden="true" />
                <span className="font-semibold text-stone-800">
                  {days[opHours.dayOfWeek]} ·{' '}
                  {opHours.isClosed ? (
                    <span className="text-rose-700">{t('booking:closedDay')}</span>
                  ) : (
                    <>
                      {formatTime12(opHours.openTime)}–{formatTime12(opHours.closeTime)}
                      {opHours.breakStartTime && opHours.breakEndTime
                        ? ` (${t('booking:breakTimeLabel')} ${formatTime12(opHours.breakStartTime)}–${formatTime12(opHours.breakEndTime)})`
                        : ''}
                    </>
                  )}
                </span>
              </span>
              <span className="inline-flex shrink-0 items-center gap-0.5 text-sm font-medium text-stone-700">
                {t('booking:weeklyHoursToggle')}
                {showWeeklyHours ? (
                  <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </span>
            </button>

            {showWeeklyHours && (
              <ul
                data-testid="weekly-hours-list"
                className="mt-2 space-y-1 border-t border-stone-100 pt-2 pl-5 text-[15px]"
              >
                {[1, 2, 3, 4, 5, 6, 0].map((dow) => {
                  const h = branch.operatingHours.find((item) => item.dayOfWeek === dow);
                  if (!h) return null;
                  const isCurrent = dow === opHours.dayOfWeek;
                  return (
                    <li
                      key={dow}
                      className={`flex items-baseline gap-3 ${
                        isCurrent ? 'font-bold text-[#8B2635]' : 'text-stone-700'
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
        )}
      </div>

      {!sessionReady && <TurnstileBox onToken={session.onToken} resetSignal={session.resetSignal} />}

      {(errorBanner || sessionError) && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <span>{errorBanner ?? sessionError}</span>
          {sessionError && !sessionReady && (
            <button
              type="button"
              onClick={() => void session.refresh().catch(() => undefined)}
              className="shrink-0 rounded-lg border border-red-300 bg-white px-3 py-1 text-xs font-semibold text-red-800 hover:bg-red-100"
            >
              {t('common:retry')}
            </button>
          )}
        </div>
      )}

      {/* 1. Guests — stepper capped at the branch max (typing past it is clamped, not flagged) */}
      <div className="space-y-3 rounded-2xl border border-[#E7E2DA] bg-white p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <label htmlFor="pax-input" className="flex items-center gap-2 text-lg font-bold text-stone-900 sm:text-xl">
              <Users className="h-5 w-5 shrink-0 text-[#8B2635]" aria-hidden="true" />
              {t('booking:guestsLabel')}
            </label>
            <p
              id="pax-hint"
              data-testid="pax-max-hint"
              className={`mt-0.5 pl-7 text-[15px] ${atMax ? 'font-semibold text-[#8B2635]' : 'text-stone-700'}`}
            >
              {t('booking:upToGuests', { maxPax: effectiveMaxPax })}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              aria-label={t('booking:decreaseGuests')}
              aria-controls="pax-input"
              disabled={pax <= 1}
              onClick={() => onChangePax(Math.max(1, pax - 1))}
              className={STEP_BTN}
            >
              <Minus className="h-5 w-5" aria-hidden="true" />
            </button>
            <input
              id="pax-input"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete="off"
              aria-describedby="pax-hint"
              value={paxText}
              onChange={(e) => {
                const next = sanitizePaxInput(e.target.value, effectiveMaxPax);
                setPaxText(next);
                if (next) onChangePax(Number(next));
              }}
              onBlur={() => setPaxText(String(pax))}
              onKeyDown={(e) => {
                if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                  e.preventDefault();
                  onChangePax(Math.min(effectiveMaxPax, Math.max(1, pax + (e.key === 'ArrowUp' ? 1 : -1))));
                }
              }}
              className="h-12 w-14 rounded-xl border border-stone-300 text-center text-xl font-bold text-stone-900 tabular-nums outline-none focus:border-[#8B2635] focus-visible:ring-2 focus-visible:ring-[#8B2635]/30"
            />
            <button
              type="button"
              aria-label={t('booking:increaseGuests')}
              aria-controls="pax-input"
              disabled={atMax}
              onClick={() => onChangePax(Math.min(effectiveMaxPax, pax + 1))}
              className={STEP_BTN}
            >
              <Plus className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {atMax && (
          <p data-testid="pax-group-contact" className="text-[15px] leading-relaxed text-stone-700">
            <Trans
              i18nKey="booking:groupContactNotice"
              components={{
                mail: <a href={`mailto:${CONTACT_EMAIL}`} className="font-semibold underline" translate="no" />,
              }}
            />
          </p>
        )}

        {paxValid && isGroup9Plus && availabilityQuery.data && (
          <div
            role="status"
            className="space-y-1 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[15px] text-amber-950"
          >
            <p className="font-semibold">
              {t('booking:depositBanner', { amount: availabilityQuery.data.depositAmountUsd })}
            </p>
          </div>
        )}
      </div>

      {/* 2. Date — horizontal scrollable KST date strip */}
      <div className="space-y-3 rounded-2xl border border-[#E7E2DA] bg-white p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex flex-wrap items-center gap-x-2 text-lg font-bold text-stone-900 sm:text-xl">
            <Calendar className="h-5 w-5 text-[#8B2635]" aria-hidden="true" />
            <span>{t('booking:dateLabel')}</span>
            <span className="text-sm font-medium text-stone-700">{formatDateLabel(date, i18n.language)}</span>
          </h2>
          {availabilityQuery.data?.isPublicHoliday && (
            <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-sm font-semibold text-rose-800">
              {t('booking:publicHoliday')}
              {availabilityQuery.data.holidayName ? ` · ${availabilityQuery.data.holidayName}` : ''}
            </span>
          )}
        </div>

        <div
          role="listbox"
          aria-label={t('booking:dateLabel')}
          className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1"
        >
          {dateOptions.map((d) => {
            const active = d.ymd === date;
            const isSun = d.dow === 0;
            const isSat = d.dow === 6;
            return (
              <button
                key={d.ymd}
                type="button"
                role="option"
                aria-selected={active}
                data-testid={`date-opt-${d.ymd}`}
                onClick={() => onChangeDate(d.ymd)}
                className={`flex min-w-[72px] shrink-0 flex-col items-center rounded-xl border px-2 py-2.5 transition ${
                  active
                    ? 'border-[#8B2635] bg-[#8B2635] text-white shadow-xs'
                    : 'border-stone-200 bg-white text-stone-800 hover:border-[#8B2635]/60'
                }`}
              >
                <span
                  className={`text-sm font-semibold ${
                    active
                      ? 'text-white'
                      : isSun
                        ? 'text-rose-600'
                        : isSat
                          ? 'text-blue-700'
                          : 'text-stone-700'
                  }`}
                >
                  {days[d.dow]}
                </span>
                <span className="mt-0.5 text-xl font-bold tabular-nums">{d.dayNum}</span>
                <span
                  className={`text-sm ${active ? 'text-white' : 'text-stone-600'}`}
                >
                  {d.isToday ? t('common:today') : d.monthLabel}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Time slots — Lunch/Dinner tabs + hourly rows (no wall of 60 tiles) */}
      <div className="space-y-4 rounded-2xl border border-[#E7E2DA] bg-white p-4 sm:p-5" aria-live="polite">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-lg font-bold text-stone-900 sm:text-xl">
            <Clock className="h-5 w-5 text-[#8B2635]" aria-hidden="true" />
            {t('booking:timeLabel')}
          </h2>

          {hasBreakSlots && opHours?.breakStartTime && opHours?.breakEndTime && (
            <span
              data-testid="break-time-banner"
              className="rounded-full bg-stone-100 px-3 py-1 text-sm font-medium text-stone-700"
            >
              {t('booking:breakTimeLabel')} · {formatTime12(opHours.breakStartTime)}–{formatTime12(opHours.breakEndTime)}
            </span>
          )}
        </div>

        {availabilityQuery.isLoading || !sessionReady ? (
          <p className="py-6 text-center text-base text-stone-700">{t('common:loading')}</p>
        ) : availabilityQuery.error ? (
          <div role="alert" className="rounded-xl bg-red-50 p-3 text-[15px] text-red-800">
            {availabilityQuery.error instanceof ApiError
              ? t(`errors:${availabilityQuery.error.code}`, {
                  defaultValue: availabilityQuery.error.message,
                })
              : t('errors:INTERNAL_ERROR')}
          </div>
        ) : opHours?.isClosed ? (
          <p className="rounded-xl bg-stone-50 p-4 text-base text-stone-700">
            {t('booking:closedDateNotice')}
          </p>
        ) : (
          <>
            {/* Lunch / Dinner segmented tabs — always clickable so users can distinguish Closed vs Sold Out */}
            <div className="grid grid-cols-2 rounded-xl border border-[#E7E2DA] bg-stone-100 p-1" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={mealTab === 'lunch'}
                onClick={() => setMealTab('lunch')}
                className={`min-h-12 whitespace-nowrap rounded-lg px-2 text-[15px] font-semibold transition sm:px-3 sm:text-base ${
                  mealTab === 'lunch'
                    ? 'bg-white text-[#8B2635] shadow-xs'
                    : 'text-stone-700 hover:text-stone-900'
                }`}
              >
                {t('booking:lunchSection')}
                {lunchState && <span className="ml-1 text-sm font-normal">({lunchState})</span>}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mealTab === 'dinner'}
                onClick={() => setMealTab('dinner')}
                className={`min-h-12 whitespace-nowrap rounded-lg px-2 text-[15px] font-semibold transition sm:px-3 sm:text-base ${
                  mealTab === 'dinner'
                    ? 'bg-white text-[#8B2635] shadow-xs'
                    : 'text-stone-700 hover:text-stone-900'
                }`}
              >
                {t('booking:dinnerSection')}
                {dinnerState && <span className="ml-1 text-sm font-normal">({dinnerState})</span>}
              </button>
            </div>

            {!activeTabOperates && opHours ? (
              <div
                data-testid="outside-hours-notice"
                className="flex flex-col items-center justify-center gap-1.5 py-10 text-center text-stone-700"
              >
                <Clock className="h-6 w-6 text-stone-400" aria-hidden="true" />
                <p className="text-base font-semibold text-stone-800">
                  {t('booking:notOperatingTitle')}
                </p>
                <p className="text-[15px] text-stone-700">
                  {t('booking:notOperatingDetail', {
                    open: formatTime12(opHours.openTime),
                    close: formatTime12(opHours.closeTime),
                  })}
                </p>
              </div>
            ) : displayRows.length === 0 ? (
              <div
                data-testid="period-closed-notice"
                className="flex flex-col items-center justify-center gap-1.5 py-8 text-center text-[15px] text-stone-700"
              >
                <Clock className="h-5 w-5 text-stone-400" aria-hidden="true" />
                <p>{t('booking:periodAllClosedNotice', { hours: branch.bookingCutoffHours })}</p>
              </div>
            ) : (
              /* Hourly structured rows + single merged break-time region */
              <div className="divide-y divide-stone-100">
                {displayRows.map((row) =>
                  row.kind === 'break' ? (
                    <div
                      key={`break-${row.start}`}
                      data-testid="break-time-region"
                      className="flex items-center justify-center gap-2 py-5 text-stone-700"
                    >
                      <Clock className="h-4 w-4 text-stone-400" aria-hidden="true" />
                      <span className="text-[15px] font-semibold text-stone-700">
                        {t('booking:breakTimeLabel')}
                      </span>
                      <span className="font-mono text-[15px] text-stone-600">
                        {formatTime12(row.start)}–{formatTime12(row.end)}
                      </span>
                    </div>
                  ) : (
                    <div
                      key={row.hour}
                      className="flex flex-col gap-2 py-3 first:pt-1 last:pb-0 sm:flex-row sm:items-center sm:gap-4"
                    >
                      <div className="w-20 shrink-0 text-[15px] font-bold tabular-nums text-stone-700">
                        {formatTime12(`${row.hour}:00`)}
                      </div>
                      <div className="grid flex-1 grid-cols-3 gap-2 sm:grid-cols-6">
                        {row.items.map((slot) => {
                          const selected = slotTime === slot.slotTime;
                          const isAvailable = slot.status === 'AVAILABLE';
                          const isBreak = slot.status === 'BREAK_TIME';
                          const isFull = slot.status === 'FULL';
                          const isClosed = slot.status === 'CLOSED';
                          return (
                            <button
                              key={slot.slotTime}
                              type="button"
                              disabled={!isAvailable}
                              data-testid={`slot-${slot.slotTime}`}
                              translate="no"
                              onClick={() => onSelectSlot(slot.slotTime)}
                              className={`flex min-h-12 flex-col items-center justify-center whitespace-nowrap rounded-lg border px-1 py-1 text-base font-semibold tabular-nums leading-tight transition sm:text-[15px] ${
                                selected
                                  ? 'border-[#8B2635] bg-[#8B2635] text-white shadow-xs'
                                  : isAvailable
                                    ? 'border-stone-300 bg-white text-stone-900 hover:border-[#8B2635]/70 hover:bg-[#FAF8F5]'
                                    : isBreak
                                      ? 'cursor-not-allowed border-transparent bg-transparent text-stone-500'
                                      : 'cursor-not-allowed border-stone-200 bg-stone-50 text-stone-500'
                              }`}
                            >
                              <span className={isFull || isClosed ? 'line-through' : ''}>
                                {isBreak ? t('booking:breakTimeLabel') : formatTime12(slot.slotTime)}
                              </span>
                              {isFull && (
                                <span className="text-xs font-medium text-rose-700">
                                  {t('booking:soldOut')}
                                </span>
                              )}
                              {isClosed && (
                                <span className="text-xs font-medium text-stone-600">
                                  {t('booking:bookingClosed')}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ),
                )}
              </div>
            )}

            {!hasAnyAvailable && (
              <p className="rounded-xl bg-amber-50/70 p-3 text-[15px] text-amber-950">
                {t('booking:noSlotsAvailable')}
              </p>
            )}
          </>
        )}
      </div>

      <SelectionBar branchName={branchName} date={date} slotTime={slotTime} pax={pax}>
        <button
          type="button"
          disabled={!paxValid || !dateValid || !slotTime}
          onClick={onContinue}
          className={CTA_BTN}
        >
          {t('common:continue')}
        </button>
      </SelectionBar>
    </section>
  );
}
