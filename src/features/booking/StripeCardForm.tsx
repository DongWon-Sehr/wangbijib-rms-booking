import { Loader2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

interface StripeElement {
  mount: (el: HTMLElement) => void;
  destroy: () => void;
}
interface StripeElements {
  create: (type: 'payment') => StripeElement;
}
interface StripeInstance {
  elements: (opts: { clientSecret: string; locale?: string }) => StripeElements;
  confirmPayment: (opts: { elements: StripeElements; redirect: 'if_required' }) => Promise<{
    error?: { message?: string };
    paymentIntent?: { id: string; status: string };
  }>;
  confirmSetup: (opts: { elements: StripeElements; redirect: 'if_required' }) => Promise<{
    error?: { message?: string };
    setupIntent?: { id: string; status: string };
  }>;
}
declare global {
  interface Window {
    Stripe?: (publishableKey: string) => StripeInstance;
  }
}

const STRIPE_SDK_ID = 'stripe-js-sdk';

/** Stripe Elements knows 'zh' (Simplified) and 'zh-TW' (Traditional), not our zh-Hans / zh-Hant tags. */
export function stripeLocale(lang: string): string {
  return ({ 'zh-Hans': 'zh', 'zh-Hant': 'zh-TW' } as Record<string, string>)[lang] ?? lang;
}

interface StripeCardFormProps {
  publishableKey: string;
  clientSecret: string;
  amount: number;
  consented: boolean;
  /** Focuses the consent box and returns false when it is not checked yet. */
  requireConsent: () => boolean;
  /** The card hold (or, save-only, the saved card) exists at Stripe: the API can confirm the reservation. */
  onHeld: (intentId: string) => void;
}

/** Stripe card entry for the deposit hold: Stripe.js is loaded only here, and the card never touches our pages. */
export function StripeCardForm({ publishableKey, clientSecret, amount, consented, requireConsent, onHeld }: StripeCardFormProps) {
  const { t, i18n } = useTranslation(['booking']);
  const mountRef = useRef<HTMLDivElement>(null);
  const stripeRef = useRef<{ stripe: StripeInstance; elements: StripeElements } | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [ready, setReady] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Errors in Stripe.js's onload callback happen outside React; rethrowing them in render reaches the payment boundary.
  const [, setCrash] = useState<null>(null);
  // Save-only checkout (hold placed later by the server): the secret belongs to a SetupIntent.
  const saveOnly = clientSecret.startsWith('seti_');

  useEffect(() => {
    let cancelled = false;
    let element: StripeElement | null = null;
    const mount = () => {
      if (cancelled || !window.Stripe || !mountRef.current) return;
      const stripe = window.Stripe(publishableKey);
      const elements = stripe.elements({ clientSecret, locale: stripeLocale(i18n.language) });
      element = elements.create('payment');
      element.mount(mountRef.current);
      stripeRef.current = { stripe, elements };
      setReady(true);
    };
    if (window.Stripe) {
      mount();
    } else {
      document.getElementById(STRIPE_SDK_ID)?.remove();
      const script = document.createElement('script');
      script.id = STRIPE_SDK_ID;
      script.src = 'https://js.stripe.com/v3/';
      script.async = true;
      script.onload = () => {
        try {
          mount();
        } catch (e) {
          setCrash(() => {
            throw e;
          });
        }
      };
      script.onerror = () => {
        if (!cancelled) setFailed(true);
      };
      document.body.appendChild(script);
    }
    return () => {
      cancelled = true;
      element?.destroy();
      stripeRef.current = null;
    };
  }, [publishableKey, clientSecret, attempt, i18n.language]);

  async function submit() {
    const s = stripeRef.current;
    if (!s || submitting || !requireConsent()) return;
    setError(null);
    setSubmitting(true);
    // 3-D Secure runs in Stripe's own overlay; nothing redirects for cards.
    const opts = { elements: s.elements, redirect: 'if_required' } as const;
    const res: { error?: { message?: string }; intentId?: string } = await (saveOnly
      ? s.stripe.confirmSetup(opts).then((r) => ({ error: r.error, intentId: r.setupIntent?.status === 'succeeded' ? r.setupIntent.id : undefined }))
      : s.stripe.confirmPayment(opts).then((r) => ({ error: r.error, intentId: r.paymentIntent?.status === 'requires_capture' ? r.paymentIntent.id : undefined }))
    ).catch(() => ({ error: {} }));
    if (res.intentId) {
      onHeld(res.intentId);
      return;
    }
    setSubmitting(false);
    // Stripe's message is already in the guest's language (card declined, incomplete number, ...).
    setError(res.error?.message || t('booking:cardCheckoutError'));
  }

  if (failed) {
    return (
      <div role="alert" data-testid="stripe-sdk-error" className="space-y-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800">
        <p>{t('booking:paymentFormLoadFailed')}</p>
        <button
          type="button"
          onClick={() => {
            setFailed(false);
            setAttempt((n) => n + 1);
          }}
          className="min-h-10 rounded-lg bg-[#8B2635] px-4 py-2 font-semibold text-white"
        >
          {t('booking:paymentFormRetry')}
        </button>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <div ref={mountRef} data-testid="stripe-card-element" className={`min-h-[48px] transition ${consented ? '' : 'opacity-40 grayscale'}`} />
      {error && (
        <div role="alert" data-testid="stripe-card-error" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
          {error}
        </div>
      )}
      {ready && (
        <button
          type="button"
          data-testid="card-submit-btn"
          aria-disabled={!consented || submitting}
          onClick={() => void submit()}
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#8B2635] px-4 py-3 text-sm font-bold text-white hover:bg-[#711E2A] aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
        >
          {submitting && <Loader2 className="h-4 w-4 shrink-0 motion-safe:animate-spin" aria-hidden="true" />}
          {saveOnly ? t('booking:saveCardButton') : t('booking:authorizeHoldButton', { amount })}
        </button>
      )}
    </div>
  );
}
