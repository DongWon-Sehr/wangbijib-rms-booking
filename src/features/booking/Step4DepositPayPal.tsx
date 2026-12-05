import { AlertTriangle, CreditCard, ShieldCheck, Timer } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '../../api/client';
import { retryWhileInProgress } from '../../api/idempotency';
import { authorizePayPalDeposit } from '../../api/queries';
import { BackButton } from '../../components/ui/BackButton';
import { Modal } from '../../components/ui/Modal';
import { calcDaysUntilVisit } from '../../utils/kst';
import type { ConfirmedSummary } from './Step5Confirmed';

export interface PendingDepositData {
  reservationCode: string;
  branchSlug: string;
  depositAmountUsd: number;
  paymentExpiresAt: string;
  orderId: string;
  /** Server clock minus device clock (ms), from the reservation response Date header. */
  clockOffsetMs: number;
  summary: ConfirmedSummary;
}

const PENDING_KEY = 'wbj_pending_payment';

/** Persist Step 4 so refresh / 3DS redirect / in-app browser switch can resume (booking-spec.md Step 4 "2."). */
export function savePendingPayment(pending: PendingDepositData): void {
  try {
    sessionStorage.setItem(PENDING_KEY, JSON.stringify(pending));
  } catch {
    // Ignore storage failures (private mode).
  }
}

export function clearPendingPayment(): void {
  try {
    sessionStorage.removeItem(PENDING_KEY);
  } catch {
    // Ignore
  }
}

/** mm:ss for the Step 4 countdown; never negative. */
export function formatCountdown(secondsLeft: number): string {
  const s = Math.max(0, Math.floor(secondsLeft));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/** Screen-reader announcement key for the countdown: only at 5 / 2 / 1 minute thresholds, not every tick. */
export function countdownAnnouncementKey(secondsLeft: number): string | null {
  if (secondsLeft <= 0) return null; // expiry is announced by the expired alert itself
  if (secondsLeft <= 60) return 'booking:timerOneMinute';
  if (secondsLeft <= 120) return 'booking:timerTwoMinutes';
  if (secondsLeft <= 300) return 'booking:timerFiveMinutes';
  return null;
}

export function remainingMs(pending: Pick<PendingDepositData, 'paymentExpiresAt' | 'clockOffsetMs'>, now = Date.now()) {
  return Date.parse(pending.paymentExpiresAt) - (now + (pending.clockOffsetMs || 0));
}

/** Returns the stored pending payment if its TTL has not run out; clears stale entries. */
export function loadPendingPayment(now = Date.now()): PendingDepositData | null {
  try {
    const raw = sessionStorage.getItem(PENDING_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingDepositData;
    if (!parsed.reservationCode || !parsed.orderId || remainingMs(parsed, now) <= 0) {
      sessionStorage.removeItem(PENDING_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

interface Step4DepositPayPalProps {
  pending: PendingDepositData;
  onAuthorized: (summary: ConfirmedSummary) => void;
  /** Called from the "start again" action shown after the payment time runs out. */
  onExpired: () => void;
  onBack: () => void;
  /** Overrides the authorize call (manage re-authorization uses `authorize-additional`). */
  authorize?: (orderId: string, idempotencyKey: string) => Promise<unknown>;
  /** Return true when the caller handled the error (e.g. closed the modal); otherwise it is shown inline. */
  onAuthorizeError?: (err: unknown) => boolean;
  /** Set when rendered inside a Modal: heading id for aria-labelledby, and the card frame is dropped. */
  modalTitleId?: string;
  /** Extra notices shown under the header. */
  children?: ReactNode;
}

declare global {
  interface Window {
    paypal?: {
      Buttons: (opts: {
        style?: Record<string, unknown>;
        createOrder: () => Promise<string>;
        onApprove: (data: { orderID: string }) => Promise<void>;
        onCancel?: () => void;
        onError?: (err: unknown) => void;
      }) => { render: (el: HTMLElement) => Promise<void> };
    };
  }
}

const PAYPAL_SDK_ID = 'paypal-js-sdk';

export function Step4DepositPayPal({
  pending,
  onAuthorized,
  onExpired,
  onBack,
  authorize,
  onAuthorizeError,
  modalTitleId,
  children,
}: Step4DepositPayPalProps) {
  const { t } = useTranslation(['booking', 'errors', 'common']);
  const paypalClientId = (import.meta.env.VITE_PAYPAL_CLIENT_ID as string | undefined)?.trim();
  const containerRef = useRef<HTMLDivElement>(null);
  const consentId = useId();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [authorizing, setAuthorizing] = useState(false);
  const [consented, setConsented] = useState(false);
  const [sdkFailed, setSdkFailed] = useState(false);
  const [sdkAttempt, setSdkAttempt] = useState(0);
  const [idemKey] = useState(() => crypto.randomUUID());
  const [secondsLeft, setSecondsLeft] = useState(() => Math.max(0, Math.floor(remainingMs(pending) / 1000)));
  const onExpiredRef = useRef(onExpired);
  onExpiredRef.current = onExpired;

  const amount = pending.depositAmountUsd;
  const inPenaltyWindow = calcDaysUntilVisit(pending.summary.reservedDate) <= 2;

  useEffect(() => {
    const id = setInterval(() => {
      const left = Math.max(0, Math.floor(remainingMs(pending) / 1000));
      setSecondsLeft(left);
      if (left === 0) clearInterval(id);
    }, 1000);
    return () => clearInterval(id);
  }, [pending]);

  async function finalizeAuthorize(orderId: string) {
    setError(null);
    setNotice(null);
    setAuthorizing(true);
    try {
      await retryWhileInProgress(() =>
        authorize ? authorize(orderId, idemKey) : authorizePayPalDeposit(pending.reservationCode, orderId, idemKey),
      );
      onAuthorized(pending.summary);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'PAYMENT_TTL_EXPIRED') {
        setSecondsLeft(0);
        return;
      }
      if (onAuthorizeError?.(err)) return;
      setError(
        err instanceof ApiError
          ? t(`errors:${err.code}`, { defaultValue: t('errors:INTERNAL_ERROR') })
          : t('errors:INTERNAL_ERROR'),
      );
    } finally {
      setAuthorizing(false);
    }
  }
  const finalizeRef = useRef(finalizeAuthorize);
  finalizeRef.current = finalizeAuthorize;

  // Lazy-load the PayPal SDK only on Step 4; a failed load can be retried.
  useEffect(() => {
    if (!paypalClientId || !containerRef.current) return;
    let cancelled = false;

    const renderButtons = () => {
      if (cancelled || !window.paypal || !containerRef.current) return;
      containerRef.current.innerHTML = '';
      void window.paypal
        .Buttons({
          style: { layout: 'vertical', shape: 'rect', label: 'paypal' },
          createOrder: async () => pending.orderId,
          onApprove: async (data) => {
            await finalizeRef.current(data.orderID || pending.orderId);
          },
          onCancel: () => setNotice(t('booking:paypalCancelled')),
          onError: () => setError(t('booking:paypalCheckoutError')),
        })
        .render(containerRef.current);
    };

    if (window.paypal) {
      renderButtons();
      return () => {
        cancelled = true;
      };
    }

    document.getElementById(PAYPAL_SDK_ID)?.remove();
    const script = document.createElement('script');
    script.id = PAYPAL_SDK_ID;
    script.src = `https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(paypalClientId)}&currency=USD&intent=authorize`;
    script.async = true;
    script.onload = renderButtons;
    script.onerror = () => {
      if (!cancelled) setSdkFailed(true);
    };
    document.body.appendChild(script);
    return () => {
      cancelled = true;
    };
  }, [paypalClientId, pending.orderId, sdkAttempt, t]);

  const expired = secondsLeft <= 0;
  const urgent = secondsLeft <= 60;
  const showBar = !modalTitleId && !expired;
  // Keep the fixed bar from covering the PayPal button / footer at the end of the page.
  useEffect(() => {
    if (!showBar) return;
    document.body.style.paddingBottom = 'calc(4.5rem + env(safe-area-inset-bottom))';
    return () => {
      document.body.style.paddingBottom = '';
    };
  }, [showBar]);
  // Announce only threshold warnings, not every tick (booking-spec.md 6.6).
  const announcementKey = countdownAnnouncementKey(secondsLeft);
  const penaltyRows = t('booking:penaltyTableRows', { returnObjects: true }) as Array<{
    tier: string;
    penalty: string;
    release: string;
  }>;

  return (
    <section
      className={
        modalTitleId ? 'space-y-5' : 'mx-auto max-w-xl space-y-5 rounded-2xl border border-[#E7E2DA] bg-white p-6 shadow-sm'
      }
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CreditCard className="h-5 w-5 text-[#8B2635]" />
          <h2
            id={modalTitleId}
            tabIndex={modalTitleId ? -1 : undefined}
            data-autofocus={modalTitleId ? true : undefined}
            className="text-lg font-bold text-stone-900 outline-none"
          >
            {t('booking:depositTitle')}
          </h2>
        </div>
        {modalTitleId ? (
          <span className="flex items-center gap-1.5 text-xs text-stone-600">
            <span aria-hidden="true">{t('booking:timerVisibleLabel')}</span>
            <span
              role="timer"
              aria-label={t('booking:timerLabel')}
              data-testid="deposit-timer"
              className={`rounded-full px-2.5 py-1 font-mono text-xs font-bold ${
                urgent ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-900'
              }`}
            >
              {formatCountdown(secondsLeft)}
            </span>
          </span>
        ) : (
          <BackButton onClick={onBack} />
        )}
        <span aria-live="polite" className="sr-only" data-testid="deposit-timer-announcement">
          {announcementKey ? t(announcementKey) : ''}
        </span>
      </div>

      {/* Booking flow: the countdown is a bar fixed to the bottom of the viewport (booking-spec.md Step 4). */}
      {showBar && (
        <div
          data-testid="deposit-timer-bar"
          data-urgent={urgent || undefined}
          className={`fixed inset-x-0 bottom-0 z-30 m-0 pb-[env(safe-area-inset-bottom)] text-white shadow-[0_-4px_16px_rgba(0,0,0,0.15)] ${
            urgent ? 'bg-red-600' : 'bg-[#8B2635]'
          }`}
        >
          <div className="mx-auto flex max-w-xl items-center justify-between gap-3 px-4 py-2.5">
            <span className="flex min-w-0 items-center gap-2.5">
              <Timer className={`h-5 w-5 shrink-0 ${urgent ? 'animate-pulse' : ''}`} aria-hidden="true" />
              <span className="min-w-0 leading-tight">
                <span className="block text-sm font-bold">{t('booking:timerVisibleLabel')}</span>
                <span className="block text-[11px] text-white/85">{t('booking:timerBarHint')}</span>
              </span>
            </span>
            <span
              role="timer"
              aria-label={t('booking:timerLabel')}
              data-testid="deposit-timer"
              className={`shrink-0 rounded-lg px-2 font-mono text-2xl font-bold tabular-nums ${
                urgent ? 'bg-white text-red-600' : ''
              }`}
            >
              {formatCountdown(secondsLeft)}
            </span>
          </div>
        </div>
      )}

      {children}

      <div className="rounded-xl border border-stone-200 bg-stone-50 p-4 text-sm">
        <div className="flex justify-between py-1">
          <span className="text-stone-500">{t('booking:reservationCodeLabel')}</span>
          <span className="font-mono font-bold text-stone-900" translate="no">
            {pending.reservationCode}
          </span>
        </div>
        <div className="flex justify-between py-1">
          <span className="text-stone-500">{t('booking:depositHoldAmount')}</span>
          <span className="text-right">
            <span className="block font-mono text-base font-bold text-[#8B2635]" data-testid="deposit-amount">
              ${amount}.00 USD
            </span>
            <span className="block text-[11px] text-stone-500">{t('booking:holdNotCharged')}</span>
          </span>
        </div>
      </div>

      <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs leading-relaxed text-emerald-900">
        <p className="flex items-start gap-2">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
          <span>{t('booking:holdReleaseNotice')}</span>
        </p>
        {/* The 21-day wording only fits new bookings; re-authorization explains the new 29 days itself. */}
        {!modalTitleId && <p className="pl-6">{t('booking:hold29DayNotice')}</p>}
      </div>

      <div className="overflow-x-auto">
        <table data-testid="penalty-table" className="w-full border-collapse text-left text-xs">
          <caption className="pb-2 text-left text-sm font-bold text-stone-900">
            {t('booking:penaltyTableTitle')}
          </caption>
          <thead>
            <tr className="border-b border-stone-200 text-stone-500">
              <th scope="col" className="py-1.5 pr-2 font-semibold">
                {t('booking:penaltyColTier')}
              </th>
              <th scope="col" className="px-2 py-1.5 text-right font-semibold">
                {t('booking:penaltyColCharge')}
              </th>
              <th scope="col" className="py-1.5 pl-2 text-right font-semibold">
                {t('booking:penaltyColRelease')}
              </th>
            </tr>
          </thead>
          <tbody>
            {penaltyRows.map((row) => (
              <tr key={row.tier} className="border-b border-stone-100 text-stone-700">
                <td className="py-1.5 pr-2">{row.tier}</td>
                <td className="px-2 py-1.5 text-right font-semibold tabular-nums">{row.penalty}</td>
                <td className="py-1.5 pl-2 text-right tabular-nums">{row.release}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {inPenaltyWindow && (
        <div
          role="alert"
          data-testid="penalty-window-warning"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs font-medium leading-relaxed text-red-800"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{t('booking:penaltyWindowWarning')}</span>
        </div>
      )}

      {expired ? (
        <div
          role="alert"
          data-testid="deposit-expired"
          className="space-y-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900"
        >
          <p className="font-bold">{t('booking:timerExpiredTitle')}</p>
          <p className="text-xs leading-relaxed">{t('booking:timerExpiredBody')}</p>
          <button
            type="button"
            data-testid="deposit-restart-btn"
            onClick={() => onExpiredRef.current()}
            className="min-h-11 w-full rounded-xl bg-[#8B2635] px-4 py-2 text-sm font-semibold text-white hover:bg-[#711E2A]"
          >
            {t('booking:timerRestart')}
          </button>
        </div>
      ) : (
        <>
          <label htmlFor={consentId} className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#E7E2DA] bg-[#FAF8F5] p-3.5">
            <input
              id={consentId}
              type="checkbox"
              data-testid="deposit-consent"
              checked={consented}
              onChange={(e) => setConsented(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-[#8B2635]"
            />
            <span className="text-xs leading-relaxed text-stone-800">
              {t('booking:depositConsentLabel', { amount })}
            </span>
          </label>

          {notice && (
            <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950">
              {notice}
            </div>
          )}
          {error && (
            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
              {error}
            </div>
          )}

          {paypalClientId ? (
            sdkFailed ? (
              <div role="alert" data-testid="paypal-sdk-error" className="space-y-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800">
                <p>{t('booking:paypalSdkLoadFailed')}</p>
                <button
                  type="button"
                  onClick={() => {
                    setSdkFailed(false);
                    setSdkAttempt((n) => n + 1);
                  }}
                  className="min-h-10 rounded-lg bg-[#8B2635] px-4 py-2 font-semibold text-white"
                >
                  {t('booking:paypalSdkRetry')}
                </button>
              </div>
            ) : (
              // `inert` keeps the PayPal buttons unclickable until the penalty consent is checked.
              <div
                ref={containerRef}
                inert={!consented}
                aria-disabled={!consented}
                className={`min-h-[48px] transition ${consented ? '' : 'opacity-40'}`}
              />
            )
          ) : (
            <button
              type="button"
              disabled={authorizing || !consented}
              onClick={() => void finalizeAuthorize(pending.orderId)}
              data-testid="sandbox-paypal-authorize-btn"
              className="min-h-12 w-full rounded-xl bg-[#0070BA] px-4 py-3 text-sm font-bold text-white hover:bg-[#005EA6] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {authorizing ? t('booking:authorizingHold') : t('booking:authorizeHoldButton', { amount })}
            </button>
          )}
        </>
      )}

      {modalTitleId && (
        <button
          type="button"
          onClick={onBack}
          className="w-full py-2 text-xs font-medium text-stone-500 hover:text-stone-800"
        >
          {t('common:close')}
        </button>
      )}
    </section>
  );
}

/** Confirm leaving Step 4 (booking-spec.md Step 4 "4."). */
export function LeaveDepositModal({ onStay, onLeave }: { onStay: () => void; onLeave: () => void }) {
  const { t } = useTranslation(['booking', 'common']);
  const titleId = useId();
  return (
    <Modal labelledBy={titleId} onClose={onStay} panelClassName="max-w-md" testId="leave-deposit-modal">
      <div className="space-y-4">
        <h2 id={titleId} className="text-lg font-bold text-stone-900">
          {t('booking:leaveDepositTitle')}
        </h2>
        <p className="text-sm leading-relaxed text-stone-600">{t('booking:leaveDepositBody')}</p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            data-autofocus
            onClick={onStay}
            className="min-h-11 flex-1 rounded-xl bg-[#8B2635] px-4 py-2 text-sm font-semibold text-white hover:bg-[#711E2A]"
          >
            {t('booking:leaveDepositStay')}
          </button>
          <button
            type="button"
            onClick={onLeave}
            className="min-h-11 flex-1 rounded-xl border border-stone-300 px-4 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-50"
          >
            {t('booking:leaveDepositLeave')}
          </button>
        </div>
      </div>
    </Modal>
  );
}
