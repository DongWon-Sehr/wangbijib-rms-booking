import { CreditCard, ShieldCheck } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '../../api/client';
import { authorizePayPalDeposit } from '../../api/queries';
import type { ConfirmedSummary } from './Step5Confirmed';

export interface PendingDepositData {
  reservationCode: string;
  depositAmountUsd: number;
  paymentExpiresAt: string;
  orderId: string;
  summary: ConfirmedSummary;
}

interface Step4DepositPayPalProps {
  pending: PendingDepositData;
  onAuthorized: (summary: ConfirmedSummary) => void;
  onExpired: () => void;
}

declare global {
  interface Window {
    paypal?: {
      Buttons: (opts: {
        style?: Record<string, unknown>;
        createOrder: () => Promise<string>;
        onApprove: (data: { orderID: string }) => Promise<void>;
        onError?: (err: unknown) => void;
      }) => { render: (el: HTMLElement) => Promise<void> };
    };
  }
}

const PAYPAL_CLIENT_ID = import.meta.env.VITE_PAYPAL_CLIENT_ID as string | undefined;

export function Step4DepositPayPal({
  pending,
  onAuthorized,
  onExpired,
}: Step4DepositPayPalProps) {
  const { i18n } = useTranslation();
  const isKo = i18n.language.startsWith('ko');
  const containerRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [authorizing, setAuthorizing] = useState(false);
  const [idemKey] = useState(() => crypto.randomUUID());
  const [secondsLeft, setSecondsLeft] = useState(() =>
    Math.max(0, Math.floor((new Date(pending.paymentExpiresAt).getTime() - Date.now()) / 1000)),
  );

  useEffect(() => {
    const id = setInterval(() => {
      const left = Math.max(
        0,
        Math.floor((new Date(pending.paymentExpiresAt).getTime() - Date.now()) / 1000),
      );
      setSecondsLeft(left);
      if (left === 0) onExpired();
    }, 1000);
    return () => clearInterval(id);
  }, [pending.paymentExpiresAt, onExpired]);

  async function finalizeAuthorize(orderId: string) {
    setError(null);
    setAuthorizing(true);
    try {
      await authorizePayPalDeposit(pending.reservationCode, orderId, idemKey);
      onAuthorized(pending.summary);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'PAYMENT_TTL_EXPIRED') {
        onExpired();
        return;
      }
      setError(err instanceof Error ? err.message : 'Authorization failed.');
    } finally {
      setAuthorizing(false);
    }
  }

  useEffect(() => {
    if (!PAYPAL_CLIENT_ID || !containerRef.current) return;
    let cancelled = false;

    const renderButtons = () => {
      if (cancelled || !window.paypal || !containerRef.current) return;
      containerRef.current.innerHTML = '';
      void window.paypal
        .Buttons({
          style: { layout: 'vertical', shape: 'rect', label: 'paypal' },
          createOrder: async () => pending.orderId,
          onApprove: async (data) => {
            await finalizeAuthorize(data.orderID || pending.orderId);
          },
          onError: () => {
            setError(
              isKo
                ? 'PayPal 결제 창 오류가 발생했습니다. 다시 시도해 주세요.'
                : 'PayPal checkout encountered an error. Please try again.',
            );
          },
        })
        .render(containerRef.current);
    };

    if (window.paypal) {
      renderButtons();
      return () => {
        cancelled = true;
      };
    }

    const script = document.createElement('script');
    script.src = `https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(PAYPAL_CLIENT_ID)}&currency=USD&intent=authorize`;
    script.async = true;
    script.onload = renderButtons;
    document.body.appendChild(script);
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending.orderId]);

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');

  return (
    <section className="mx-auto max-w-xl space-y-5 rounded-2xl border border-[#E7E2DA] bg-white p-6 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CreditCard className="h-5 w-5 text-[#8B2635]" />
          <h2 className="text-lg font-bold text-stone-900">
            {isKo ? '단체 예약 보증금 가승인 (PayPal)' : 'Group Deposit Authorization (PayPal)'}
          </h2>
        </div>
        <span className="rounded-full bg-amber-100 px-2.5 py-1 font-mono text-xs font-bold text-amber-900">
          {mins}:{secs}
        </span>
      </div>

      <div className="rounded-xl border border-stone-200 bg-stone-50 p-4 text-sm">
        <div className="flex justify-between py-1">
          <span className="text-stone-500">{isKo ? '예약번호' : 'Reservation Code'}</span>
          <span className="font-mono font-bold text-stone-900">{pending.reservationCode}</span>
        </div>
        <div className="flex justify-between py-1">
          <span className="text-stone-500">{isKo ? '보증금 가승인액' : 'Deposit Hold Amount'}</span>
          <span className="font-mono text-base font-bold text-[#8B2635]">
            ${pending.depositAmountUsd} USD
          </span>
        </div>
      </div>

      <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs text-emerald-900">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
        <p className="leading-relaxed">
          {isKo
            ? '실제 선결제가 아닌 카드 가승인(홀드)입니다. 정상 방문 시 방문일 +3일 후 자동 해제($0 청구)되며, 방문 3일 전까지 취소 시 전액 해제(0%), 2일 전 취소 시 50%, 1일 전·당일 취소 및 노쇼 시 100% 위약금이 적용됩니다.'
            : 'This is a temporary card authorization hold (not an immediate charge). Upon visiting, the hold is automatically voided ($0 charged) 3 days after your visit. Cancellation: D-3+ free (0%), D-2 50%, D-1/same-day or no-show 100%.'}
        </p>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
          {error}
        </div>
      )}

      {PAYPAL_CLIENT_ID ? (
        <div ref={containerRef} className="min-h-[48px]" />
      ) : (
        <button
          type="button"
          disabled={authorizing}
          onClick={() => void finalizeAuthorize(pending.orderId)}
          data-testid="sandbox-paypal-authorize-btn"
          className="min-h-12 w-full rounded-xl bg-[#0070BA] px-4 py-3 text-sm font-bold text-white hover:bg-[#005EA6] disabled:opacity-60"
        >
          {authorizing
            ? isKo
              ? '가승인 처리 중...'
              : 'Authorizing hold...'
            : isKo
              ? `PayPal 보증금 가승인 완료 ($${pending.depositAmountUsd} USD)`
              : `Authorize $${pending.depositAmountUsd} USD Hold with PayPal`}
        </button>
      )}
    </section>
  );
}
