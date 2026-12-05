import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useBranches, type PublicBranch } from '../../api/queries';
import { Stepper } from '../../components/layout/Stepper';
import { addDaysYmd, getTodayKst } from '../../utils/kst';
import { DEPOSIT_MIN_PAX } from '../../utils/policy';
import { Step1Branch } from './Step1Branch';
import { Step2DateTimePax } from './Step2DateTimePax';
import { Step3GuestForm } from './Step3GuestForm';
import { Step4DepositPayPal, type PendingDepositData } from './Step4DepositPayPal';
import { saveConfirmedSummary } from './Step5Confirmed';

export function BookingWizard() {
  const { t } = useTranslation(['booking', 'common', 'errors']);
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const branchesQuery = useBranches();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [pendingDeposit, setPendingDeposit] = useState<PendingDepositData | null>(null);
  const [selectedBranch, setSelectedBranch] = useState<PublicBranch | null>(null);
  const [pax, setPax] = useState(2);
  const [date, setDate] = useState(() => addDaysYmd(getTodayKst(), 1));
  const [slotTime, setSlotTime] = useState<string | null>(null);
  const [deeplinkNotice, setDeeplinkNotice] = useState<string | null>(null);
  const [step2Banner, setStep2Banner] = useState<string | null>(null);
  const [showActiveModal, setShowActiveModal] = useState(false);
  const deeplinkApplied = useRef(false);

  const goStep = (next: 1 | 2 | 3) => {
    setStep(next);
    window.history.pushState({ wbjStep: next }, '');
  };

  const resetToken = (location.state as { resetWizard?: number } | null)?.resetWizard;

  // Reset wizard to Step 1 whenever GNB brand logo is clicked.
  useEffect(() => {
    if (!resetToken) return;
    setStep(1);
    setPendingDeposit(null);
    setSelectedBranch(null);
    setSlotTime(null);
    setDeeplinkNotice(null);
    setStep2Banner(null);
    setShowActiveModal(false);
  }, [resetToken]);

  // Sync browser Back button with wizard steps (booking-spec.md 6.6).
  useEffect(() => {
    const onPop = (e: PopStateEvent) => {
      const target = (e.state as { wbjStep?: 1 | 2 | 3 } | null)?.wbjStep ?? 1;
      setStep(target);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Apply ?store=<slug> deep link once branches load.
  useEffect(() => {
    if (deeplinkApplied.current || !branchesQuery.data) return;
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
      ) : step === 1 ? (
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
            setPax(next);
            setStep2Banner(null);
          }}
          onChangeDate={(next) => {
            setDate(next);
            setSlotTime(null);
            setStep2Banner(null);
          }}
          onSelectSlot={(s) => setSlotTime(s || null)}
          onBack={() => goStep(1)}
          onContinue={() => goStep(3)}
        />
      ) : pendingDeposit ? (
        <Step4DepositPayPal
          pending={pendingDeposit}
          onAuthorized={(summary) => {
            setPendingDeposit(null);
            saveConfirmedSummary(summary);
            navigate(`/confirmed/${summary.reservationCode}`);
          }}
          onExpired={() => {
            setPendingDeposit(null);
            setStep2Banner(t('errors:PAYMENT_TTL_EXPIRED', { defaultValue: 'Checkout window expired. Please select a slot again.' }));
            setSlotTime(null);
            goStep(2);
          }}
        />
      ) : step === 3 && selectedBranch && slotTime ? (
        <Step3GuestForm
          branch={selectedBranch}
          date={date}
          slotTime={slotTime}
          pax={pax}
          onBack={() => goStep(2)}
          onSlotConflict={(msg) => {
            setStep2Banner(msg);
            setSlotTime(null);
            goStep(2);
          }}
          onActiveReservationExists={() => setShowActiveModal(true)}
          onPendingDeposit={(pending) => setPendingDeposit(pending)}
          onConfirmed={(summary) => {
            saveConfirmedSummary(summary);
            navigate(`/confirmed/${summary.reservationCode}`);
          }}
        />
      ) : null}

      {showActiveModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
        >
          <div className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-stone-900">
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
        </div>
      )}
    </main>
  );
}
