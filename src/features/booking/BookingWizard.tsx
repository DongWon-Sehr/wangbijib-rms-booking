import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useBranches, type PublicBranch } from '../../api/queries';
import { Stepper } from '../../components/layout/Stepper';
import { Modal } from '../../components/ui/Modal';
import { addDaysYmd, getTodayKst } from '../../utils/kst';
import { DEPOSIT_MIN_PAX } from '../../utils/policy';
import { Step1Branch } from './Step1Branch';
import { Step2DateTimePax } from './Step2DateTimePax';
import { Step3GuestForm, type GuestDraft } from './Step3GuestForm';
import {
  clearPendingPayment,
  LeaveDepositModal,
  loadPendingPayment,
  savePendingPayment,
  Step4DepositPayPal,
  type PendingDepositData,
} from './Step4DepositPayPal';
import { saveConfirmedSummary } from './Step5Confirmed';

export function BookingWizard() {
  const { t } = useTranslation(['booking', 'common', 'errors']);
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const branchesQuery = useBranches();
  const queryClient = useQueryClient();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  // Resume Step 4 after refresh / 3DS redirect while the payment window is still running.
  const [pendingDeposit, setPendingDeposit] = useState<PendingDepositData | null>(() => loadPendingPayment());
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
  // Step 3 entries kept across its unmount (payment expiry sends the guest back to Step 2).
  const guestDraftRef = useRef<GuestDraft | null>(null);
  // Set on payment expiry: the next fresh slot list decides whether the old slot is still free.
  const recheckSlotRef = useRef(false);
  const setGuestDraft = useCallback((draft: GuestDraft) => {
    guestDraftRef.current = draft;
  }, []);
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

  // After a restored Step 4, rebuild the wizard context so Back / expiry land on a valid step.
  useEffect(() => {
    if (!pendingDeposit || selectedBranch || !branchesQuery.data) return;
    const branch = branchesQuery.data.find((b) => b.slug === pendingDeposit.branchSlug);
    if (!branch) return;
    setSelectedBranch(branch);
    setDate(pendingDeposit.summary.reservedDate);
    setSlotTime(pendingDeposit.summary.slotTime);
    setPax(pendingDeposit.summary.pax);
    setStep(3);
  }, [pendingDeposit, selectedBranch, branchesQuery.data]);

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
        requiresDeposit={pax >= DEPOSIT_MIN_PAX || pendingDeposit !== null}
      />

      {branchesQuery.isLoading ? (
        <p className="py-12 text-center text-sm text-stone-500">{t('common:loading')}</p>
      ) : branchesQuery.error ? (
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center">
          <p className="text-sm font-medium text-red-800">{t('errors:INTERNAL_ERROR')}</p>
          <button
            type="button"
            onClick={() => void branchesQuery.refetch()}
            className="mt-3 min-h-10 rounded-lg bg-[#8B2635] px-4 py-2 text-xs font-semibold text-white"
          >
            {t('common:retry')}
          </button>
        </div>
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
        <Step4DepositPayPal
          pending={pendingDeposit}
          onBack={() => setShowLeaveDeposit(true)}
          onAuthorized={(summary) => {
            clearPendingPayment();
            setPendingDeposit(null);
            saveConfirmedSummary({ ...summary, depositAmountUsd: pendingDeposit.depositAmountUsd });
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
              savePendingPayment(pending);
              setPendingDeposit(pending);
              window.history.pushState({ wbjStep: 4 }, '');
            }}
            onConfirmed={(summary) => {
              saveConfirmedSummary(summary);
              navigate(`/confirmed/${summary.reservationCode}`);
            }}
          />
        </div>
      )}

      {showLeaveDeposit && (
        <LeaveDepositModal onStay={() => setShowLeaveDeposit(false)} onLeave={leaveDeposit} />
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
    </main>
  );
}
