import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ApiError } from '../../api/client';
import { lookupReservation, resendManageLinks } from '../../api/queries';
import { PhoneInput } from '../../components/ui/PhoneInput';
import { TurnstileBox } from '../../components/ui/TurnstileBox';
import { isValidE164, toE164 } from '../../utils/phone';

export function FindReservationPage() {
  const { t } = useTranslation(['manage', 'booking', 'errors', 'common']);
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const initialTab = searchParams.get('tab') === 'resend' ? 'resend' : 'lookup';
  const [tab, setTab] = useState<'lookup' | 'resend'>(initialTab);

  // Lookup tab state
  const [code, setCode] = useState('');
  const [method, setMethod] = useState<'email' | 'phone'>('email');
  const [email, setEmail] = useState('');
  const [dialCode, setDialCode] = useState('+1');
  const [localPhone, setLocalPhone] = useState('');
  const [lookupToken, setLookupToken] = useState('');
  const [lookupReset, setLookupReset] = useState(0);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);

  // Resend tab state
  const [resendEmail, setResendEmail] = useState('');
  const [resendToken, setResendToken] = useState('');
  const [resendReset, setResendReset] = useState(0);
  const [resendError, setResendError] = useState<string | null>(null);
  const [resendDoneMsg, setResendDoneMsg] = useState<string | null>(null);
  const [resendLoading, setResendLoading] = useState(false);

  // Turnstile tokens are single-use: drop the spent one at once so the button waits for the fresh one.
  const resetLookupToken = () => {
    setLookupToken('');
    setLookupReset((n) => n + 1);
  };
  const resetResendToken = () => {
    setResendToken('');
    setResendReset((n) => n + 1);
  };

  const switchTab = (next: 'lookup' | 'resend') => {
    setTab(next);
    setSearchParams(next === 'resend' ? { tab: 'resend' } : {});
  };

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLookupError(null);
    const e164 = method === 'phone' ? toE164(dialCode, localPhone) : undefined;
    if (method === 'phone' && (!e164 || !isValidE164(e164))) {
      setLookupError(t('errors:VALIDATION_ERROR'));
      return;
    }

    if (!lookupToken) return;
    setLookupLoading(true);
    try {
      const data = await lookupReservation({
        reservationCode: code.trim().toUpperCase(),
        ...(method === 'email' ? { guestEmail: email.trim().toLowerCase() } : { guestPhone: e164 }),
        turnstileToken: lookupToken,
      });
      navigate(`/r/${data.manageToken}`);
    } catch (err) {
      if (err instanceof ApiError) {
        setLookupError(t(`errors:${err.code}`, { defaultValue: err.message }));
      } else {
        setLookupError(t('errors:INTERNAL_ERROR'));
      }
    } finally {
      resetLookupToken();
      setLookupLoading(false);
    }
  };

  const handleResend = async (e: React.FormEvent) => {
    e.preventDefault();
    setResendError(null);
    setResendDoneMsg(null);
    if (!resendToken) return;
    setResendLoading(true);
    try {
      await resendManageLinks({
        guestEmail: resendEmail.trim().toLowerCase(),
        turnstileToken: resendToken,
      });
      setResendDoneMsg(t('manage:resendSent'));
    } catch (err) {
      if (err instanceof ApiError) {
        setResendError(t(`errors:${err.code}`, { defaultValue: err.message }));
      } else {
        setResendError(t('errors:INTERNAL_ERROR'));
      }
    } finally {
      resetResendToken();
      setResendLoading(false);
    }
  };

  return (
    <main className="mx-auto max-w-lg space-y-5 px-4 py-8">
      <h1 className="text-2xl font-bold tracking-tight text-stone-900">{t('manage:findTitle')}</h1>

      <div className="grid grid-cols-2 rounded-xl border border-[#E7E2DA] bg-stone-100 p-1">
        <button
          type="button"
          onClick={() => switchTab('lookup')}
          className={`min-h-10 rounded-lg text-xs font-semibold transition sm:text-sm ${
            tab === 'lookup' ? 'bg-white text-[#8B2635] shadow-xs' : 'text-stone-600'
          }`}
        >
          {t('manage:tabLookup')}
        </button>
        <button
          type="button"
          onClick={() => switchTab('resend')}
          className={`min-h-10 rounded-lg text-xs font-semibold transition sm:text-sm ${
            tab === 'resend' ? 'bg-white text-[#8B2635] shadow-xs' : 'text-stone-600'
          }`}
        >
          {t('manage:tabResend')}
        </button>
      </div>

      {tab === 'lookup' ? (
        <form
          onSubmit={handleLookup}
          className="space-y-4 rounded-2xl border border-[#E7E2DA] bg-white p-5 shadow-xs"
        >
          {lookupError && (
            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
              {lookupError}
            </div>
          )}

          <div>
            <label htmlFor="lookup-code" className="block text-sm font-semibold text-stone-800">
              {t('manage:reservationCodeLabel')} *
            </label>
            <input
              id="lookup-code"
              type="text"
              required
              placeholder="WBJ-A3F9KX"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="mt-1 h-11 w-full rounded-xl border border-stone-200 px-3 font-mono text-base uppercase sm:text-sm outline-none focus:border-[#8B2635]"
            />
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setMethod('email')}
              className={`min-h-10 flex-1 rounded-xl border text-xs font-semibold ${
                method === 'email'
                  ? 'border-[#8B2635] bg-[#8B2635]/5 text-[#8B2635]'
                  : 'border-stone-200 text-stone-600'
              }`}
            >
              {t('manage:lookupMethodEmail')}
            </button>
            <button
              type="button"
              onClick={() => setMethod('phone')}
              className={`min-h-10 flex-1 rounded-xl border text-xs font-semibold ${
                method === 'phone'
                  ? 'border-[#8B2635] bg-[#8B2635]/5 text-[#8B2635]'
                  : 'border-stone-200 text-stone-600'
              }`}
            >
              {t('manage:lookupMethodPhone')}
            </button>
          </div>

          {method === 'email' ? (
            <div>
              <label htmlFor="lookup-email" className="block text-sm font-semibold text-stone-800">
                {t('booking:guestEmailLabel')} *
              </label>
              <input
                id="lookup-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 h-11 w-full rounded-xl border border-stone-200 px-3 text-base outline-none sm:text-sm focus:border-[#8B2635]"
              />
            </div>
          ) : (
            <div>
              <label htmlFor="lookup-phone" className="block text-sm font-semibold text-stone-800">
                {t('booking:guestPhoneLabel')} *
              </label>
              <div className="mt-1">
                <PhoneInput
                  id="lookup-phone"
                  required
                  dialCode={dialCode}
                  localPhone={localPhone}
                  onChangeDialCode={setDialCode}
                  onChangeLocalPhone={setLocalPhone}
                />
              </div>
            </div>
          )}

          <TurnstileBox onToken={setLookupToken} resetSignal={lookupReset} />

          <button
            type="submit"
            disabled={lookupLoading || !lookupToken}
            className="min-h-11 w-full rounded-xl bg-[#8B2635] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#711E2A] disabled:bg-stone-300"
          >
            {lookupLoading || !lookupToken ? t('common:loading') : t('manage:findButton')}
          </button>
        </form>
      ) : (
        <form
          onSubmit={handleResend}
          className="space-y-4 rounded-2xl border border-[#E7E2DA] bg-white p-5 shadow-xs"
        >
          {resendError && (
            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
              {resendError}
            </div>
          )}
          {resendDoneMsg && (
            <div
              role="status"
              data-testid="resend-success"
              className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900"
            >
              {resendDoneMsg}
            </div>
          )}

          <div>
            <label htmlFor="resend-email" className="block text-sm font-semibold text-stone-800">
              {t('booking:guestEmailLabel')} *
            </label>
            <input
              id="resend-email"
              type="email"
              required
              value={resendEmail}
              onChange={(e) => setResendEmail(e.target.value)}
              className="mt-1 h-11 w-full rounded-xl border border-stone-200 px-3 text-base outline-none sm:text-sm focus:border-[#8B2635]"
            />
          </div>

          <TurnstileBox onToken={setResendToken} resetSignal={resendReset} />

          <button
            type="submit"
            disabled={resendLoading || !resendToken}
            className="min-h-11 w-full rounded-xl bg-[#8B2635] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#711E2A] disabled:bg-stone-300"
          >
            {resendLoading || !resendToken ? t('common:loading') : t('manage:resendButton')}
          </button>
        </form>
      )}
    </main>
  );
}
