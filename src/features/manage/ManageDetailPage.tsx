import { CalendarX, ExternalLink, Mail, MapPin, Pencil, XCircle } from 'lucide-react';
import { primaryBtn, StatusPage } from '../../components/StatusPage';
import { useEffect, useId, useState, type ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError } from '../../api/client';
import { retryWhileInProgress } from '../../api/idempotency';
import {
  cancelManageReservation,
  type CancelManageData,
  patchManageReservation,
  useAvailability,
  useDepositPolicy,
  useManageDetail,
  type ManageDetail,
} from '../../api/queries';
import { useBookingSession } from '../../api/useBookingSession';
import { Modal } from '../../components/ui/Modal';
import { TurnstileBox } from '../../components/ui/TurnstileBox';
import { calcDepositUsd, CONTACT_EMAIL, cutoffTextVars, MAX_PUBLIC_PAX, needsDateReauth } from '../../utils/policy';
import {
  AdditionalDepositModal,
  clearPendingReauth,
  loadPendingReauth,
  savePendingReauth,
  type PendingReauth,
} from './AdditionalDepositModal';
import { suggestEmailCorrection } from '../../utils/emailTypo';
import { addDaysYmd, calcDaysUntilVisit, formatDateLabel, formatKstDateTime, formatTime12, getTodayKst } from '../../utils/kst';

const STATUS_BADGE: Record<string, string> = {
  CONFIRMED: 'bg-emerald-100 text-emerald-900',
  PENDING_PAYMENT: 'bg-amber-100 text-amber-900',
  CANCELLED: 'bg-stone-200 text-stone-700',
  NO_SHOW: 'bg-red-100 text-red-900',
  EXPIRED: 'bg-orange-100 text-orange-900',
};

// booking-spec.md 4.1 deposit status badges (API depositStatus 1:1).
const DEPOSIT_BADGE: Record<string, string> = {
  PENDING: 'bg-amber-100 text-amber-900',
  AUTHORIZED: 'bg-orange-100 text-orange-900',
  VOIDED: 'bg-stone-200 text-stone-700',
  CAPTURED: 'bg-red-100 text-red-900',
  PARTIALLY_REFUNDED: 'bg-sky-100 text-sky-900',
  REFUNDED: 'bg-blue-100 text-blue-900',
  EXPIRED: 'bg-amber-100 text-amber-900',
  CAPTURE_DECLINED: 'bg-stone-200 text-stone-700',
  TRANSFERRED: 'bg-stone-200 text-stone-700',
  CARD_SAVED: 'bg-stone-200 text-stone-700',
  AUTH_FAILED: 'bg-red-100 text-red-900',
  DEPOSIT_PENDING: 'bg-red-100 text-red-900',
};

const contactMailLink = <a href={`mailto:${CONTACT_EMAIL}`} className="font-semibold underline" translate="no" />;

export function ManageDetailPage() {
  const { token } = useParams();
  const navigate = useNavigate();
  const { t, i18n } = useTranslation(['manage', 'booking', 'errors', 'common']);
  const days = t('common:days', { returnObjects: true }) as string[];
  const query = useManageDetail(token);
  const depositTiers = useDepositPolicy();

  const [showModify, setShowModify] = useState(false);
  const [modDate, setModDate] = useState('');
  const [modSlot, setModSlot] = useState('');
  const [modDateOutOfRange, setModDateOutOfRange] = useState(false);
  const [modPax, setModPax] = useState(2);
  const [modNotes, setModNotes] = useState('');
  const [modSaving, setModSaving] = useState(false);
  const [actionBanner, setActionBanner] = useState<{ type: 'ok' | 'err' | 'info'; text: ReactNode } | null>(null);
  // Deposit re-authorization (booking-spec.md 4.2): restored from sessionStorage after a refresh / 3DS redirect.
  const [pendingReauth, setPendingReauth] = useState<PendingReauth | null>(() =>
    token ? loadPendingReauth(token) : null,
  );
  const [reauthDone, setReauthDone] = useState(false);

  const [showEmailModal, setShowEmailModal] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [emailSaving, setEmailSaving] = useState(false);

  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelSaving, setCancelSaving] = useState(false);
  const [cancelIdemKey, setCancelIdemKey] = useState(() => crypto.randomUUID());
  const [cancelAck, setCancelAck] = useState(false);
  const [cancelResult, setCancelResult] = useState<CancelManageData | null>(null);
  const emailTitleId = useId();
  const cancelTitleId = useId();
  const changeConfirmTitleId = useId();
  const [showChangeConfirm, setShowChangeConfirm] = useState(false);

  // Slot lookup needs a booking session from a real Turnstile token (booking-spec.md Step 2 "0)").
  const session = useBookingSession(showModify);

  const detail = query.data;
  const todayKst = getTodayKst();
  const maxDateKst = detail ? addDaysYmd(todayKst, detail.branch.maxAdvanceDays) : todayKst;
  // The booking's own date stays selectable even if the window was shortened after it was made (same-date changes).
  const pickerMaxKst = detail && detail.reservedDate > maxDateKst ? detail.reservedDate : maxDateKst;

  const availQuery = useAvailability(
    detail?.branch.slug ?? null,
    modDate,
    modPax,
    Boolean(showModify && detail && modDate && session.ready),
    session.ensure,
    token,
  );

  const fillModifyForm = (source: ManageDetail) => {
    setModDate(source.reservedDate);
    setModDateOutOfRange(false);
    setModSlot(source.slotTime);
    setModPax(source.pax);
    setModNotes(source.notes ?? '');
  };

  const openModify = () => {
    if (!detail) return;
    fillModifyForm(detail);
    setActionBanner(null);
    setShowModify(true);
  };

  // Drop a selected slot that is not bookable for the current date/pax (ignore stale placeholder data).
  const slotList = availQuery.isPlaceholderData ? null : availQuery.data?.slots;
  useEffect(() => {
    if (!detail || !slotList || !modSlot) return;
    const keepsOwnSlot = modDate === detail.reservedDate && modSlot === detail.slotTime;
    const match = slotList.find((s) => s.slotTime === modSlot);
    if (!keepsOwnSlot && match?.status !== 'AVAILABLE') setModSlot('');
  }, [slotList, modSlot, modDate, detail]);

  const openReauth = (result: PendingReauth['reauth'] & { clockOffsetMs: number }) => {
    const next = { token: token!, reauth: result, clockOffsetMs: result.clockOffsetMs };
    savePendingReauth(next);
    setPendingReauth(next);
  };

  // AUTH_FAILED / DEPOSIT_PENDING: a PATCH with only the version opens a new checkout (reason DEPOSIT_RETRY).
  // Staff pax request: the same PATCH with the requested pax opens the PAX_INCREASE checkout.
  const handleDepositRetry = async (pax?: number) => {
    if (!token || !detail) return;
    setModSaving(true);
    setActionBanner(null);
    try {
      const result = await patchManageReservation(token, pax ? { version: detail.version, pax } : { version: detail.version });
      if (result.requiresAdditionalDeposit) openReauth(result);
      else await query.refetch();
    } catch (err) {
      void query.refetch();
      setActionBanner({
        type: 'err',
        text: err instanceof ApiError ? t(`errors:${err.code}`, { defaultValue: err.message }) : t('errors:INTERNAL_ERROR'),
      });
    } finally {
      setModSaving(false);
    }
  };

  const handleSaveModify = async () => {
    if (!token || !detail) return;
    setModSaving(true);
    setActionBanner(null);
    try {
      const result = await patchManageReservation(token, {
        version: detail.version,
        reservedDate: modDate,
        slotTime: modSlot,
        pax: modPax,
        notes: modNotes.trim() ? modNotes.trim() : null,
      });
      if (result.requiresAdditionalDeposit) {
        openReauth(result);
        return;
      }
      setShowModify(false);
      await query.refetch();
      setActionBanner({ type: 'ok', text: t('manage:modifySuccess') });
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === 'VERSION_CONFLICT' || err.code === 'CONFLICT') {
          const latest = await query.refetch();
          if (latest.data) fillModifyForm(latest.data);
        } else if (err.code === 'SLOT_FULL' || err.code === 'BRANCH_CLOSED') {
          void availQuery.refetch();
        } else if (err.code === 'CUTOFF_EXCEEDED' || err.code === 'RESERVATION_NOT_MODIFIABLE') {
          setShowModify(false);
          void query.refetch();
        } else if (err.code === 'MODIFY_RESTRICTED_PENALTY_WINDOW') {
          // Same guidance + contact link as the date-lock banner (booking-spec.md 4.2).
          setModDate(detail.reservedDate);
          setModSlot(detail.slotTime);
          void query.refetch();
          setActionBanner({
            type: 'err',
            text: (
              <>
                <strong>{t('manage:dateLockedTitle')}</strong> <Trans i18nKey="manage:dateLockedBanner" components={{ mail: contactMailLink }} />
              </>
            ),
          });
          return;
        } else if (err.code === 'LEGACY_CHANGE_CONTACT_STORE' || err.code === 'DEPOSIT_CHANGE_CONTACT_STORE' || err.code === 'DEPOSIT_REQUEST_TOO_LATE') {
          // Old-website booking, or a new deposit hold too far ahead of the visit: the change is by email only; put the form back (booking-spec.md 4.2).
          setModDate(detail.reservedDate);
          setModSlot(detail.slotTime);
          setModPax(detail.pax);
          void query.refetch();
        }
        setActionBanner({
          type: 'err',
          text: t(`errors:${err.code}`, { defaultValue: err.message }),
        });
      } else {
        setActionBanner({ type: 'err', text: t('errors:INTERNAL_ERROR') });
      }
    } finally {
      setModSaving(false);
      setShowChangeConfirm(false);
    }
  };

  // After a refused hold nothing is held: the banners say the hold is still missing (keys reauthRetry*).
  const retryKey = pendingReauth?.reauth.reauthorizationReason === 'DEPOSIT_RETRY' ? 'Retry' : '';

  const closeReauth = (banner: { type: 'ok' | 'err' | 'info'; text: ReactNode }) => {
    clearPendingReauth();
    setPendingReauth(null);
    setActionBanner(banner);
  };

  const handleReauthorized = async () => {
    // After a refused hold nothing was held, so there is no old hold to mention.
    setReauthDone(pendingReauth?.reauth.reauthorizationReason !== 'DEPOSIT_RETRY');
    closeReauth({ type: 'ok', text: t('manage:reauthSuccess') });
    setShowModify(false);
    await query.refetch();
  };

  // Errors that end this re-authorization; the rest stay inline in the modal (booking-spec.md 4.2 / 6.4).
  const handleReauthError = (err: unknown): boolean => {
    if (!(err instanceof ApiError)) return false;
    const text = t(`errors:${err.code}`, { defaultValue: err.message });
    if (err.code === 'VERSION_CONFLICT') {
      closeReauth({ type: 'err', text });
      void query.refetch().then((latest) => latest.data && fillModifyForm(latest.data));
      return true;
    }
    if (err.code === 'SLOT_FULL') {
      closeReauth({ type: 'err', text: `${text} ${t(`manage:reauth${retryKey}KeptNotice`)}` });
      setModSlot('');
      void availQuery.refetch();
      return true;
    }
    if (err.code === 'PAYMENT_AUTHORIZATION_FAILED') {
      // The order is marked FAILED; saving again creates a new one.
      closeReauth({ type: 'err', text: `${text} ${t(`manage:reauth${retryKey}KeptNotice`)}` });
      return true;
    }
    if (err.code === 'CUTOFF_EXCEEDED' || err.code === 'INVALID_MANAGE_TOKEN' || err.code === 'NOT_FOUND') {
      closeReauth({ type: 'err', text });
      setShowModify(false);
      void query.refetch();
      return true;
    }
    return false;
  };

  const handleSaveEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !detail) return;
    setEmailSaving(true);
    setActionBanner(null);
    try {
      const updated = await patchManageReservation(token, {
        version: detail.version,
        guestEmail: newEmail.trim().toLowerCase(),
      });
      setShowEmailModal(false);
      if ('manageToken' in updated && updated.manageToken) {
        navigate(`/r/${updated.manageToken}`, { replace: true });
      } else {
        await query.refetch();
      }
      setActionBanner({ type: 'ok', text: t('manage:emailEditSuccess') });
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? t(`errors:${err.code}`, { defaultValue: err.message })
          : t('errors:INTERNAL_ERROR');
      setActionBanner({ type: 'err', text: msg });
    } finally {
      setEmailSaving(false);
    }
  };

  const openCancel = () => {
    // New key per modal open; retries inside the modal reuse it (booking-spec.md 4.3).
    setCancelIdemKey(crypto.randomUUID());
    setCancelAck(false);
    setShowCancelModal(true);
    // Penalty tier can change at KST midnight: show the latest cancellationPreview (booking-spec.md 4.3).
    void query.refetch();
  };

  const handleConfirmCancel = async () => {
    if (!token) return;
    setCancelSaving(true);
    setActionBanner(null);
    try {
      const result = await retryWhileInProgress(() =>
        cancelManageReservation(token, cancelIdemKey, cancelReason.trim() || undefined),
      );
      setCancelResult(result);
      setShowCancelModal(false);
      await query.refetch();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === 'IDEMPOTENCY_MISMATCH') {
          setCancelIdemKey(crypto.randomUUID());
          void query.refetch();
        } else if (
          err.code === 'ALREADY_CANCELLED' ||
          err.code === 'CUTOFF_EXCEEDED' ||
          err.code === 'RESERVATION_NOT_CANCELLABLE'
        ) {
          setShowCancelModal(false);
          void query.refetch();
        }
      }
      const msg =
        err instanceof ApiError
          ? t(`errors:${err.code}`, { defaultValue: err.message })
          : t('errors:INTERNAL_ERROR');
      setActionBanner({ type: 'err', text: msg });
    } finally {
      setCancelSaving(false);
    }
  };

  if (query.isLoading) {
    return (
      <main className="mx-auto max-w-xl px-4 py-12 text-center text-sm text-stone-500">
        {t('common:loading')}
      </main>
    );
  }

  // Only 404 means the link is invalid; network / 5xx / 429 are retryable (booking-spec.md 6.4).
  if (query.error && !(query.error instanceof ApiError && query.error.status === 404)) {
    const err = query.error;
    return (
      <StatusPage
        kind="error"
        title={t('manage:detailTitle')}
        body={
          <span data-testid="manage-load-error">
            {err instanceof ApiError && err.code === 'RATE_LIMITED' ? t('errors:RATE_LIMITED') : t('manage:loadErrorBody')}
          </span>
        }
        actions={
          <button type="button" onClick={() => void query.refetch()} disabled={query.isFetching} className={primaryBtn}>
            {query.isFetching ? t('common:loading') : t('common:retry')}
          </button>
        }
      />
    );
  }

  if (query.error || !detail) {
    return (
      <StatusPage
        kind="notFound"
        title={t('manage:detailTitle')}
        body={<span data-testid="manage-invalid-link">{t('errors:INVALID_MANAGE_TOKEN')}</span>}
        actions={
          <Link to="/manage/find" className={primaryBtn}>
            {t('manage:findTitle')}
          </Link>
        }
      />
    );
  }

  const branchName = detail.branch.nameI18n.en;
  const emailSuggestion = suggestEmailCorrection(newEmail);
  // CLOSED slots stay hidden (booking-spec.md Step 2 slot table); BREAK_TIME / FULL are shown disabled.
  const isOwnSlot = (slotTime: string) => modDate === detail.reservedDate && slotTime === detail.slotTime;
  const modifySlots = (availQuery.data?.slots ?? []).filter((s) => s.status !== 'CLOSED' || isOwnSlot(s.slotTime));
  const hasSelectableSlot = modifySlots.some((s) => s.status === 'AVAILABLE' || isOwnSlot(s.slotTime));
  const mailLink = contactMailLink;
  const holdActive = detail.depositStatus === 'AUTHORIZED';
  // D-2 00:00 KST onward: date changes are locked for deposit reservations (booking-spec.md 4.2).
  const dateLocked = holdActive && calcDaysUntilVisit(detail.reservedDate) <= 2;
  const preview = detail.cancellationPreview;
  const penaltyNow = (preview?.penaltyAmountUsd ?? 0) > 0;
  const capturedUsd = detail.payments.reduce((sum, p) => sum + (p.capturedAmountUsd ?? 0), 0);
  const holdRetained = holdActive && calcDepositUsd(detail.pax, depositTiers) < detail.totalAuthorizedAmountUsd;
  // From 2h before the (new) visit no pax change may raise the deposit: no time left to pay it (server: DEPOSIT_REQUEST_TOO_LATE).
  // Like the server, compare with the deposit held (hold or saved card) or owed, not the current pax's tier:
  // a 6-guest NA booking from before the small-group tier owes $0, so 7 guests ($50) is a new deposit.
  const heldOrOwedUsd = detail.totalAuthorizedAmountUsd || (detail.depositHoldAmountUsd ?? detail.depositAmountUsd);
  const within2h = Date.parse(`${modDate}T${(modSlot || detail.slotTime).slice(0, 5)}:00+09:00`) - Date.now() < 2 * 3_600_000;
  // Only an increase can need a deposit; fewer guests are always allowed. The field caps at the highest allowed pax, and
  // since configurable tiers can leave gaps (a higher pax with no or a smaller deposit), pax below that cap is checked too.
  const paxTooLate = (p: number) => within2h && p > detail.pax && calcDepositUsd(p, depositTiers) > heldOrOwedUsd;
  const fullPaxMax = Math.min(detail.branch.maxPax, MAX_PUBLIC_PAX);
  let paxMax = fullPaxMax;
  while (paxMax > detail.pax && paxTooLate(paxMax)) paxMax--;
  const depositTooLate = paxMax < fullPaxMax || paxTooLate(modPax);
  // Pre-save notices for a new card hold (booking-spec.md 4.2): pax tier increase and date past the hold expiry.
  const paxReauthUsd =
    // CARD_SAVED: nothing is held yet, a pax increase is applied without a new checkout.
    detail.depositStatus !== 'CARD_SAVED' && modPax > detail.pax && calcDepositUsd(modPax, depositTiers) > (holdActive ? detail.totalAuthorizedAmountUsd : 0)
      ? calcDepositUsd(modPax, depositTiers)
      : 0;
  const dateReauth = holdActive && modDate !== detail.reservedDate && needsDateReauth(modDate, detail.depositExpiresAt);
  // Right after a re-authorization the old hold is still being voided (VOID_PENDING) and may show on the card.
  const when = (date: string, slot: string) => `${formatDateLabel(date, i18n.language)} · ${formatTime12(slot)}`;
  // Only the fields the guest changed, old -> new, like the change mail (booking-spec.md 4.2).
  const changeRows = [
    { key: 'datetime', label: t('manage:changeConfirmDateTime'), before: when(detail.reservedDate, detail.slotTime), after: modSlot ? when(modDate, modSlot) : '' },
    { key: 'pax', label: t('booking:guestsLabel'), before: String(detail.pax), after: String(modPax) },
    { key: 'notes', label: t('manage:changeConfirmNotes'), before: detail.notes ?? '', after: modNotes.trim() },
  ].filter((r) => r.before !== r.after);
  const twoHolds = reauthDone || detail.payments.some((p) => p.status === 'VOID_PENDING');
  const branchMailHref = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(
    t('manage:branchChangeMailSubject', { code: detail.reservationCode }),
  )}`;
  // Same notice for every reservation; inside the penalty window it adds the no-penalty email route.
  const branchHint = (
    <div
      role="note"
      data-testid="branch-hint"
      className="flex gap-2.5 rounded-xl border border-sky-200 bg-sky-50 p-3.5 text-sm text-sky-950"
    >
      <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" aria-hidden="true" />
      <div className="space-y-1">
        <p className="font-semibold">{t('manage:changeBranchTitle')}</p>
        <p>{t('manage:changeBranchHint')}</p>
        {penaltyNow && (
          <p data-testid="branch-penalty-hint" className="font-medium text-red-800">
            <Trans
              i18nKey="manage:changeBranchPenaltyHint"
              components={{ mail: <a href={branchMailHref} className="font-semibold underline" translate="no" /> }}
            />
          </p>
        )}
      </div>
    </div>
  );

  return (
    <main className="mx-auto max-w-xl space-y-5 px-4 py-8">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-stone-900">{t('manage:detailTitle')}</h1>
          <p className="font-mono text-sm font-bold text-[#8B2635]" data-testid="manage-code" translate="no">
            {detail.reservationCode}
          </p>
        </div>
        <span
          data-testid="manage-status"
          className={`rounded-full px-3 py-1 text-xs font-bold ${STATUS_BADGE[detail.status] ?? 'bg-stone-200 text-stone-700'}`}
        >
          {t(`manage:statusLabels.${detail.status}`)}
        </span>
      </div>

      {actionBanner && (
        <div
          role={actionBanner.type === 'err' ? 'alert' : 'status'}
          data-testid="action-banner"
          className={`rounded-xl border px-4 py-3 text-sm ${
            actionBanner.type === 'err'
              ? 'border-red-200 bg-red-50 text-red-800'
              : actionBanner.type === 'info'
                ? 'border-amber-200 bg-amber-50 text-amber-950'
                : 'border-emerald-200 bg-emerald-50 text-emerald-900'
          }`}
        >
          {actionBanner.text}
        </div>
      )}

      {detail.transferredTo && (
        <div
          data-testid="moved-notice"
          className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950"
        >
          <p>
            {t('manage:movedNotice', {
              branch: detail.transferredTo.branchNameI18n.en,
            })}
          </p>
          <Link
            to="/manage/find"
            className="inline-flex min-h-11 items-center rounded-xl bg-[#8B2635] px-4 py-2 text-sm font-semibold text-white hover:bg-[#711E2A]"
          >
            {t('manage:findTitle')}
          </Link>
        </div>
      )}

      {detail.status === 'CANCELLED' && !detail.transferredTo && (
        <div className="rounded-xl border border-stone-200 bg-stone-100 p-4 text-sm font-medium text-stone-700">
          {t('manage:cancelledBanner')}
        </div>
      )}

      {cancelResult && cancelResult.depositStatus !== 'NA' && (
        <section
          data-testid="cancel-deposit-summary"
          role="status"
          className="space-y-1.5 rounded-xl border border-stone-200 bg-white p-4 text-sm"
        >
          <h2 className="font-bold text-stone-900">{t('manage:cancelSummaryTitle')}</h2>
          <div className="flex justify-between gap-4">
            <span className="text-stone-600">{t('manage:cancelSummaryCharged', { rate: cancelResult.penaltyRate })}</span>
            <span data-testid="cancel-charged" className="font-mono font-semibold text-red-800">
              ${cancelResult.capturedAmountUsd} USD
            </span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-stone-600">{t('manage:cancelSummaryReleased')}</span>
            <span data-testid="cancel-released" className="font-mono font-semibold text-stone-800">
              ${cancelResult.releasedAmountUsd} USD
            </span>
          </div>
          {cancelResult.depositProcessing === 'RETRYING' ? (
            // Cancellation is final; the void/capture is retried by the server outbox.
            <p data-testid="cancel-retrying" className="rounded-lg bg-amber-50 p-2.5 text-xs leading-relaxed text-amber-950">
              {t('manage:cancelRetryingNotice')}
            </p>
          ) : cancelResult.depositStatus === 'CAPTURE_DECLINED' ? (
            <p className="pt-1 text-xs leading-relaxed text-stone-600">{t('manage:cancelDeclinedNotice')}</p>
          ) : (
            cancelResult.releasedAmountUsd > 0 && (
              <p data-testid="cancel-release-notice" className="pt-1 text-xs leading-relaxed text-stone-600">
                {cancelResult.capturedAmountUsd > 0
                  ? t('manage:depositPartialReleaseNotice', {
                      charged: cancelResult.capturedAmountUsd,
                      released: cancelResult.releasedAmountUsd,
                    })
                  : t('manage:depositVoidedNotice')}
              </p>
            )
          )}
        </section>
      )}

      <div className="space-y-3 rounded-2xl border border-[#E7E2DA] bg-white p-5 text-sm shadow-xs">
        <div className="flex justify-between gap-4 border-b border-stone-100 pb-2.5">
          <span className="text-stone-500">{t('booking:step1Title')}</span>
          <span className="text-right font-semibold text-stone-900" translate="no">
            {branchName}
          </span>
        </div>
        <div className="flex justify-between gap-4 border-b border-stone-100 pb-2.5">
          <span className="text-stone-500">{t('booking:dateLabel')}</span>
          <span className="font-semibold text-stone-900" data-testid="manage-datetime" translate="no">
            {formatDateLabel(detail.reservedDate, i18n.language)} · {formatTime12(detail.slotTime)}
          </span>
        </div>
        <div className="flex justify-between gap-4 border-b border-stone-100 pb-2.5">
          <span className="text-stone-500">{t('booking:guestsLabel')}</span>
          <span className="font-semibold text-stone-900" data-testid="manage-pax">
            {detail.pax}
          </span>
        </div>
        <div className="flex justify-between gap-4 border-b border-stone-100 pb-2.5">
          <span className="text-stone-500">{t('booking:guestNameLabel')}</span>
          <span className="font-semibold text-stone-900">{detail.guestName}</span>
        </div>
        <div className="flex justify-between gap-4 border-b border-stone-100 pb-2.5">
          <span className="text-stone-500">{t('booking:guestEmailLabel')}</span>
          <span className="font-semibold text-stone-900" data-testid="manage-email">
            {detail.guestEmail}
          </span>
        </div>
        <div className="flex justify-between gap-4 border-b border-stone-100 pb-2.5">
          <span className="text-stone-500">{t('booking:guestPhoneLabel')}</span>
          <span className="font-semibold text-stone-900" translate="no">
            {detail.guestPhone}
          </span>
        </div>
        {detail.notes && (
          <div className="flex justify-between gap-4">
            <span className="text-stone-500">{t('booking:notesLabel')}</span>
            <span className="text-right text-stone-800">{detail.notes}</span>
          </div>
        )}
        {detail.branch.googleMapLink && (
          <div className="pt-2">
            <a
              href={detail.branch.googleMapLink}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#8B2635] underline"
            >
              {t('booking:viewOnMaps')}
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        )}
        {/* The promotion the guest booked with (kept on the reservation); English in every language, like the mails. */}
        {detail.promoText && detail.status === 'CONFIRMED' && (
          <div className="border-t border-stone-100 pt-3">
            <p className="flex items-start gap-2 text-base font-semibold text-[#B03A0A]">
              <span data-testid="manage-promo-badge" className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-transparent bg-[var(--badge-promo-bg)] px-2.5 py-1 text-sm font-semibold leading-5 text-[var(--badge-promo-text)]">
                <span aria-hidden="true" className="leading-none">🎁</span>
                {t('booking:promoBadge')}
              </span>
              <span data-testid="manage-promo" translate="no" className="min-w-0 py-[3px] leading-6">
                {detail.promoText}
              </span>
            </p>
          </div>
        )}
      </div>

      {/* Staff raised the party into a higher deposit tier: the new pax applies once the guest pays by the deadline (booking-spec.md 4.2). */}
      {detail.status === 'CONFIRMED' && detail.staffPaxRequest && (
        <div
          role="alert"
          data-testid="staff-pax-request"
          className="space-y-3 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-900"
        >
          <p>
            {/* Unpaid deposit (pending / refused hold): unpaid by the deadline cancels the whole reservation (booking-policy.md 4.6). */}
            {t(detail.depositStatus === 'DEPOSIT_PENDING' || detail.depositStatus === 'AUTH_FAILED' ? 'manage:staffPaxRequestAlertOwed' : 'manage:staffPaxRequestAlert', {
              pax: detail.staffPaxRequest.pax,
              amount: `$${detail.staffPaxRequest.newDepositAmountUsd} USD`,
              deadline: formatKstDateTime(detail.staffPaxRequest.expiresAt, i18n.language),
              current: detail.pax,
            })}
          </p>
          <button
            type="button"
            data-testid="staff-pax-pay-btn"
            disabled={modSaving}
            onClick={() => void handleDepositRetry(detail.staffPaxRequest!.pax)}
            className="min-h-11 w-full rounded-xl bg-[#8B2635] px-4 py-2 text-sm font-semibold text-white hover:bg-[#711E2A] disabled:bg-stone-300"
          >
            {modSaving ? t('common:loading') : t('manage:depositPayButton')}
          </button>
        </div>
      )}

      {detail.depositStatus !== 'NA' && (
        <section
          data-testid="deposit-section"
          aria-labelledby="deposit-section-title"
          className="space-y-2.5 rounded-2xl border border-amber-200 bg-amber-50/60 p-5 text-sm"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 id="deposit-section-title" className="text-sm font-bold text-stone-900">
              {t('manage:depositTitle')}
            </h2>
            <span
              data-testid="deposit-status"
              className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${DEPOSIT_BADGE[detail.depositStatus] ?? 'bg-stone-200 text-stone-700'}`}
            >
              {t(`manage:depositStatusLabels.${detail.depositStatus}`)}
            </span>
          </div>
          {holdActive && (
            <div className="flex justify-between gap-4">
              <span className="text-stone-600">{t('manage:depositAuthorizedTotal')}</span>
              <span data-testid="deposit-total" className="font-mono font-bold text-[#8B2635]">
                ${detail.totalAuthorizedAmountUsd} USD
              </span>
            </div>
          )}
          {detail.depositStatus === 'CARD_SAVED' && (
            <>
              <div className="flex justify-between gap-4">
                <span className="text-stone-600">{t('manage:depositScheduledHold')}</span>
                <span data-testid="deposit-scheduled" className="font-mono font-bold text-stone-900">
                  ${detail.depositHoldAmountUsd} USD
                </span>
              </div>
              {detail.depositHoldAt && (
                <div className="flex justify-between gap-4 text-xs">
                  <span className="text-stone-600">{t('manage:depositHoldAt')}</span>
                  <span data-testid="deposit-hold-at" className="font-semibold text-stone-800">
                    {formatKstDateTime(detail.depositHoldAt, i18n.language)}
                  </span>
                </div>
              )}
              <p className="text-xs leading-relaxed text-stone-700">{t('manage:depositCardSavedNotice')}</p>
            </>
          )}
          {/* Deposit pending past its online deadline: the guest contacts the restaurant (API sends no deadline). */}
          {detail.depositStatus === 'DEPOSIT_PENDING' && detail.status === 'CONFIRMED' && !detail.depositRetryDeadline && (
            <p role="alert" data-testid="deposit-pending-contact" className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-900">
              <Trans i18nKey="manage:depositPendingContact" components={{ mail: contactMailLink }} />
            </p>
          )}
          {/* While staff's party-size request is open only its amount is payable (the API refuses the old one). */}
          {(detail.depositStatus === 'AUTH_FAILED' || (detail.depositStatus === 'DEPOSIT_PENDING' && detail.depositRetryDeadline)) &&
            detail.status === 'CONFIRMED' && detail.canModify && !detail.staffPaxRequest && (
            <div
              role="alert"
              data-testid={detail.depositStatus === 'DEPOSIT_PENDING' ? 'deposit-pending' : 'deposit-auth-failed'}
              className="space-y-3 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-900"
            >
              <p>
                {t(detail.depositStatus === 'DEPOSIT_PENDING' ? 'manage:depositPendingAlert' : 'manage:depositAuthFailedAlert', {
                  // The deadline is 00:00; shown as 11:59 PM of the day before so the date reads as the last day.
                  date: detail.depositRetryDeadline
                    ? formatKstDateTime(new Date(Date.parse(detail.depositRetryDeadline) - 60_000).toISOString(), i18n.language)
                    : '',
                })}
              </p>
              <button
                type="button"
                data-testid="deposit-retry-btn"
                disabled={modSaving}
                onClick={() => void handleDepositRetry()}
                className="min-h-11 w-full rounded-xl bg-[#8B2635] px-4 py-2 text-sm font-semibold text-white hover:bg-[#711E2A] disabled:bg-stone-300"
              >
                {modSaving
                  ? t('common:loading')
                  : t(detail.depositStatus === 'DEPOSIT_PENDING' ? 'manage:depositPayButton' : 'manage:depositRetryButton')}
              </button>
            </div>
          )}
          {detail.depositExpiresAt && holdActive && (
            <div className="flex justify-between gap-4 text-xs">
              <span className="text-stone-600">{t('manage:depositExpiresAt')}</span>
              <span className="font-semibold text-stone-800">
                {formatKstDateTime(detail.depositExpiresAt, i18n.language)}
              </span>
            </div>
          )}
          {capturedUsd > 0 && (
            <div className="flex justify-between gap-4 text-xs">
              <span className="text-stone-600">{t('manage:depositCaptured')}</span>
              <span className="font-mono font-semibold text-red-800">${capturedUsd} USD</span>
            </div>
          )}
          {holdActive && detail.status === 'CONFIRMED' && (
            <p className="text-xs leading-relaxed text-stone-700">{t('manage:depositReleaseNotice')}</p>
          )}
          {detail.depositStatus === 'VOIDED' && (
            <p className="text-xs leading-relaxed text-stone-700">{t('manage:depositVoidedNotice')}</p>
          )}
          {twoHolds && (
            <p data-testid="two-holds-notice" className="text-xs leading-relaxed text-stone-700">
              {t('manage:twoHoldsNotice')}
            </p>
          )}
          {holdRetained && (
            <p data-testid="deposit-retained" className="text-xs leading-relaxed text-stone-700">
              {t('manage:depositRetainedNotice', { amount: detail.totalAuthorizedAmountUsd })}
            </p>
          )}
        </section>
      )}

      {detail.status === 'CONFIRMED' && (
        <>
          <div className="space-y-1 rounded-xl border border-stone-200 bg-stone-50 p-3.5 text-xs text-stone-600">
            <p>{t('manage:modifyCutoffNotice', { time: formatKstDateTime(detail.modifyCutoffAt, i18n.language) })}</p>
            <p>{t('manage:cancelCutoffNotice', { time: formatKstDateTime(detail.cancelCutoffAt, i18n.language) })}</p>
          </div>
          {branchHint}

          <div className="flex flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              onClick={openModify}
              disabled={!detail.canModify}
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#8B2635] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#711E2A] disabled:cursor-not-allowed disabled:bg-stone-300"
            >
              <Pencil className="h-4 w-4" />
              {t('manage:modifyButton')}
            </button>
            <button
              type="button"
              onClick={() => {
                setNewEmail(detail.guestEmail);
                setShowEmailModal(true);
              }}
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-800 hover:bg-stone-50"
            >
              <Mail className="h-4 w-4" />
              {t('manage:editEmailButton')}
            </button>
            <button
              type="button"
              onClick={openCancel}
              disabled={!detail.canCancel}
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-100 disabled:cursor-not-allowed disabled:border-stone-200 disabled:bg-stone-100 disabled:text-stone-400"
            >
              <XCircle className="h-4 w-4" />
              {t('manage:cancelButton')}
            </button>
          </div>

          {!detail.canCancel ? (
            <p role="status" data-testid="cutoff-notice" className="text-xs font-medium text-stone-700">
              <Trans i18nKey="manage:cancelCutoffPassed" components={{ mail: mailLink }} />
            </p>
          ) : (
            !detail.canModify && (
              <p role="status" data-testid="cutoff-notice" className="text-xs font-medium text-stone-700">
                {t('manage:modifyCutoffPassed', cutoffTextVars(t, detail.branch))}
              </p>
            )
          )}
        </>
      )}

      {showModify && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            // Confirm the changes in a dialog first; with nothing changed the save goes straight through as before.
            if (changeRows.length > 0) setShowChangeConfirm(true);
            else void handleSaveModify();
          }}
          className="space-y-4 rounded-2xl border border-[#8B2635]/30 bg-white p-5 shadow-sm"
        >
          <h2 className="text-base font-bold text-stone-900">{t('manage:modifyButton')}</h2>
          {!session.ready && <TurnstileBox onToken={session.onToken} resetSignal={session.resetSignal} />}
          {session.error != null && (
            <div
              role="alert"
              className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
            >
              <span>
                {session.error instanceof ApiError
                  ? t(`errors:${session.error.code}`, { defaultValue: t('errors:TURNSTILE_FAILED') })
                  : t('errors:TURNSTILE_FAILED')}
              </span>
              <button
                type="button"
                onClick={() => void session.refresh().catch(() => undefined)}
                className="shrink-0 rounded-lg border border-red-300 bg-white px-3 py-1 font-semibold hover:bg-red-100"
              >
                {t('common:retry')}
              </button>
            </div>
          )}
          {dateLocked && (
            <div
              role="note"
              data-testid="date-lock-banner"
              className="flex gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-sm text-amber-950"
            >
              <CalendarX className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-semibold">{t('manage:dateLockedTitle')}</p>
                <p>
                  <Trans i18nKey="manage:dateLockedBanner" components={{ mail: mailLink }} />
                </p>
              </div>
            </div>
          )}
          {branchHint}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="mod-date" className="block text-xs font-semibold text-stone-700">
                {t('booking:dateLabel')}
              </label>
              <input
                id="mod-date"
                type="date"
                min={todayKst}
                max={pickerMaxKst}
                disabled={dateLocked}
                value={modDate}
                onChange={(e) => {
                  // Beyond the window only the booking's own date is allowed.
                  const outOfRange = e.target.value > maxDateKst && e.target.value !== detail.reservedDate;
                  setModDateOutOfRange(outOfRange);
                  if (outOfRange) return;
                  setModDate(e.target.value);
                  setModSlot('');
                }}
                className="mt-1 h-11 w-full rounded-xl border border-stone-200 px-3 text-base sm:text-sm disabled:bg-stone-100 disabled:text-stone-500"
              />
              {/* The native picker uses the device's day/month order; spell the month out to remove doubt. */}
              {modDate && (
                <p data-testid="mod-date-label" className="mt-1 text-xs font-semibold text-stone-700">
                  {formatDateLabel(modDate, i18n.language)}
                </p>
              )}
              {modDateOutOfRange && (
                <p data-testid="mod-date-out-of-range" role="alert" className="mt-1 text-xs text-red-700">
                  {t('errors:DATE_OUT_OF_RANGE')}
                </p>
              )}
            </div>
            <div>
              <label htmlFor="mod-pax" className="block text-xs font-semibold text-stone-700">
                {t('booking:guestsLabel')} (1–{paxMax})
              </label>
              <input
                id="mod-pax"
                type="number"
                min={1}
                max={paxMax}
                value={modPax}
                onChange={(e) => setModPax(Math.min(Number(e.target.value), paxMax))}
                className="mt-1 h-11 w-full rounded-xl border border-stone-200 px-3 text-base sm:text-sm"
              />
              {depositTooLate && (
                <p data-testid="pax-deposit-too-late" role="note" className="mt-1 text-xs text-red-700">
                  {t('errors:DEPOSIT_REQUEST_TOO_LATE')}
                </p>
              )}
            </div>
          </div>

          {holdActive && modPax < detail.pax && (
            <p role="note" data-testid="pax-decrease-banner" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
              {t('manage:paxDecreaseBanner', { amount: detail.totalAuthorizedAmountUsd })}
            </p>
          )}

          {paxReauthUsd > 0 && (
            <p role="note" data-testid="pax-reauth-notice" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
              {t('manage:reauthPaxNotice', { amount: paxReauthUsd })}
            </p>
          )}
          {dateReauth && (
            <p role="note" data-testid="date-reauth-notice" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
              {t('manage:reauthDateNotice')}
            </p>
          )}

          <div>
            <label htmlFor="mod-slot" className="block text-xs font-semibold text-stone-700">
              {t('booking:timeLabel')}
            </label>
            <select
              id="mod-slot"
              value={modSlot}
              translate="no"
              disabled={!session.ready || availQuery.isLoading}
              onChange={(e) => setModSlot(e.target.value)}
              className="mt-1 h-11 w-full rounded-xl border border-stone-200 bg-white px-3 text-base sm:text-sm disabled:bg-stone-50"
            >
              <option value="" disabled>
                {!session.ready || availQuery.isLoading ? t('common:loading') : t('booking:selectTime')}
              </option>
              {modifySlots.map((s) => {
                const selectable = s.status === 'AVAILABLE' || isOwnSlot(s.slotTime);
                const label = selectable
                  ? formatTime12(s.slotTime)
                  : `${formatTime12(s.slotTime)} · ${s.status === 'BREAK_TIME' ? t('booking:breakTimeLabel') : t('booking:soldOut')}`;
                return (
                  <option key={s.slotTime} value={s.slotTime} disabled={!selectable}>
                    {label}
                  </option>
                );
              })}
            </select>
            {availQuery.error && (
              <p role="alert" className="mt-1 text-xs font-medium text-red-700">
                {availQuery.error instanceof ApiError
                  ? t(`errors:${availQuery.error.code}`, { defaultValue: availQuery.error.message })
                  : t('errors:INTERNAL_ERROR')}
              </p>
            )}
            {session.ready && availQuery.data && !availQuery.isPlaceholderData && !hasSelectableSlot && (
              <p data-testid="modify-no-slots" className="mt-1 text-xs text-amber-900">
                {t('booking:noSlotsAvailable')}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="mod-notes" className="block text-xs font-semibold text-stone-700">
              {t('booking:notesLabel')}
            </label>
            <textarea
              id="mod-notes"
              rows={2}
              value={modNotes}
              onChange={(e) => setModNotes(e.target.value)}
              className="mt-1 w-full rounded-xl border border-stone-200 p-2.5 text-base sm:text-sm"
            />
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={modSaving || !modSlot || modPax > paxMax || paxTooLate(modPax)}
              className="min-h-11 flex-1 rounded-xl bg-[#8B2635] px-4 py-2 text-sm font-semibold text-white hover:bg-[#711E2A] disabled:bg-stone-300"
            >
              {modSaving ? t('common:loading') : t('common:save')}
            </button>
            <button
              type="button"
              onClick={() => setShowModify(false)}
              className="min-h-11 rounded-xl border border-stone-300 px-4 py-2 text-sm font-semibold text-stone-700"
            >
              {t('common:cancel')}
            </button>
          </div>
        </form>
      )}

      {pendingReauth && (
        <AdditionalDepositModal
          pending={pendingReauth}
          detail={detail}
          branchName={branchName}
          onAuthorized={() => void handleReauthorized()}
          onExpired={() => closeReauth({ type: 'info', text: t(`manage:reauth${retryKey}Expired`) })}
          onClose={() => closeReauth({ type: 'info', text: t(`manage:reauth${retryKey}Cancelled`) })}
          onAuthorizeError={handleReauthError}
        />
      )}

      {showEmailModal && (
        <Modal labelledBy={emailTitleId} onClose={() => setShowEmailModal(false)} panelClassName="max-w-md">
          <form onSubmit={handleSaveEmail} className="space-y-4">
            <h2 id={emailTitleId} className="text-lg font-bold text-stone-900">
              {t('manage:editEmailButton')}
            </h2>
            <p className="text-xs leading-relaxed text-amber-900">{t('manage:emailEditWarning')}</p>
            <div>
              <label htmlFor="edit-email-input" className="block text-sm font-semibold text-stone-800">
                {t('booking:guestEmailLabel')}
              </label>
              <input
                id="edit-email-input"
                type="email"
                required
                data-autofocus
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                className="mt-1 h-11 w-full rounded-xl border border-stone-200 px-3 text-base sm:text-sm"
              />
              {emailSuggestion && (
                <button
                  type="button"
                  onClick={() => setNewEmail(emailSuggestion)}
                  className="mt-1.5 text-xs font-semibold text-amber-900 underline"
                >
                  {t('booking:emailTypoSuggestion', { suggestion: emailSuggestion })}
                </button>
              )}
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={emailSaving}
                className="min-h-11 flex-1 rounded-xl bg-[#8B2635] px-4 py-2 text-sm font-semibold text-white"
              >
                {emailSaving ? t('common:loading') : t('common:save')}
              </button>
              <button
                type="button"
                onClick={() => setShowEmailModal(false)}
                className="min-h-11 rounded-xl border border-stone-300 px-4 py-2 text-sm font-semibold text-stone-700"
              >
                {t('common:cancel')}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {showChangeConfirm && (
        <Modal
          labelledBy={changeConfirmTitleId}
          onClose={() => !modSaving && setShowChangeConfirm(false)}
          panelClassName="max-w-md"
          testId="change-confirm-modal"
        >
          <div className="space-y-4">
            <h2 id={changeConfirmTitleId} className="text-lg font-bold text-stone-900">
              {t('manage:changeConfirmTitle')}
            </h2>
            <p className="text-sm text-stone-600">{t('manage:changeConfirmBody')}</p>
            <dl className="space-y-2.5 rounded-xl border border-stone-200 bg-stone-50 p-3.5 text-sm">
              {changeRows.map((r) => (
                <div key={r.key} data-testid={`change-row-${r.key}`}>
                  <dt className="text-xs font-semibold text-stone-500">{r.label}</dt>
                  <dd className="mt-0.5 break-words text-stone-900">
                    <s className="text-stone-400">{r.before || '—'}</s> → <strong>{r.after || '—'}</strong>
                  </dd>
                </div>
              ))}
            </dl>
            {holdActive && modPax < detail.pax && (
              <p role="note" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-950">
                {t('manage:paxDecreaseBanner', { amount: detail.totalAuthorizedAmountUsd })}
              </p>
            )}
            {paxReauthUsd > 0 && (
              <p role="note" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-950">
                {t('manage:reauthPaxNotice', { amount: paxReauthUsd })}
              </p>
            )}
            {dateReauth && (
              <p role="note" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-950">
                {t('manage:reauthDateNotice')}
              </p>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                disabled={modSaving}
                onClick={() => void handleSaveModify()}
                className="min-h-11 flex-1 rounded-xl bg-[#8B2635] px-4 py-2 text-sm font-semibold text-white hover:bg-[#711E2A] disabled:bg-stone-300"
              >
                {modSaving ? t('common:loading') : t('manage:changeConfirmSubmit')}
              </button>
              <button
                type="button"
                data-autofocus
                disabled={modSaving}
                onClick={() => setShowChangeConfirm(false)}
                className="min-h-11 rounded-xl border border-stone-300 px-4 py-2 text-sm font-semibold text-stone-700"
              >
                {t('common:cancel')}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {showCancelModal && (
        <Modal labelledBy={cancelTitleId} onClose={() => setShowCancelModal(false)} panelClassName="max-w-md">
          <div className="space-y-4">
            <h2 id={cancelTitleId} className="text-lg font-bold text-stone-900">
              {t('manage:cancelConfirmTitle')}
            </h2>
            <p className="text-sm text-stone-600">
              {t('manage:cancelConfirmBody', { code: detail.reservationCode })}
            </p>
            {holdActive && preview && preview.penaltyRate === 0 && (
              <p data-testid="cancel-free-notice" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs leading-relaxed text-emerald-900">
                {t('manage:cancelFreeNotice', { release: preview.releaseAmountUsd })}
              </p>
            )}
            {holdActive && preview && preview.penaltyRate > 0 && (
              <>
                <div
                  role="alert"
                  data-testid="cancel-penalty-alert"
                  className="space-y-1.5 rounded-xl border border-red-300 bg-red-50 p-3.5 text-sm text-red-900"
                >
                  <p className="font-bold">
                    {t(`manage:cancelTier.${preview.tier}`)} · {preview.penaltyRate}%
                  </p>
                  <div className="flex justify-between gap-4 text-xs">
                    <span>{t('manage:depositAuthorizedTotal')}</span>
                    <span className="font-mono">${detail.totalAuthorizedAmountUsd} USD</span>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span>{t('manage:cancelPenaltyCharged')}</span>
                    <span data-testid="cancel-penalty-amount" className="font-mono font-bold">
                      ${preview.penaltyAmountUsd} USD
                    </span>
                  </div>
                  <div className="flex justify-between gap-4 text-xs">
                    <span>{t('manage:cancelPenaltyReleased')}</span>
                    <span data-testid="cancel-release-amount" className="font-mono">
                      ${preview.releaseAmountUsd} USD
                    </span>
                  </div>
                </div>
                <p data-testid="cancel-branch-hint" className="text-xs leading-relaxed text-stone-700">
                  <Trans
                    i18nKey="manage:cancelBranchMoveHint"
                    components={{ mail: <a href={branchMailHref} className="font-semibold underline" translate="no" /> }}
                  />
                </p>
                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-red-200 p-3">
                  <input
                    type="checkbox"
                    data-testid="cancel-penalty-ack"
                    checked={cancelAck}
                    onChange={(e) => setCancelAck(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-red-600"
                  />
                  <span className="text-xs leading-relaxed text-stone-800">
                    {t('manage:cancelPenaltyAck', { penalty: preview.penaltyAmountUsd, release: preview.releaseAmountUsd })}
                  </span>
                </label>
              </>
            )}
            <div>
              <label htmlFor="cancel-reason" className="block text-xs font-semibold text-stone-700">
                {t('manage:cancelReasonLabel')}
              </label>
              <input
                id="cancel-reason"
                type="text"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                className="mt-1 h-11 w-full rounded-xl border border-stone-200 px-3 text-base sm:text-sm"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={cancelSaving || (penaltyNow && holdActive && !cancelAck)}
                onClick={handleConfirmCancel}
                className="min-h-11 flex-1 rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-stone-300"
              >
                {cancelSaving ? t('common:loading') : t('manage:confirmCancelButton')}
              </button>
              <button
                type="button"
                onClick={() => setShowCancelModal(false)}
                className="min-h-11 rounded-xl border border-stone-300 px-4 py-2 text-sm font-semibold text-stone-700"
              >
                {t('common:close')}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </main>
  );
}
