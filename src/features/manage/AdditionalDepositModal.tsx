import { ShieldCheck } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { authorizeAdditionalDeposit, type ManageDetail, type ReauthorizationData } from '../../api/queries';
import { Modal } from '../../components/ui/Modal';
import { remainingMs, Step4DepositPayPal, type PendingDepositData } from '../booking/Step4DepositPayPal';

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

/** Stored re-authorization for this manage token while its 15-minute TTL is running; clears stale entries. */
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

/** Inline PayPal re-authorization for a 9+ self-modify (booking-spec.md 4.2, reservation-api.md 4.6–4.7). */
export function AdditionalDepositModal({
  pending,
  detail,
  branchName,
  onAuthorized,
  onExpired,
  onClose,
  onAuthorizeError,
}: AdditionalDepositModalProps) {
  const { t } = useTranslation(['manage', 'common']);
  const titleId = useId();
  const { reauth } = pending;
  const changes = reauth.pendingChanges;
  const payment: PendingDepositData = {
    reservationCode: reauth.reservationCode,
    branchSlug: detail.branch.slug,
    depositAmountUsd: reauth.newDepositAmountUsd,
    paymentExpiresAt: reauth.paymentExpiresAt,
    orderId: reauth.paypal.orderId,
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
      <Step4DepositPayPal
        pending={payment}
        modalTitleId={titleId}
        authorize={(orderId, key) => authorizeAdditionalDeposit(pending.token, orderId, key)}
        onAuthorizeError={onAuthorizeError}
        onAuthorized={onAuthorized}
        onExpired={onExpired}
        onBack={onClose}
      >
        <p
          role="note"
          data-testid="reauth-safety-banner"
          className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-medium leading-relaxed text-emerald-900"
        >
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{t('manage:reauthSafetyBanner')}</span>
        </p>
        <div data-testid="reauth-summary" className="space-y-1.5 rounded-xl border border-stone-200 p-4 text-sm">
          <p className="font-semibold text-stone-900">{t(`manage:reauthReason.${reauth.reauthorizationReason}`)}</p>
          <p className="text-xs text-stone-600" translate="no">
            {changes.reservedDate} · {changes.slotTime} KST · {t('common:guestCount', { count: changes.pax })}
          </p>
          <div className="flex justify-between gap-4 pt-1">
            <span className="text-stone-600">{t('manage:reauthCurrentHold')}</span>
            <span data-testid="reauth-current" className="font-mono font-semibold text-stone-800">
              ${reauth.currentAuthorizedTotalUsd} USD
            </span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-stone-600">{t('manage:reauthNewHold')}</span>
            <span data-testid="reauth-new" className="font-mono font-bold text-[#8B2635]">
              ${reauth.newDepositAmountUsd} USD
            </span>
          </div>
          <p className="pt-1 text-xs leading-relaxed text-stone-600">{t('manage:reauthReplaceNotice')}</p>
        </div>
      </Step4DepositPayPal>
    </Modal>
  );
}
