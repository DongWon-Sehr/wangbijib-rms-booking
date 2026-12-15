import { AlertTriangle, CreditCard, Loader2, ShieldCheck, Timer } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '../../api/client';
import { retryWhileInProgress } from '../../api/idempotency';
import { authorizePayPalDeposit } from '../../api/queries';
import { APP_ENV } from '../../config/env';
import { ErrorBoundary } from '../../components/ErrorBoundary';
import { BackButton } from '../../components/ui/BackButton';
import { Modal } from '../../components/ui/Modal';
import { SelectionBar } from '../../components/ui/SelectionBar';
import { calcDaysUntilVisit, formatKstDateTime } from '../../utils/kst';
import type { ConfirmedSummary } from './Step5Confirmed';
import { StripeCardForm } from './StripeCardForm';

export interface PendingDepositData {
  reservationCode: string;
  branchSlug: string;
  depositAmountUsd: number;
  paymentExpiresAt: string;
  orderId: string;
  /** Set when the deposit goes through Stripe (orderId is then the PaymentIntent id). */
  stripeClientSecret?: string;
  /** Stripe save-only checkout: nothing is held today, the server places the hold at this time (ISO). */
  holdAt?: string | null;
  /** Server clock minus device clock (ms), from the reservation response Date header. */
  clockOffsetMs: number;
  summary: ConfirmedSummary;
  /** Reuses (resubmit) or releases (leave) this hold; null from an API without the hold lifecycle. */
  pendingToken?: string | null;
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
  /** PayPal approval reached us: the hold must no longer be released on pagehide. */
  onAuthorizeStart?: () => void;
  onBack: () => void;
  /** Overrides the authorize call (manage re-authorization uses `authorize-additional`). */
  authorize?: (orderId: string, idempotencyKey: string) => Promise<unknown>;
  /**
   * Return true when the caller handled the error (e.g. closed the modal); otherwise it is shown inline.
   * `held`: the Stripe card hold already exists, so the caller must keep it (no release on pagehide).
   */
  onAuthorizeError?: (err: unknown, held: boolean) => boolean;
  /** Set when rendered inside a Modal: heading id for aria-labelledby, and the card frame is dropped. */
  modalTitleId?: string;
  /** Modal only: replace the re-authorization title / time-ran-out text (deposit retry: nothing is held). */
  modalTitle?: string;
  modalExpiredBody?: string;
  /** Extra notices shown under the header. */
  children?: ReactNode;
}

interface PayPalToggleActions {
  enable: () => Promise<void> | void;
  disable: () => Promise<void> | void;
}

declare global {
  interface Window {
    paypal?: {
      Buttons: (opts: {
        fundingSource?: string;
        hideSubmitButtonForCardForm?: boolean;
        style?: Record<string, unknown>;
        createOrder: () => Promise<string>;
        onApprove: (data: { orderID: string }) => Promise<void>;
        onInit?: (data: unknown, actions: PayPalToggleActions) => void;
        onClick?: () => void;
        onCancel?: () => void;
        onError?: (err: unknown) => void;
      }) => { render: (el: HTMLElement) => Promise<void>; submitCardForm?: () => Promise<void> };
    };
  }
}

const PAYPAL_SDK_ID = 'paypal-js-sdk';

/**
 * A provider whose public key is missing cannot take a card: that is a configuration error and is shown as one,
 * never replaced by another flow. The only exception is the PayPal stub button of local test builds (APP_ENV=local).
 */
export function canTakeCard(provider: 'paypal' | 'stripe'): boolean {
  const key = provider === 'stripe' ? import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY : import.meta.env.VITE_PAYPAL_CLIENT_ID;
  return !!(key as string | undefined)?.trim() || (provider === 'paypal' && APP_ENV === 'local');
}

/** The payment area has its own boundary: a crash in it (or its lazy-loaded SDK) keeps the page and the pending booking (booking-spec.md 6.6). */
export function Step4DepositPayPal(props: Step4DepositPayPalProps) {
  const { t } = useTranslation(['booking', 'errors', 'common', 'manage']);
  return (
    <ErrorBoundary
      fallback={(retry) => (
        <div
          role="alert"
          data-testid="payment-error-fallback"
          className="mx-auto max-w-xl space-y-3 rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-800"
        >
          {/* The re-authorization dialog is labelled by this id: keep a title when the payment area falls back. */}
          {props.modalTitleId && (
            <h2 id={props.modalTitleId} className="text-lg font-bold text-stone-900">
              {props.modalTitle ?? t('manage:reauthTitle')}
            </h2>
          )}
          <p>{t('errors:PAYMENT_PROVIDER_ERROR')}</p>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={retry}
              className="min-h-11 rounded-xl bg-[#8B2635] px-4 py-2 font-semibold text-white hover:bg-[#711E2A]"
            >
              {t('booking:paypalSdkRetry')}
            </button>
            {props.modalTitleId ? (
              <button type="button" onClick={props.onBack} className="min-h-11 px-2 text-xs font-medium text-stone-600 hover:text-stone-900">
                {t('common:close')}
              </button>
            ) : (
              <BackButton onClick={props.onBack} />
            )}
          </div>
        </div>
      )}
    >
      <DepositPayment {...props} />
    </ErrorBoundary>
  );
}

function DepositPayment({
  pending,
  onAuthorized,
  onExpired,
  onAuthorizeStart,
  onBack,
  authorize,
  onAuthorizeError,
  modalTitleId,
  modalTitle,
  modalExpiredBody,
  children,
}: Step4DepositPayPalProps) {
  const { t, i18n } = useTranslation(['booking', 'errors', 'common']);
  const viaStripe = !!pending.stripeClientSecret;
  const stripeKey = (import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY as string | undefined)?.trim();
  // A Stripe hold never loads the PayPal SDK.
  const paypalClientId = viaStripe ? undefined : (import.meta.env.VITE_PAYPAL_CLIENT_ID as string | undefined)?.trim();
  const containerRef = useRef<HTMLDivElement>(null);
  const consentId = useId();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [authorizing, setAuthorizing] = useState(false);
  // Stripe placed the hold but our confirm call failed: offer "Check again" with the same intent, never a new card entry.
  const [heldId, setHeldId] = useState<string | null>(null);
  const [consented, setConsented] = useState(false);
  // Shown when the pay button is clicked before the penalty consent is checked.
  const [consentError, setConsentError] = useState(false);
  const consentRef = useRef<HTMLInputElement>(null);
  const consentedRef = useRef(false);
  const paypalActionsRef = useRef<PayPalToggleActions | null>(null);
  useEffect(() => {
    consentedRef.current = consented;
    if (consented) setConsentError(false);
    void paypalActionsRef.current?.[consented ? 'enable' : 'disable']();
  }, [consented]);
  const requireConsent = () => {
    if (consentedRef.current) return true;
    setConsentError(true);
    consentRef.current?.focus();
    return false;
  };
  const requireConsentRef = useRef(requireConsent);
  requireConsentRef.current = requireConsent;
  const [sdkFailed, setSdkFailed] = useState(false);
  // Errors in the SDK's onload callback happen outside React; rethrowing them in render reaches the payment boundary.
  const [, setCrash] = useState<null>(null);
  const submitCardFormRef = useRef<(() => Promise<void>) | null>(null);
  const [ownSubmit, setOwnSubmit] = useState(false);
  const [cardSubmitting, setCardSubmitting] = useState(false);
  const submitCard = () => {
    if (!requireConsent() || cardSubmitting) return;
    setError(null);
    setNotice(null);
    setCardSubmitting(true);
    // shortcut: submitCardForm resolves right after field validation (valid or not) and PayPal reports nothing
    // until onApprove, so the busy state is a fixed 3s; replace it if the SDK exposes a validation result.
    const done = () => window.setTimeout(() => setCardSubmitting(false), 3000);
    void submitCardFormRef.current?.().then(done, done);
  };
  // The SDK iframe grows when the inline card form opens; the form itself is cross-origin and unreadable.
  // Measured on the live form: 386px while its spinner shows, 538px or more once the fields are up.
  const [cardFormOpen, setCardFormOpen] = useState(false);
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => setCardFormOpen(entry!.contentRect.height > 450));
    observer.observe(el);
    return () => observer.disconnect();
  }, [sdkFailed, paypalClientId]);
  const [sdkAttempt, setSdkAttempt] = useState(0);
  const [idemKey] = useState(() => crypto.randomUUID());
  const [secondsLeft, setSecondsLeft] = useState(() => Math.max(0, Math.floor(remainingMs(pending) / 1000)));
  const onExpiredRef = useRef(onExpired);
  onExpiredRef.current = onExpired;

  const amount = pending.depositAmountUsd;
  const holdDate = pending.holdAt ? formatKstDateTime(pending.holdAt, i18n.language) : null;
  const inPenaltyWindow = calcDaysUntilVisit(pending.summary.reservedDate) <= 2;

  useEffect(() => {
    const id = setInterval(() => {
      const left = Math.max(0, Math.floor(remainingMs(pending) / 1000));
      setSecondsLeft(left);
      if (left === 0) clearInterval(id);
    }, 1000);
    return () => clearInterval(id);
  }, [pending]);

  async function finalizeAuthorize(orderId: string, held = false) {
    onAuthorizeStart?.();
    setError(null);
    setNotice(null);
    setAuthorizing(true);
    try {
      // Only the booking authorize returns a manage token; the manage re-auth override has none (it is already on /r/:token).
      const res = await retryWhileInProgress(() =>
        authorize ? authorize(orderId, idemKey).then(() => null) : authorizePayPalDeposit(pending.reservationCode, orderId, idemKey),
      );
      // Stay in the loading state until the caller has moved on (no flash of the pay controls).
      onAuthorized({ ...pending.summary, manageToken: res?.manageToken });
    } catch (err) {
      setAuthorizing(false);
      if (err instanceof ApiError && err.code === 'PAYMENT_TTL_EXPIRED') {
        setSecondsLeft(0);
        return;
      }
      if (onAuthorizeError?.(err, held)) return;
      setError(
        err instanceof ApiError
          ? t(`errors:${err.code}`, { defaultValue: t('errors:INTERNAL_ERROR') })
          : t('errors:INTERNAL_ERROR'),
      );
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
      const buttons = window.paypal.Buttons({
          // Card only (no PayPal login button).
          fundingSource: 'card',
          // PayPal's blue Pay button is replaced by our own brand-colored button (submitCardForm below).
          hideSubmitButtonForCardForm: true,
          style: { layout: 'vertical', shape: 'rect', height: 48 },
          createOrder: async () => pending.orderId,
          // Disabled (no popup) until the penalty consent is checked; a click then explains why.
          onInit: (_data, actions) => {
            paypalActionsRef.current = actions;
            void actions[consentedRef.current ? 'enable' : 'disable']();
          },
          onClick: () => {
            requireConsentRef.current();
          },
          onApprove: async (data) => {
            await finalizeRef.current(data.orderID || pending.orderId);
          },
          onCancel: () => setNotice(t('booking:paypalCancelled')),
          onError: () => setError(t('booking:paypalCheckoutError')),
        });
      // If the SDK ever drops submitCardForm it also ignores the hide option, so PayPal's own button shows again.
      submitCardFormRef.current = buttons.submitCardForm ? () => buttons.submitCardForm!() : null;
      setOwnSubmit(!!buttons.submitCardForm);
      void buttons.render(containerRef.current);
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
    script.onload = () => {
      try {
        renderButtons();
      } catch (e) {
        setCrash(() => {
          throw e;
        });
      }
    };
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
  // Announce only threshold warnings, not every tick (booking-spec.md 6.6).
  const announcementKey = countdownAnnouncementKey(secondsLeft);
  // Save-only checkout: nothing is held now, so every "hold" label has a "save card" twin (key + "Save").
  const saveSuffix = pending.holdAt ? 'Save' : '';
  const penaltyRows = t('booking:penaltyTableRows', { returnObjects: true }) as Array<{
    tier: string;
    penalty: string;
    release: string;
  }>;

  const cancelSummary = t('booking:cancelSummaryRows', { returnObjects: true }) as Array<{ when: string; charge: string }>;

  const policyBlocks = () => (
    <>
      <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs leading-relaxed text-emerald-900">
        <p className="flex items-start gap-2">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
          <span>{t('booking:holdReleaseNotice')}</span>
        </p>
        {/* The 21-day wording only fits new bookings. */}
        {!modalTitleId && <p className="pl-6">{t('booking:hold29DayNotice')}</p>}
      </div>

      <div className="overflow-x-auto">
        <table
          data-testid="penalty-table"
          aria-label={t('booking:policyDisclosure')}
          className="w-full border-collapse text-left text-xs"
        >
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
    </>
  );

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
            {modalTitleId ? (modalTitle ?? t('manage:reauthTitle')) : holdDate ? t('manage:depositTitle') : t('booking:depositTitle')}
          </h2>
        </div>
        {modalTitleId ? (
          <span className="flex items-center gap-1.5 text-xs text-stone-600">
            <span aria-hidden="true">{t('booking:timerVisibleLabel')}</span>
            <span
              role="timer"
              aria-label={t(`booking:timerLabel${saveSuffix}`)}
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
          {announcementKey ? t(announcementKey + saveSuffix) : ''}
        </span>
      </div>

      {children}

      {/* New booking: one primary card; re-authorization passes its own current -> new card as children. */}
      {!modalTitleId && (
        <div className="space-y-3 rounded-xl border-2 border-[#8B2635]/30 bg-[#FAF8F5] p-4">
          <p data-testid="deposit-amount" className="text-2xl font-bold text-[#8B2635]">
            {holdDate ? (
              t('booking:saveCardHeading', { amount })
            ) : (
              <>
                <span className="font-mono">${amount} USD</span> {t('booking:holdAmountLabel')}
              </>
            )}
          </p>
          {!holdDate && <p className="text-sm leading-relaxed text-stone-800">{t('booking:holdNotChargeSentence')}</p>}
          <ul data-testid="cancel-summary" className="space-y-1.5 border-t border-stone-200 pt-3 text-sm">
            {cancelSummary.map((row) => (
              <li key={row.when} className="flex justify-between gap-3">
                <span className="text-stone-600">{row.when}</span>
                <span className="shrink-0 font-semibold tabular-nums text-stone-900">{row.charge}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {holdDate && (
        <p
          role="note"
          data-testid="card-saved-notice"
          className="rounded-xl border border-stone-200 bg-stone-50 p-3.5 text-sm leading-relaxed text-stone-800"
        >
          {t('booking:cardSavedNotice', { amount, date: holdDate })}
        </p>
      )}

      {inPenaltyWindow && (
        <p
          role="alert"
          data-testid="penalty-window-warning"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{t('booking:penaltyWindowWarning')}</span>
        </p>
      )}

      {/* Full policy one tap away (closed by default) on both screens so they stay short. */}
      <details data-testid="policy-disclosure" className="rounded-xl border border-stone-200 p-3.5">
        <summary className="cursor-pointer text-sm font-semibold text-stone-800">{t('booking:policyDisclosure')}</summary>
        <div className="mt-3 space-y-4">{policyBlocks()}</div>
      </details>

      {expired ? (
        <div
          role="alert"
          data-testid="deposit-expired"
          className="space-y-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900"
        >
          <p className="font-bold">{t('booking:timerExpiredTitle')}</p>
          {/* Re-authorization keeps the original booking, so it gets its own wording. */}
          <p className="text-xs leading-relaxed">
            {modalTitleId ? (modalExpiredBody ?? t('manage:reauthExpired')) : t('booking:timerExpiredBody')}
          </p>
          <button
            type="button"
            data-testid="deposit-restart-btn"
            onClick={() => onExpiredRef.current()}
            className="min-h-11 w-full rounded-xl bg-[#8B2635] px-4 py-2 text-sm font-semibold text-white hover:bg-[#711E2A]"
          >
            {modalTitleId ? t('common:continue') : t('booking:timerRestart')}
          </button>
        </div>
      ) : (
        <>
          <label
            htmlFor={consentId}
            className={`flex cursor-pointer items-start gap-3 rounded-xl border bg-[#FAF8F5] p-3.5 transition ${
              consentError ? 'border-[#ef4444] shadow-[0_0_0_3px_rgb(239_68_68/0.3)]' : 'border-[#E7E2DA]'
            }`}
          >
            <input
              ref={consentRef}
              id={consentId}
              type="checkbox"
              data-testid="deposit-consent"
              aria-invalid={consentError}
              aria-describedby={consentError ? `${consentId}-hint` : undefined}
              checked={consented}
              onChange={(e) => setConsented(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-[#8B2635]"
            />
            <span className="text-xs leading-relaxed text-stone-800">
              {holdDate
                ? t('booking:depositConsentLabelLater', { amount, date: holdDate })
                : t('booking:depositConsentLabel', { amount })}
            </span>
          </label>
          {consentError && (
            <p id={`${consentId}-hint`} role="alert" className="-mt-3 text-xs font-medium text-red-700">
              {t('booking:depositConsentRequired')}
            </p>
          )}
          {authorizing && (
            <div
              role="status"
              data-testid="deposit-authorizing"
              className="flex items-center justify-center gap-2 rounded-xl border border-[#E7E2DA] bg-[#FAF8F5] px-3.5 py-3 text-sm font-semibold text-stone-800"
            >
              <Loader2 className="h-4 w-4 animate-spin text-[#8B2635]" aria-hidden="true" />
              {holdDate ? t('booking:savingCard') : t('booking:authorizingHold')}
            </div>
          )}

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

          {heldId && !authorizing && (
            <div role="alert" data-testid="held-confirm-failed" className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-950">
              <p className="font-semibold">{t('booking:heldConfirmFailed')}</p>
              <p>{t('booking:heldConfirmHint')}</p>
              <button
                type="button"
                data-testid="held-confirm-retry"
                onClick={() => void finalizeAuthorize(heldId, true)}
                className="min-h-10 rounded-lg bg-[#8B2635] px-4 py-2 font-semibold text-white hover:bg-[#711E2A]"
              >
                {t('booking:heldConfirmRetry')}
              </button>
            </div>
          )}
          {viaStripe && stripeKey ? (
            <div hidden={authorizing || !!heldId}>
              <StripeCardForm
                publishableKey={stripeKey}
                clientSecret={pending.stripeClientSecret!}
                amount={amount}
                consented={consented}
                requireConsent={requireConsent}
                onHeld={(id) => {
                  setHeldId(id);
                  void finalizeAuthorize(id, true);
                }}
              />
            </div>
          ) : paypalClientId ? (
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
              // Dimmed while consent is unchecked (the SDK buttons are disabled via onInit actions).
              // `isolate` traps the SDK iframe's z-index (100) here so the bottom selection bar stays on top.
              <div className="relative" hidden={authorizing}>
                <div
                  ref={containerRef}
                  aria-disabled={!consented}
                  className={`relative isolate min-h-[48px] transition ${consented ? '' : 'opacity-40 grayscale'}`}
                />
                {cardFormOpen && ownSubmit && (
                  <button
                    type="button"
                    data-testid="card-submit-btn"
                    aria-disabled={!consented || cardSubmitting}
                    onClick={submitCard}
                    className="mx-auto mt-3 flex min-h-12 w-full max-w-[400px] items-center justify-center gap-2 rounded-xl bg-[#8B2635] px-4 py-3 text-sm font-bold text-white hover:bg-[#711E2A] aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
                  >
                    {cardSubmitting && <Loader2 className="h-4 w-4 shrink-0 motion-safe:animate-spin" aria-hidden="true" />}
                    {t('booking:authorizeHoldButton', { amount })}
                  </button>
                )}
              </div>
            )
          ) : !canTakeCard(viaStripe ? 'stripe' : 'paypal') ? (
            <div role="alert" data-testid="payment-config-error" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
              {t('booking:paymentUnavailable')}
            </div>
          ) : (
            // Local test builds only (see canTakeCard): no PayPal SDK, the button calls authorize directly.
            !authorizing && (
              <button
                type="button"
                aria-disabled={!consented}
                onClick={() => {
                  if (requireConsent()) void finalizeAuthorize(pending.orderId);
                }}
                data-testid="sandbox-paypal-authorize-btn"
                className="min-h-12 w-full rounded-xl bg-[#0070BA] px-4 py-3 text-sm font-bold text-white hover:bg-[#005EA6] aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
              >
                {t('booking:authorizeHoldButton', { amount })}
              </button>
            )
          )}
        </>
      )}

      {/* Booking flow: the countdown sits in the shared bottom selection bar (booking-spec.md Step 4). */}
      {showBar && (
        <SelectionBar
          data-testid="deposit-timer-bar"
          data-urgent={urgent || undefined}
          branchName={pending.summary.branchName}
          date={pending.summary.reservedDate}
          slotTime={pending.summary.slotTime}
          pax={pending.summary.pax}
        >
          <div className={`shrink-0 rounded-xl px-4 py-2 ${urgent ? 'bg-red-600 text-white' : 'bg-amber-100 text-amber-900'}`}>
            <div className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-2 text-sm font-bold">
                <Timer className={`h-5 w-5 shrink-0 ${urgent ? 'animate-pulse' : ''}`} aria-hidden="true" />
                {t('booking:timerBarLabel')}
              </span>
              <span
                role="timer"
                aria-label={t(`booking:timerLabel${saveSuffix}`)}
                data-testid="deposit-timer"
                className="font-mono text-2xl font-bold tabular-nums"
              >
                {formatCountdown(secondsLeft)}
              </span>
            </div>
            <p className="mt-0.5 text-xs opacity-80">{t('booking:timerBarNote')}</p>
          </div>
        </SelectionBar>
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
export function LeaveDepositModal({ onStay, onLeave, saveOnly }: { onStay: () => void; onLeave: () => void; saveOnly?: boolean }) {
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
            {saveOnly ? t('booking:leaveDepositStaySave') : t('booking:leaveDepositStay')}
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
