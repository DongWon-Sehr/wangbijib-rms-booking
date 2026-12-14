import { Loader2, Mail } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '../../api/client';
import { retryWhileInProgress } from '../../api/idempotency';
import { useQuery } from '@tanstack/react-query';
import { createReservation, fetchPaymentProviders, type CreateReservationBody, type PaymentProviderCode, type PublicBranch } from '../../api/queries';
import { useBookingSession } from '../../api/useBookingSession';
import { BackButton } from '../../components/ui/BackButton';
import { EmailInput, focusField } from '../../components/ui/EmailInput';
import { Modal } from '../../components/ui/Modal';
import { PhoneInput } from '../../components/ui/PhoneInput';
import { CTA_BTN, SelectionBar } from '../../components/ui/SelectionBar';
import { TurnstileBox } from '../../components/ui/TurnstileBox';
import { suggestEmailCorrection } from '../../utils/emailTypo';
import { isValidE164, toE164 } from '../../utils/phone';
import { calcDepositUsd, DEPOSIT_MIN_PAX, POLICY_VERSION } from '../../utils/policy';
import { canTakeCard, type PendingDepositData } from './Step4DepositPayPal';

const ENGLISH_NAME_RE = /^[A-Za-z][A-Za-z .'-]*$/;

/** Typed guest details kept by the wizard so they survive Step 3 unmounting (e.g. payment expiry -> Step 2). */
export interface GuestDraft {
  guestName: string;
  guestEmail: string;
  dialCode: string;
  localPhone: string;
  notes: string;
}

interface Step3GuestFormProps {
  branch: PublicBranch;
  date: string;
  slotTime: string;
  pax: number;
  /** Incremented when the user abandons Step 4: the next submit must use a new Idempotency-Key. */
  idempotencyEpoch?: number;
  initialDraft?: GuestDraft | null;
  onDraftChange?: (draft: GuestDraft) => void;
  /** The live Step 4 hold's token: a resubmit after Back continues that hold instead of making a new one. */
  getResumePendingToken?: () => string | null;
  onBack: () => void;
  onSlotConflict: (message: string) => void;
  onActiveReservationExists: () => void;
  onPendingDeposit: (pending: PendingDepositData) => void;
  onConfirmed: (summary: {
    reservationCode: string;
    branchName: string;
    address: string;
    googleMapLink: string | null;
    reservedDate: string;
    slotTime: string;
    pax: number;
    guestName: string;
    guestEmail: string;
    guestPhone: string;
    notes: string | null;
  }) => void;
}

export function Step3GuestForm({
  branch,
  date,
  slotTime,
  pax,
  idempotencyEpoch = 0,
  initialDraft,
  onDraftChange,
  getResumePendingToken,
  onBack,
  onSlotConflict,
  onActiveReservationExists,
  onPendingDeposit,
  onConfirmed,
}: Step3GuestFormProps) {
  const { t } = useTranslation(['booking', 'common', 'errors']);
  const [guestName, setGuestName] = useState(initialDraft?.guestName ?? '');
  const [guestEmail, setGuestEmail] = useState(initialDraft?.guestEmail ?? '');
  const [dialCode, setDialCode] = useState(initialDraft?.dialCode ?? '+1');
  const [localPhone, setLocalPhone] = useState(initialDraft?.localPhone ?? '');
  const [notes, setNotes] = useState(initialDraft?.notes ?? '');
  useEffect(
    () => onDraftChange?.({ guestName, guestEmail, dialCode, localPhone, notes }),
    [guestName, guestEmail, dialCode, localPhone, notes, onDraftChange],
  );
  const [policyAgreed, setPolicyAgreed] = useState(false);
  const [groupAgreed, setGroupAgreed] = useState(false);
  const isGroup = pax >= DEPOSIT_MIN_PAX;
  const providers = useQuery({ queryKey: ['payment-providers'], queryFn: fetchPaymentProviders, enabled: isGroup, staleTime: 60_000 }).data ?? [];
  const [chosenProvider, setChosenProvider] = useState<PaymentProviderCode | null>(null);
  const paymentProvider = chosenProvider && providers.includes(chosenProvider) ? chosenProvider : providers[0];
  const depositEstimate = calcDepositUsd(pax);
  const consentsOk = policyAgreed && (!isGroup || groupAgreed);
  const [showPolicyModal, setShowPolicyModal] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState('');
  const [resetSignal, setResetSignal] = useState(0);
  // Same key for retries of the same request; new key once the body changes or after a MISMATCH (booking-spec.md 6.4).
  const idempotencyRef = useRef<{ signature: string; key: string } | null>(null);
  const policyTitleId = useId();
  const nameRef = useRef<HTMLInputElement>(null);
  // Arriving from the slot pick: start typing the name right away.
  useEffect(() => focusField(nameRef.current), []);
  useEffect(() => {
    if (idempotencyEpoch > 0) idempotencyRef.current = null;
  }, [idempotencyEpoch]);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Invalid styling shows once a field was typed in or left (blur), never on an untouched empty field.
  const [touched, setTouched] = useState({ name: false, email: false, phone: false });
  const touchOnLeave = (field: keyof typeof touched) => (e: React.FocusEvent<HTMLElement>) => {
    // Moving between parts of one field (email local part -> domain) is not leaving it.
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setTouched((p) => ({ ...p, [field]: true }));
  };

  const normalizedName = guestName.trim().replace(/\s+/g, ' ');
  const nameValid =
    normalizedName.length >= 2 && normalizedName.length <= 50 && ENGLISH_NAME_RE.test(normalizedName);
  const nameInvalid = (touched.name || guestName.length > 0) && !nameValid;

  const emailSuggestion = useMemo(() => suggestEmailCorrection(guestEmail), [guestEmail]);
  const normalizedEmailPreview = useMemo(() => {
    const trimmed = guestEmail.trim().toLowerCase();
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed) ? trimmed : null;
  }, [guestEmail]);
  const e164Phone = useMemo(() => toE164(dialCode, localPhone), [dialCode, localPhone]);
  const phoneValid = isValidE164(e164Phone);
  const formComplete = nameValid && !!normalizedEmailPreview && phoneValid && consentsOk;
  // The CTA waits for the Turnstile token; show that wait once everything else is filled in.
  const securityChecking = formComplete && !turnstileToken;
  const phoneInvalid = (touched.phone || localPhone.length > 0) && !phoneValid;
  // Email: only after leaving the field, since it is incomplete until a domain is picked.
  const emailInvalid = touched.email && !normalizedEmailPreview;
  const formId = useId();

  const branchName = branch.nameI18n.en;

  // Session normally comes from Step 2; on 401 it re-runs Turnstile and the request is retried once.
  const session = useBookingSession(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (
      normalizedName.length < 2 ||
      normalizedName.length > 50 ||
      !ENGLISH_NAME_RE.test(normalizedName)
    ) {
      setSubmitError(t('booking:guestNameError'));
      return;
    }
    if (!isValidE164(e164Phone)) {
      setSubmitError(t('errors:VALIDATION_ERROR'));
      return;
    }
    if (!consentsOk) {
      setSubmitError(t('errors:VALIDATION_ERROR'));
      return;
    }

    // Stop before a reservation is held for a deposit this build cannot collect.
    if (isGroup && paymentProvider && !canTakeCard(paymentProvider)) {
      setSubmitError(t('booking:paymentUnavailable'));
      return;
    }

    setSubmitting(true);
    try {
      const body: Omit<CreateReservationBody, 'turnstileToken'> = {
        branchSlug: branch.slug,
        reservedDate: date,
        slotTime,
        pax,
        guestName: normalizedName,
        guestEmail: guestEmail.trim().toLowerCase(),
        guestPhone: e164Phone,
        notes: notes.trim() ? notes.trim() : null,
        policyAgreed: true,
        policyVersion: POLICY_VERSION,
        // Sent only when the guest had a choice; otherwise the API uses the one enabled provider.
        ...(isGroup && providers.length > 1 ? { paymentProvider } : {}),
      };
      const signature = JSON.stringify(body);
      if (idempotencyRef.current?.signature !== signature) {
        idempotencyRef.current = { signature, key: crypto.randomUUID() };
      }
      const idempotencyKey = idempotencyRef.current.key;
      const data = await retryWhileInProgress(() =>
        createReservation(
          {
            ...body,
            turnstileToken: turnstileToken || 'local-turnstile-token',
            // An unknown or released token is harmless: the API then creates a fresh hold.
            resumePendingToken: getResumePendingToken?.() ?? null,
          },
          idempotencyKey,
          session.ensure,
        ),
      );

      const summary = {
        reservationCode: data.reservationCode,
        branchName,
        address: branch.address,
        googleMapLink: branch.googleMapLink,
        reservedDate: date,
        slotTime,
        pax,
        guestName: normalizedName,
        guestEmail: guestEmail.trim().toLowerCase(),
        guestPhone: e164Phone,
        notes: notes.trim() ? notes.trim() : null,
      };

      const hold = data.paypal ?? (data.stripe && { orderId: data.stripe.paymentIntentId, stripeClientSecret: data.stripe.clientSecret });
      if (data.status === 'PENDING_PAYMENT' && hold && data.paymentExpiresAt) {
        onPendingDeposit({
          reservationCode: data.reservationCode,
          branchSlug: branch.slug,
          depositAmountUsd: data.depositAmountUsd,
          paymentExpiresAt: data.paymentExpiresAt,
          ...hold,
          clockOffsetMs: data.clockOffsetMs,
          summary,
          pendingToken: data.pendingToken ?? null,
        });
        return;
      }

      onConfirmed(summary);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === 'ACTIVE_RESERVATION_EXISTS') {
          onActiveReservationExists();
          return;
        }
        if (err.code === 'SLOT_FULL' || err.code === 'BRANCH_CLOSED' || err.code === 'CUTOFF_EXCEEDED') {
          onSlotConflict(t(`errors:${err.code}`, { defaultValue: err.message }));
          return;
        }
        if (err.code === 'IDEMPOTENCY_MISMATCH') {
          idempotencyRef.current = null;
        }
        if (err.code === 'TURNSTILE_FAILED') {
          setTurnstileToken('');
          setResetSignal((n) => n + 1);
        }
        setSubmitError(t(`errors:${err.code}`, { defaultValue: err.message }));
      } else {
        setSubmitError(t('errors:INTERNAL_ERROR'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="mx-auto max-w-2xl space-y-5">
      <form id={formId} onSubmit={handleSubmit} className="space-y-4 rounded-2xl border border-[#E7E2DA] bg-white p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xl font-bold text-stone-900">{t('booking:step3Title')}</h2>
          <BackButton onClick={onBack} />
        </div>

        {submitError && (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {submitError}
          </div>
        )}

        <div>
          <label htmlFor="guest-name" className="block text-base font-semibold text-stone-900">
            {t('booking:guestNameLabel')} *
          </label>
          <input
            ref={nameRef}
            id="guest-name"
            type="text"
            required
            placeholder="John Smith"
            value={guestName}
            aria-invalid={nameInvalid}
            aria-describedby="guest-name-hint guest-name-error"
            onChange={(e) => setGuestName(e.target.value)}
            onBlur={touchOnLeave('name')}
            className="wbj-field mt-1 h-12 w-full rounded-xl border border-stone-300 px-3 text-base"
          />
          <p id="guest-name-hint" className="mt-1 text-sm text-stone-700">{t('booking:guestNameHint')}</p>
          {nameInvalid && (
            <p id="guest-name-error" role="alert" className="mt-1 text-sm font-medium text-red-700">
              {t('booking:guestNameError')}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="guest-email" className="block text-base font-semibold text-stone-900">
            {t('booking:guestEmailLabel')} *
          </label>
          <div className="mt-1" onBlur={touchOnLeave('email')}>
            <EmailInput
              id="guest-email"
              required
              invalid={emailInvalid}
              describedBy="guest-email-error"
              value={guestEmail}
              onChange={setGuestEmail}
            />
          </div>
          {emailInvalid && (
            <p id="guest-email-error" role="alert" className="mt-1 text-sm font-medium text-red-700">
              {t('booking:guestEmailError')}
            </p>
          )}
          {emailSuggestion && (
            <button
              type="button"
              onClick={() => setGuestEmail(emailSuggestion)}
              className="mt-1.5 inline-flex rounded-lg bg-amber-50 px-2.5 py-1 text-sm font-semibold text-amber-900 underline underline-offset-2 hover:bg-amber-100"
            >
              {t('booking:emailTypoSuggestion', { suggestion: emailSuggestion })}
            </button>
          )}
        </div>

        <div>
          <label htmlFor="guest-phone" className="block text-base font-semibold text-stone-900">
            {t('booking:guestPhoneLabel')} *
          </label>
          <div className="mt-1" onBlur={touchOnLeave('phone')}>
            <PhoneInput
              id="guest-phone"
              required
              invalid={phoneInvalid}
              describedBy="guest-phone-hint guest-phone-error"
              dialCode={dialCode}
              localPhone={localPhone}
              onChangeDialCode={setDialCode}
              onChangeLocalPhone={setLocalPhone}
            />
          </div>
          <p id="guest-phone-hint" className="mt-1 text-sm text-stone-700">{t('booking:guestPhoneHint')}</p>
          {phoneInvalid && (
            <p id="guest-phone-error" role="alert" className="mt-1 text-sm font-medium text-red-700">
              {t('errors:VALIDATION_ERROR')}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="guest-notes" className="block text-base font-semibold text-stone-900">
            {t('booking:notesLabel')}
          </label>
          <textarea
            id="guest-notes"
            rows={3}
            maxLength={500}
            placeholder={t('booking:notesPlaceholder')}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="wbj-field mt-1 w-full rounded-xl border border-stone-300 p-3 text-base"
          />
        </div>

        <div className="rounded-xl border border-[#E7E2DA] bg-[#FAF8F5] p-3.5">
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              checked={policyAgreed}
              onChange={(e) => setPolicyAgreed(e.target.checked)}
              className="mt-0.5 h-5 w-5 shrink-0 accent-[#8B2635]"
            />
            <span className="space-y-1 text-[15px] leading-relaxed text-stone-900">
              <span className="block font-medium">{t('booking:policyAgreeTitle')}</span>
              <span className="block text-stone-700">
                {t('booking:policyAgreeSub')}{' '}
                <button
                  type="button"
                  data-testid="open-policy-modal"
                  onClick={(e) => {
                    e.preventDefault();
                    setShowPolicyModal(true);
                  }}
                  className="font-semibold text-[#8B2635] underline underline-offset-2 hover:text-[#711E2A]"
                >
                  {t('booking:viewFullPolicy')}
                </button>
              </span>
            </span>
          </label>
        </div>

        {isGroup && providers.length > 1 && (
          <fieldset data-testid="payment-provider-choice" className="space-y-2 rounded-xl border border-[#E7E2DA] bg-[#FAF8F5] p-3.5">
            <legend className="px-1 text-xs font-semibold text-stone-800">{t('booking:paymentMethodLabel')}</legend>
            <div className="flex flex-col gap-2 sm:flex-row">
              {providers.map((code) => (
                <label
                  key={code}
                  className={`flex min-h-11 flex-1 cursor-pointer items-center gap-2 rounded-lg border bg-white px-3 py-2 text-sm ${
                    paymentProvider === code ? 'border-[#8B2635] font-semibold text-[#8B2635]' : 'border-stone-200 text-stone-700'
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentProvider"
                    data-testid={`payment-provider-${code}`}
                    checked={paymentProvider === code}
                    onChange={() => setChosenProvider(code)}
                    className="accent-[#8B2635]"
                  />
                  {t(`booking:paymentMethod_${code}`)}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {isGroup && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5">
            <label className="flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                data-testid="group-deposit-consent"
                checked={groupAgreed}
                onChange={(e) => setGroupAgreed(e.target.checked)}
                className="mt-0.5 h-5 w-5 shrink-0 accent-[#8B2635]"
              />
              <span className="space-y-1.5 text-[15px] leading-relaxed text-amber-950">
                <span className="block font-semibold">{t('booking:groupConsentTitle', { amount: depositEstimate })}</span>
                <span className="block">{t('booking:groupConsentRelease')}</span>
                <span className="block">{t('booking:groupConsentPenalty')}</span>
                <span className="block">{t('booking:groupConsentPaxDate')}</span>
              </span>
            </label>
          </div>
        )}

        <TurnstileBox onToken={setTurnstileToken} resetSignal={resetSignal} />
        {!session.ready && <TurnstileBox onToken={session.onToken} resetSignal={session.resetSignal} />}

        {normalizedEmailPreview && (
          <p
            data-testid="email-submit-preview"
            className="flex flex-wrap items-center justify-center gap-1.5 text-center text-sm text-stone-700"
          >
            <Mail className="h-3.5 w-3.5 shrink-0 text-[#8B2635]" aria-hidden="true" />
            <span>{t('booking:emailPreviewPrefix')}</span>
            <strong className="font-mono font-semibold text-stone-900">
              {normalizedEmailPreview}
            </strong>
          </p>
        )}

      </form>

      <SelectionBar branchName={branchName} date={date} slotTime={slotTime} pax={pax}>
        <button
          type="submit"
          form={formId}
          disabled={submitting || !formComplete || !turnstileToken}
          className={`${CTA_BTN} inline-flex items-center justify-center gap-2`}
        >
          {(submitting || securityChecking) && (
            <Loader2 className="h-4 w-4 shrink-0 motion-safe:animate-spin" aria-hidden="true" />
          )}
          {submitting
            ? t('booking:submitting')
            : securityChecking
              ? t('booking:securityChecking')
              : isGroup
                ? t('booking:continueToDeposit', { amount: depositEstimate })
                : t('booking:confirmReservation')}
        </button>
      </SelectionBar>

      {/* Creating the reservation can take a few seconds: dim the page so it clearly reads as working. */}
      {submitting && (
        <div
          role="status"
          data-testid="step3-submitting-overlay"
          className="fixed inset-0 z-40 flex items-center justify-center bg-white/70"
        >
          <p className="flex items-center gap-3 rounded-2xl border border-[#E7E2DA] bg-white px-6 py-4 text-base font-semibold text-stone-800 shadow-lg">
            <Loader2 className="h-6 w-6 text-[#8B2635] motion-safe:animate-spin" aria-hidden="true" />
            {t('booking:submitting')}
          </p>
        </div>
      )}

      {showPolicyModal && (
        <Modal
          labelledBy={policyTitleId}
          onClose={() => setShowPolicyModal(false)}
          testId="policy-modal"
          panelClassName="max-h-[85vh] max-w-lg overflow-y-auto"
        >
          <div>
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <h2 id={policyTitleId} className="text-base font-bold text-stone-900">
                {t('booking:policyModalTitle')}
              </h2>
              <span className="font-mono text-[11px] text-stone-400">{POLICY_VERSION}</span>
            </div>
            <div className="mt-4 space-y-4">
              {(
                t('booking:policySections', { returnObjects: true }) as Array<{
                  title: string;
                  body: string;
                }>
              ).map((sec) => (
                <div key={sec.title} className="space-y-1">
                  <h3 className="text-sm font-bold text-stone-900">{sec.title}</h3>
                  <p className="text-sm leading-relaxed text-stone-700">{sec.body}</p>
                </div>
              ))}
            </div>
            <div className="mt-5 flex justify-end gap-2 border-t border-stone-100 pt-4">
              <button
                type="button"
                onClick={() => {
                  setPolicyAgreed(true);
                  setShowPolicyModal(false);
                }}
                className="min-h-12 rounded-xl bg-[#8B2635] px-5 py-2 text-base font-semibold text-white hover:bg-[#711E2A]"
              >
                {t('common:close')}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </section>
  );
}
