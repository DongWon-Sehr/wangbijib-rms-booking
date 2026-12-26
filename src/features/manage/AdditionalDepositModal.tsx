import { ArrowRight } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { authorizeAdditionalDeposit, type ManageDetail, type ReauthorizationData } from '../../api/queries';
import { Modal } from '../../components/ui/Modal';
import { formatDateLabel, formatTime12 } from '../../utils/kst';
import { remainingMs, Step4Deposit, type PendingDepositData } from '../booking/Step4Deposit';

export interface PendingReauth {
  token: string;
  reauth: ReauthorizationData;
  clockOffsetMs: number;
}

const REAUTH_KEY = 'wbj_pending_reauth';

/** Persist the re-authorization so a refresh / 3DS redirect can reopen the modal (booking-spec.md 4.2). */
export function savePendingReauth(pending: PendingReauth): void {
  try {
    sessionStorage.setItem(REAUTH_KEY, JSON.stringify(pending));
  } catch {
    // Ignore storage failures (private mode).
  }
}

export function clearPendingReauth(): void {
  try {
    sessionStorage.removeItem(REAUTH_KEY);
  } catch {
    // Ignore
  }
}

/** Stored re-authorization for this manage token while its 10-minute TTL is running; clears stale entries. */
export function loadPendingReauth(token: string, now = Date.now()): PendingReauth | null {
  try {
    const raw = sessionStorage.getItem(REAUTH_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingReauth;
    const alive =
      parsed.token === token &&
      remainingMs({ paymentExpiresAt: parsed.reauth.paymentExpiresAt, clockOffsetMs: parsed.clockOffsetMs }, now) > 0;
    if (!alive) sessionStorage.removeItem(REAUTH_KEY);
    return alive ? parsed : null;
  } catch {
    return null;
  }
}

interface AdditionalDepositModalProps {
  pending: PendingReauth;
  detail: ManageDetail;
  branchName: string;
  onAuthorized: () => void;
  onExpired: () => void;
  onClose: () => void;
  onAuthorizeError: (err: unknown) => boolean;
}

/** Inline deposit re-authorization (PayPal or Stripe) for a deposit self-modify (booking-spec.md 4.2, reservation-api.md 4.6–4.7). */
export function AdditionalDepositModal({
  pending,
  detail,
  branchName,
  onAuthorized,
  onExpired,
  onClose,
  onAuthorizeError,
}: AdditionalDepositModalProps) {
  const { t, i18n } = useTranslation(['manage', 'common']);
  const titleId = useId();
  const { reauth } = pending;
  const changes = reauth.pendingChanges;
  const retry = reauth.reauthorizationReason === 'DEPOSIT_RETRY';
  const payment: PendingDepositData = {
    reservationCode: reauth.reservationCode,
    branchSlug: detail.branch.slug,
    depositAmountUsd: reauth.newDepositAmountUsd,
    paymentExpiresAt: reauth.paymentExpiresAt,
    ...(reauth.paypal ?? { orderId: reauth.stripe!.paymentIntentId, stripeClientSecret: reauth.stripe!.clientSecret, holdAt: reauth.stripe!.holdAt }),
    clockOffsetMs: pending.clockOffsetMs,
    summary: {
      reservationCode: reauth.reservationCode,
      branchName,
      address: detail.branch.address,
      googleMapLink: detail.branch.googleMapLink,
      reservedDate: changes.reservedDate,
      slotTime: changes.slotTime,
      pax: changes.pax,
      guestName: detail.guestName,
      guestEmail: detail.guestEmail,
      guestPhone: detail.guestPhone,
      notes: changes.notes,
    },
  };

  return (
    <Modal
      labelledBy={titleId}
      onClose={onClose}
      panelClassName="max-w-xl max-h-[92vh] overflow-y-auto"
      testId="additional-deposit-modal"
    >
      <Step4Deposit
        pending={payment}
        modalTitleId={titleId}
        modalTitle={retry ? t('manage:reauthRetryTitle') : undefined}
        modalExpiredBody={retry ? t('manage:reauthRetryExpired') : undefined}
        authorize={(orderId, key) => authorizeAdditionalDeposit(pending.token, orderId, key)}
        onAuthorizeError={onAuthorizeError}
        onAuthorized={onAuthorized}
        onExpired={onExpired}
        onBack={onClose}
      >
        <p className="-mt-2 text-sm text-stone-600" translate="no">
          {formatDateLabel(changes.reservedDate, i18n.language)} · {formatTime12(changes.slotTime)} · {t('common:guestCount', { count: changes.pax })}
        </p>
        {retry ? (
          // Nothing is held after a refused hold: no "current -> new" comparison.
          <p data-testid="reauth-retry-notice" className="rounded-xl border border-stone-200 bg-stone-50 p-4 text-sm leading-relaxed text-stone-800">
            {t(detail.depositStatus === 'DEPOSIT_PENDING' ? 'manage:reauthDepositNotice' : 'manage:reauthRetryNotice', { amount: reauth.newDepositAmountUsd })}
          </p>
        ) : (
          <div data-testid="reauth-summary" className="space-y-3 rounded-xl border-2 border-[#8B2635]/30 bg-[#FAF8F5] p-4">
            <div className="flex items-center justify-center gap-4 text-center">
              <div>
                <div className="text-xs text-stone-500">{t('manage:reauthCurrentHold')}</div>
                <div data-testid="reauth-current" className="font-mono text-lg font-semibold text-stone-500">
                  ${reauth.currentAuthorizedTotalUsd} USD
                </div>
              </div>
              <ArrowRight className="h-5 w-5 shrink-0 text-stone-400" aria-hidden="true" />
              <div>
                <div className="text-xs font-semibold text-[#8B2635]">{t('manage:reauthNewHold')}</div>
                <div data-testid="reauth-new" className="font-mono text-2xl font-bold text-[#8B2635]">
                  ${reauth.newDepositAmountUsd} USD
                </div>
              </div>
            </div>
            <p className="text-sm leading-relaxed text-stone-800">
              {t('manage:reauthReleaseNotice', {
                current: reauth.currentAuthorizedTotalUsd,
                amount: reauth.newDepositAmountUsd,
              })}
            </p>
          </div>
        )}
        <ul className="-mt-2 space-y-0.5 text-xs text-stone-500">
          {!retry && <li>{t('manage:reauthBankNote')}</li>}
          <li>{t('manage:reauthTimeNote')}</li>
        </ul>
      </Step4Deposit>
    </Modal>
  );
}
