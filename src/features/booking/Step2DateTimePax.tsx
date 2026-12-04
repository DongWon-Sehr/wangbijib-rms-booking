import { Calendar, Minus, Plus, Users } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError, getStoredBookingSession } from '../../api/client';
import { createBookingSession, useAvailability, type PublicBranch } from '../../api/queries';
import { LiveKstClock } from '../../components/ui/LiveKstClock';
import { TurnstileBox } from '../../components/ui/TurnstileBox';
import { addDaysYmd, getTodayKst, groupSlotsLunchDinner } from '../../utils/kst';
import { DEPOSIT_MIN_PAX, MAX_PUBLIC_PAX } from '../../utils/policy';

interface Step2DateTimePaxProps {
  branch: PublicBranch;
  pax: number;
  date: string;
  slotTime: string | null;
  errorBanner?: string | null;
  onChangePax: (pax: number) => void;
  onChangeDate: (date: string) => void;
  onSelectSlot: (slotTime: string) => void;
  onBack: () => void;
  onContinue: () => void;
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
  onBack,
  onContinue,
}: Step2DateTimePaxProps) {
  const { t, i18n } = useTranslation(['booking', 'common', 'errors']);
  const [sessionReady, setSessionReady] = useState(() => Boolean(getStoredBookingSession()));
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [resetSignal, setResetSignal] = useState(0);

  const effectiveMaxPax = Math.min(MAX_PUBLIC_PAX, branch.maxPax);
  const todayKst = getTodayKst();
  const maxDateKst = addDaysYmd(todayKst, branch.maxAdvanceDays);

  const handleTurnstileToken = useCallback(async (token: string) => {
    if (!token || getStoredBookingSession()) {
      if (getStoredBookingSession()) setSessionReady(true);
      return;
    }
    try {
      setSessionError(null);
      await createBookingSession(token);
      setSessionReady(true);
    } catch (err) {
      const code = err instanceof ApiError ? err.code : 'TURNSTILE_FAILED';
      setSessionError(t(`errors:${code}`, { defaultValue: t('errors:TURNSTILE_FAILED') }));
      setResetSignal((n) => n + 1);
    }
  }, [t]);

  const refreshSession = useCallback(async () => {
    setSessionReady(false);
    setResetSignal((n) => n + 1);
    const token = await createBookingSession(`refresh-${Date.now()}`);
    setSessionReady(true);
    return token;
  }, []);

  const paxValid = Number.isInteger(pax) && pax >= 1 && pax <= effectiveMaxPax;
  const isGroup9Plus = pax >= DEPOSIT_MIN_PAX;
  const dateValid = date >= todayKst && date <= maxDateKst;

  const availabilityQuery = useAvailability(
    branch.slug,
    date,
    pax,
    sessionReady && paxValid && dateValid,
    refreshSession,
  );

  // Clear selected slot if it is no longer available after date/pax change.
  useEffect(() => {
    if (!slotTime || !availabilityQuery.data) return;
    const match = availabilityQuery.data.slots.find((s) => s.slotTime === slotTime);
    if (!match || match.status !== 'AVAILABLE') {
      onSelectSlot('');
    }
  }, [availabilityQuery.data, slotTime, onSelectSlot]);

  const visibleSlots = (availabilityQuery.data?.slots ?? []).filter((s) => s.status !== 'CLOSED');
  const { lunch, dinner } = groupSlotsLunchDinner(visibleSlots);
  const hasAvailableSlot = visibleSlots.some((s) => s.status === 'AVAILABLE');

  const branchName = i18n.language.startsWith('ko')
    ? branch.nameI18n.ko
    : branch.nameI18n.en;

  const renderSlotChip = (slot: (typeof visibleSlots)[number]) => {
    const selected = slotTime === slot.slotTime;
    const isAvailable = slot.status === 'AVAILABLE';
    const isBreak = slot.status === 'BREAK_TIME';

    return (
      <button
        key={slot.slotTime}
        type="button"
        disabled={!isAvailable}
        data-testid={`slot-${slot.slotTime}`}
        onClick={() => onSelectSlot(slot.slotTime)}
        className={`flex min-h-11 flex-col items-center justify-center rounded-xl border px-2 py-2 text-xs font-semibold transition ${
          selected
            ? 'border-[#8B2635] bg-[#8B2635] text-white shadow-xs'
            : isAvailable
              ? 'border-stone-200 bg-white text-stone-800 hover:border-[#8B2635]/60'
              : 'cursor-not-allowed border-stone-200 bg-stone-100 text-stone-400 opacity-60'
        }`}
      >
        <span className="tabular-nums">{slot.slotTime}</span>
        {isBreak && <span className="mt-0.5 text-[10px] font-normal">{t('booking:breakTimeLabel')}</span>}
        {slot.status === 'FULL' && (
          <span className="mt-0.5 text-[10px] font-normal">{t('booking:soldOut')}</span>
        )}
        {isAvailable && slot.remainingTeams >= 2 && (
          <span className="mt-0.5 text-[10px] font-normal">
            {t('booking:tablesLeft', { count: slot.remainingTeams })}
          </span>
        )}
      </button>
    );
  };

  return (
    <section className="mx-auto max-w-2xl space-y-5">
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#E7E2DA] bg-white px-4 py-3">
        <div>
          <p className="text-xs font-medium text-stone-500">{t('booking:step1Title')}</p>
          <h1 className="text-base font-bold text-stone-900">{branchName}</h1>
        </div>
        <button
          type="button"
          onClick={onBack}
          className="min-h-10 rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
        >
          {t('common:back')}
        </button>
      </div>

      <LiveKstClock />

      {!sessionReady && <TurnstileBox onToken={handleTurnstileToken} resetSignal={resetSignal} />}

      {(errorBanner || sessionError) && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {errorBanner ?? sessionError}
        </div>
      )}

      {/* Guests */}
      <div className="space-y-3 rounded-2xl border border-[#E7E2DA] bg-white p-5">
        <div className="flex items-center justify-between">
          <label htmlFor="pax-input" className="flex items-center gap-2 text-sm font-bold text-stone-900">
            <Users className="h-4 w-4 text-[#8B2635]" aria-hidden="true" />
            {t('booking:guestsLabel')}
          </label>
          <span className="text-xs text-stone-500">
            {t('booking:upToGuests', { maxPax: effectiveMaxPax })}
          </span>
        </div>

        <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
            <button
              key={n}
              type="button"
              disabled={n > effectiveMaxPax}
              onClick={() => onChangePax(n)}
              className={`min-h-11 rounded-xl border text-sm font-semibold transition ${
                pax === n
                  ? 'border-[#8B2635] bg-[#8B2635] text-white'
                  : 'border-stone-200 bg-white text-stone-700 hover:border-[#8B2635]/60'
              }`}
            >
              {n}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            aria-label="Decrease guests"
            onClick={() => onChangePax(Math.max(1, pax - 1))}
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-stone-200 text-stone-700 hover:bg-stone-50"
          >
            <Minus className="h-4 w-4" />
          </button>
          <input
            id="pax-input"
            type="number"
            min={1}
            max={99}
            value={pax}
            onChange={(e) => onChangePax(Number(e.target.value))}
            className="h-11 w-24 rounded-xl border border-stone-200 text-center text-sm font-bold tabular-nums outline-none focus:border-[#8B2635]"
          />
          <button
            type="button"
            aria-label="Increase guests"
            onClick={() => onChangePax(pax + 1)}
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-stone-200 text-stone-700 hover:bg-stone-50"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>

        {!paxValid && (
          <p role="alert" className="text-xs font-medium text-red-700">
            {t('errors:MAX_PAX_EXCEEDED')} {t('booking:groupContactNotice')}
          </p>
        )}

        {paxValid && isGroup9Plus && (
          <div role="status" className="space-y-1 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
            {availabilityQuery.data && (
              <p className="font-semibold">
                {t('booking:depositBanner', { amount: availabilityQuery.data.depositAmountUsd })}
              </p>
            )}
            <p>{t('booking:groupStageNotice')}</p>
          </div>
        )}
      </div>

      {/* Date */}
      <div className="space-y-3 rounded-2xl border border-[#E7E2DA] bg-white p-5">
        <div className="flex items-center justify-between">
          <label htmlFor="date-input" className="flex items-center gap-2 text-sm font-bold text-stone-900">
            <Calendar className="h-4 w-4 text-[#8B2635]" aria-hidden="true" />
            {t('booking:dateLabel')}
          </label>
          {availabilityQuery.data?.isPublicHoliday && (
            <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-800">
              {t('booking:publicHoliday')}
              {availabilityQuery.data.holidayName ? ` · ${availabilityQuery.data.holidayName}` : ''}
            </span>
          )}
        </div>
        <input
          id="date-input"
          type="date"
          min={todayKst}
          max={maxDateKst}
          value={date}
          onChange={(e) => onChangeDate(e.target.value)}
          className="h-11 w-full rounded-xl border border-stone-200 px-3 text-sm font-medium outline-none focus:border-[#8B2635]"
        />
      </div>

      {/* Time slots */}
      <div className="space-y-4 rounded-2xl border border-[#E7E2DA] bg-white p-5" aria-live="polite">
        <h2 className="text-sm font-bold text-stone-900">{t('booking:timeLabel')}</h2>

        {availabilityQuery.isLoading || !sessionReady ? (
          <p className="py-6 text-center text-sm text-stone-500">{t('common:loading')}</p>
        ) : availabilityQuery.error ? (
          <div role="alert" className="rounded-xl bg-red-50 p-3 text-xs text-red-800">
            {availabilityQuery.error instanceof ApiError
              ? t(`errors:${availabilityQuery.error.code}`, {
                  defaultValue: availabilityQuery.error.message,
                })
              : t('errors:INTERNAL_ERROR')}
          </div>
        ) : !hasAvailableSlot ? (
          <p className="rounded-xl bg-stone-50 p-4 text-sm text-stone-600">
            {t('booking:noSlotsAvailable')}
          </p>
        ) : (
          <div className="space-y-4">
            {lunch.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                  {t('booking:lunchSection')}
                </h3>
                <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
                  {lunch.map(renderSlotChip)}
                </div>
              </div>
            )}
            {dinner.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                  {t('booking:dinnerSection')}
                </h3>
                <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
                  {dinner.map(renderSlotChip)}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          disabled={!paxValid || !dateValid || !slotTime || isGroup9Plus}
          onClick={onContinue}
          className="min-h-12 w-full rounded-xl bg-[#8B2635] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#711E2A] disabled:cursor-not-allowed disabled:bg-stone-300 sm:w-auto"
        >
          {t('common:continue')}
        </button>
      </div>
    </section>
  );
}
