import { useQueryClient } from '@tanstack/react-query';
import { primaryBtn, StatusPage } from '../../components/StatusPage';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { releasePendingHold, useBranches, useDepositPolicy, type PublicBranch } from '../../api/queries';
import { BookingHelpNote } from '../../components/layout/BookingHelpNote';
import { Stepper } from '../../components/layout/Stepper';
import { Modal } from '../../components/ui/Modal';
import { addDaysYmd, getTodayKst } from '../../utils/kst';
import { calcDepositUsd } from '../../utils/policy';
import { Step1Branch } from './Step1Branch';
import { Step2DateTimePax } from './Step2DateTimePax';
import { Step3GuestForm, type GuestDraft } from './Step3GuestForm';
import {
  clearPendingPayment,
  LeaveDepositModal,
  loadPendingPayment,
  savePendingPayment,
  Step4Deposit,
  type PendingDepositData,
} from './Step4Deposit';
import { saveConfirmedSummary } from './Step5Confirmed';

// The Step 3 entries ride along in the pending-payment record so a refresh on Step 4 can refill Step 3 on Back.
// `released`: the hold was freed on pagehide, so the next load resumes at Step 3 instead of a dead Step 4.
type StoredPending = PendingDepositData & { guestDraft?: GuestDraft | null; released?: boolean };

export function BookingWizard() {
  const { t } = useTranslation(['booking', 'common', 'errors']);
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const branchesQuery = useBranches();
  const depositTiers = useDepositPolicy();
  const queryClient = useQueryClient();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  // Resume Step 4 after refresh while the payment window is still running (Step 3 if pagehide released the hold).
  const [restored] = useState(() => loadPendingPayment() as StoredPending | null);
  const [pendingDeposit, setPendingDeposit] = useState<PendingDepositData | null>(() =>
    restored?.released ? null : restored,
  );
  // Live hold (code + pendingToken): kept on Step 4 -> Back so a resubmit reuses it; released on start over / pagehide.
  const holdRef = useRef(
    restored && !restored.released && restored.pendingToken
      ? { code: restored.reservationCode, token: restored.pendingToken }
      : null,
  );
  // Card approval is being finalized: pagehide must not release (the API confirms it via webhook).
  const authorizingRef = useRef(false);
  const restoreRef = useRef<StoredPending | null>(restored);
  const [showLeaveDeposit, setShowLeaveDeposit] = useState(false);
  const [idempotencyEpoch, setIdempotencyEpoch] = useState(0);
  const pendingRef = useRef(pendingDeposit);
  pendingRef.current = pendingDeposit;
  const [selectedBranch, setSelectedBranch] = useState<PublicBranch | null>(null);
  const [pax, setPax] = useState(2);
  const [date, setDate] = useState(() => addDaysYmd(getTodayKst(), 1));
  const [slotTime, setSlotTime] = useState<string | null>(null);
  const [deeplinkNotice, setDeeplinkNotice] = useState<string | null>(null);
  const [step2Banner, setStep2Banner] = useState<string | null>(null);
  const [showActiveModal, setShowActiveModal] = useState(false);
  const deeplinkApplied = useRef(false);
  // Step 3 entries kept across its unmount (payment expiry, or a refresh on Step 4).
  const guestDraftRef = useRef<GuestDraft | null>(restored?.guestDraft ?? null);
  // Set on payment expiry: the next fresh slot list decides whether the old slot is still free.
  const recheckSlotRef = useRef(false);
  const setGuestDraft = useCallback((draft: GuestDraft) => {
    guestDraftRef.current = draft;
  }, []);
  const getResumePendingToken = useCallback(() => holdRef.current?.token ?? null, []);
  const releaseHold = () => {
    if (holdRef.current) releasePendingHold(holdRef.current.code, holdRef.current.token);
    holdRef.current = null;
  };

  useEffect(() => {
    if (restored?.released) clearPendingPayment();
  }, [restored]);

  // Closing / reloading the tab on Step 4 frees the seats now instead of after the 10-minute TTL (best effort).
  useEffect(() => {
    if (!pendingDeposit) return;
    const onHide = (e: PageTransitionEvent) => {
      const hold = holdRef.current;
      if (e.persisted || !hold || authorizingRef.current) return;
      releasePendingHold(hold.code, hold.token, true);
      const stored = loadPendingPayment() as StoredPending | null;
      if (stored) savePendingPayment({ ...stored, released: true } as StoredPending);
    };
    window.addEventListener('pagehide', onHide);
    return () => window.removeEventListener('pagehide', onHide);
  }, [pendingDeposit]);
  const activeTitleId = useId();

  const goStep = (next: 1 | 2 | 3) => {
    setStep(next);
    window.history.pushState({ wbjStep: next }, '');
  };

  // Every step change (Step 4 is the pending-deposit state) starts at the top, not at the old button position.
  // Runs after child effects, so Step 3's Full Name focus (no scroll) is kept.
  const onDepositStep = pendingDeposit !== null;
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [step, onDepositStep]);

  const resetToken = (location.state as { resetWizard?: number } | null)?.resetWizard;

  // Reset wizard to Step 1 whenever GNB brand logo is clicked.
  useEffect(() => {
    if (!resetToken) return;
    releaseHold();
    restoreRef.current = null;
    setStep(1);
    clearPendingPayment();
    setPendingDeposit(null);
    setSelectedBranch(null);
    setSlotTime(null);
    guestDraftRef.current = null;
    setDeeplinkNotice(null);
    setStep2Banner(null);
    setShowActiveModal(false);
  }, [resetToken]);

  // Sync browser Back button with wizard steps (booking-spec.md 6.6).
  useEffect(() => {
    const onPop = (e: PopStateEvent) => {
      if (pendingRef.current) {
        // Back during Step 4 asks first instead of silently abandoning the deposit hold.
        window.history.pushState({ wbjStep: 4 }, '');
        setShowLeaveDeposit(true);
        return;
      }
      const target = (e.state as { wbjStep?: 1 | 2 | 3 } | null)?.wbjStep ?? 1;
      setStep(target);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // After a restored Step 4 (or a released one), rebuild the wizard context so Back / expiry land on a valid step.
  useEffect(() => {
    const from = restoreRef.current;
    if (!from || selectedBranch || !branchesQuery.data) return;
    const branch = branchesQuery.data.find((b) => b.slug === from.branchSlug);
    if (!branch) return;
    restoreRef.current = null;
    deeplinkApplied.current = true;
    setSelectedBranch(branch);
    setDate(from.summary.reservedDate);
    setSlotTime(from.summary.slotTime);
    setPax(from.summary.pax);
    setStep(3);
    window.history.replaceState({ wbjStep: 3 }, '');
  }, [selectedBranch, branchesQuery.data]);

  // Back to Step 3 keeps the hold (holdRef): resubmitting continues it with the same timer.
  const leaveDeposit = () => {
    clearPendingPayment();
    setPendingDeposit(null);
    setShowLeaveDeposit(false);
    // Resubmitting creates a new order: use a fresh Idempotency-Key (booking-spec.md Step 4 "4.").
    setIdempotencyEpoch((n) => n + 1);
    setStep(3);
    window.history.replaceState({ wbjStep: 3 }, '');
  };

  // Payment window ran out: back to Step 2 with fresh slots; the old slot stays selected only if still free.
  const expireDeposit = () => {
    holdRef.current = null;
    clearPendingPayment();
    setPendingDeposit(null);
    setIdempotencyEpoch((n) => n + 1);
    recheckSlotRef.current = true;
    void queryClient.invalidateQueries({ queryKey: ['public-availability'] });
    setStep(2);
    window.history.replaceState({ wbjStep: 2 }, '');
  };

  // Apply ?store=<slug> deep link once branches load.
  useEffect(() => {
    if (deeplinkApplied.current || !branchesQuery.data || pendingRef.current) return;
    const storeSlug = searchParams.get('store');
    if (!storeSlug) return;
    deeplinkApplied.current = true;

    const match = branchesQuery.data.find((b) => b.slug === storeSlug);
    if (match && match.bookingMode === 'ONLINE') {
      setSelectedBranch(match);
      setStep(2);
      window.history.replaceState({ wbjStep: 2 }, '');
    } else if (match && match.bookingMode === 'WALK_IN_ONLY') {
      setDeeplinkNotice(t('booking:walkInNotice'));
    } else {
      setDeeplinkNotice(t('errors:NOT_FOUND'));
    }
  }, [branchesQuery.data, searchParams, t]);

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:py-8">
      <Stepper
        currentStep={pendingDeposit ? 4 : step}
        requiresDeposit={calcDepositUsd(pax, depositTiers) > 0 || pendingDeposit !== null}
      />

      {branchesQuery.isLoading ? (
        <p className="py-12 text-center text-sm text-stone-500">{t('common:loading')}</p>
      ) : branchesQuery.error ? (
        <StatusPage
          kind="error"
          body={t('errors:INTERNAL_ERROR')}
          actions={
            <button type="button" onClick={() => void branchesQuery.refetch()} className={primaryBtn}>
              {t('common:retry')}
            </button>
          }
        />
      ) : pendingDeposit ? null : step === 1 ? (
        <Step1Branch
          branches={branchesQuery.data ?? []}
          deeplinkNotice={deeplinkNotice}
          onSelect={(branch) => {
            setSelectedBranch(branch);
            setSlotTime(null);
            setStep2Banner(null);
            goStep(2);
          }}
        />
      ) : step === 2 && selectedBranch ? (
        <Step2DateTimePax
          branch={selectedBranch}
          pax={pax}
          date={date}
          slotTime={slotTime}
          errorBanner={step2Banner}
          onChangePax={(next) => {
            recheckSlotRef.current = false;
            setPax(next);
            setStep2Banner(null);
          }}
          onChangeDate={(next) => {
            recheckSlotRef.current = false;
            setDate(next);
            setSlotTime(null);
            setStep2Banner(null);
          }}
          onSelectSlot={(s) => {
            if (s) recheckSlotRef.current = false;
            setSlotTime(s || null);
          }}
          onSlotLost={() => {
            if (recheckSlotRef.current) setStep2Banner(t('errors:SLOT_FULL'));
            recheckSlotRef.current = false;
          }}
          onBack={() => goStep(1)}
          onContinue={() => {
            recheckSlotRef.current = false;
            goStep(3);
          }}
        />
      ) : null}

      {pendingDeposit && !branchesQuery.isLoading && (
        <Step4Deposit
          pending={pendingDeposit}
          onBack={() => setShowLeaveDeposit(true)}
          onAuthorizeStart={() => {
            authorizingRef.current = true;
          }}
          onAuthorizeError={(_err, held) => {
            // A placed Stripe hold must survive pagehide: the retry (or the webhook) still confirms it.
            if (!held) authorizingRef.current = false;
            return false;
          }}
          onAuthorized={(summary) => {
            holdRef.current = null;
            clearPendingPayment();
            // Keep pendingDeposit set: clearing it here showed Step 3 for a frame before the route changed.
            saveConfirmedSummary({ ...summary, depositAmountUsd: pendingDeposit.depositAmountUsd, depositHoldAt: pendingDeposit.holdAt });
            navigate(`/confirmed/${summary.reservationCode}`);
          }}
          // After the payment time ran out: back to Step 2 (slot re-checked), entered details kept.
          onExpired={expireDeposit}
        />
      )}

      {/* Step 3 stays mounted (hidden) during Step 4 so Back keeps the entered details. */}
      {step === 3 && selectedBranch && slotTime && !branchesQuery.isLoading && !branchesQuery.error && (
        <div hidden={Boolean(pendingDeposit)}>
          <Step3GuestForm
            branch={selectedBranch}
            date={date}
            slotTime={slotTime}
            pax={pax}
            idempotencyEpoch={idempotencyEpoch}
            initialDraft={guestDraftRef.current}
            onDraftChange={setGuestDraft}
            getResumePendingToken={getResumePendingToken}
            onBack={() => goStep(2)}
            onSlotConflict={(msg) => {
              setStep2Banner(msg);
              setSlotTime(null);
              // booking-spec.md Step 3 errors: re-fetch the date's slots, the cached list still shows the taken slot.
              void queryClient.invalidateQueries({ queryKey: ['public-availability'] });
              goStep(2);
            }}
            onActiveReservationExists={() => setShowActiveModal(true)}
            onPendingDeposit={(pending) => {
              holdRef.current = pending.pendingToken ? { code: pending.reservationCode, token: pending.pendingToken } : null;
              authorizingRef.current = false;
              savePendingPayment({ ...pending, guestDraft: guestDraftRef.current } as StoredPending);
              setPendingDeposit(pending);
              window.history.pushState({ wbjStep: 4 }, '');
            }}
            onConfirmed={(summary) => {
              // A 1-8 booking replaced any earlier hold server-side.
              holdRef.current = null;
              saveConfirmedSummary(summary);
              navigate(`/confirmed/${summary.reservationCode}`);
            }}
          />
        </div>
      )}

      {showLeaveDeposit && (
        <LeaveDepositModal onStay={() => setShowLeaveDeposit(false)} onLeave={leaveDeposit} saveOnly={!!pendingDeposit?.holdAt} />
      )}

      {showActiveModal && (
        <Modal labelledBy={activeTitleId} onClose={() => setShowActiveModal(false)} panelClassName="max-w-md">
          <div className="space-y-4">
            <h2 id={activeTitleId} className="text-lg font-bold text-stone-900">
              {t('booking:activeReservationModalTitle')}
            </h2>
            <p className="text-sm leading-relaxed text-stone-600">
              {t('booking:activeReservationModalBody')}
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Link
                to="/manage/find"
                className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl bg-[#8B2635] px-4 py-2 text-sm font-semibold text-white hover:bg-[#711E2A]"
              >
                {t('booking:lookupTabBtn')}
              </Link>
              <Link
                to="/manage/find?tab=resend"
                className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border border-stone-300 px-4 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-50"
              >
                {t('booking:resendTabBtn')}
              </Link>
            </div>
            <button
              type="button"
              onClick={() => setShowActiveModal(false)}
              className="w-full py-2 text-xs font-medium text-stone-500 hover:text-stone-800"
            >
              {t('common:close')}
            </button>
          </div>
        </Modal>
      )}

      <BookingHelpNote />
    </main>
  );
}
