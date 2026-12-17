import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../../src/i18n';
import { clockOffsetFrom } from '../../src/api/queries';
import {
  clearPendingPayment,
  countdownAnnouncementKey,
  formatCountdown,
  loadPendingPayment,
  remainingMs,
  savePendingPayment,
  Step4DepositPayPal,
  type PendingDepositData,
} from '../../src/features/booking/Step4DepositPayPal';
import { addDaysYmd, getTodayKst } from '../../src/utils/kst';
import { calcDepositUsd } from '../../src/utils/policy';

function pending(overrides: Partial<PendingDepositData> = {}): PendingDepositData {
  return {
    reservationCode: 'WBJ-GRP001',
    branchSlug: 'myeongdong-central',
    depositAmountUsd: 200,
    paymentExpiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
    orderId: 'ORDER-1',
    clockOffsetMs: 0,
    summary: {
      reservationCode: 'WBJ-GRP001',
      branchName: 'Central',
      address: 'Seoul',
      googleMapLink: null,
      reservedDate: addDaysYmd(getTodayKst(), 10),
      slotTime: '18:00',
      pax: 25,
      guestName: 'Jane Doe',
      guestEmail: 'jane@gmail.com',
      guestPhone: '+14155550199',
      notes: null,
    },
    ...overrides,
  };
}

describe('calcDepositUsd', () => {
  it('follows the tiered group deposit table', () => {
    expect(calcDepositUsd(8)).toBe(0);
    expect(calcDepositUsd(9)).toBe(100);
    expect(calcDepositUsd(19)).toBe(100);
    expect(calcDepositUsd(20)).toBe(200);
    expect(calcDepositUsd(29)).toBe(200);
    expect(calcDepositUsd(30)).toBe(300);
    expect(calcDepositUsd(79)).toBe(700);
  });
});

describe('clock offset and pending payment storage', () => {
  beforeEach(() => clearPendingPayment());

  it('derives the server clock offset from the Date header, 0 when unreadable', () => {
    const now = Date.parse('2026-12-05T00:00:00Z');
    const res = new Response(null, { headers: { date: 'Sat, 05 Dec 2026 00:10:00 GMT' } });
    expect(clockOffsetFrom(res, now)).toBe(10 * 60_000);
    expect(clockOffsetFrom(new Response(null), now)).toBe(0);
  });

  it('corrects the remaining time with the offset', () => {
    const now = Date.now();
    const p = pending({ paymentExpiresAt: new Date(now + 15 * 60_000).toISOString(), clockOffsetMs: 10 * 60_000 });
    expect(Math.round(remainingMs(p, now) / 60_000)).toBe(5);
  });

  it('restores a live pending payment and drops an expired one', () => {
    const live = pending();
    savePendingPayment(live);
    expect(loadPendingPayment()?.orderId).toBe('ORDER-1');

    savePendingPayment(pending({ paymentExpiresAt: new Date(Date.now() - 1000).toISOString() }));
    expect(loadPendingPayment()).toBeNull();
    expect(sessionStorage.getItem('wbj_pending_payment')).toBeNull();
  });
});

describe('Step4DepositPayPal', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    document.getElementById('paypal-js-sdk')?.remove();
  });

  it('keeps the stub pay button disabled until the penalty consent is checked', () => {
    vi.stubEnv('VITE_PAYPAL_CLIENT_ID', '');
    render(<Step4DepositPayPal pending={pending()} onAuthorized={vi.fn()} onExpired={vi.fn()} onBack={vi.fn()} />);
    const pay = screen.getByTestId('sandbox-paypal-authorize-btn');
    expect(pay).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByTestId('penalty-table')).toBeInTheDocument();
    expect(screen.queryByTestId('penalty-window-warning')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('deposit-consent'));
    expect(pay).not.toHaveAttribute('aria-disabled', 'true');
  });

  it('shows a configuration error, never a substitute pay button, when the Stripe key is missing', () => {
    vi.stubEnv('VITE_STRIPE_PUBLISHABLE_KEY', '');
    render(<Step4DepositPayPal pending={pending({ stripeClientSecret: 'pi_1_secret_x' })} onAuthorized={vi.fn()} onExpired={vi.fn()} onBack={vi.fn()} />);
    expect(screen.getByTestId('payment-config-error')).toBeInTheDocument();
    expect(screen.queryByTestId('sandbox-paypal-authorize-btn')).not.toBeInTheDocument();
  });

  it('falls back inside the re-authorization dialog and keeps the dialog labelled', () => {
    vi.stubEnv('VITE_STRIPE_PUBLISHABLE_KEY', 'pk_test_unit');
    vi.stubGlobal('Stripe', () => {
      throw new Error('stripe boom');
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      render(
        <div role="dialog" aria-labelledby="reauth-title">
          <Step4DepositPayPal
            pending={pending({ stripeClientSecret: 'pi_1_secret_x' })}
            modalTitleId="reauth-title"
            modalTitle="Update Card"
            onAuthorized={vi.fn()}
            onExpired={vi.fn()}
            onBack={vi.fn()}
          />
        </div>,
      );
      expect(screen.getByTestId('payment-error-fallback')).toBeInTheDocument();
      expect(screen.getByRole('dialog', { name: 'Update Card' })).toBeInTheDocument();
    } finally {
      vi.unstubAllGlobals();
      vi.mocked(console.error).mockRestore();
    }
  });

  it('shows no 29-day hold notice, PayPal or Stripe', () => {
    // The hold only has to last until the visit + 1 day, so the maximum hold period is not shown.
    vi.stubEnv('VITE_PAYPAL_CLIENT_ID', '');
    const { unmount } = render(
      <Step4DepositPayPal pending={pending()} onAuthorized={vi.fn()} onExpired={vi.fn()} onBack={vi.fn()} />,
    );
    expect(screen.queryByText(/29 days/)).not.toBeInTheDocument();
    unmount();
    vi.stubEnv('VITE_STRIPE_PUBLISHABLE_KEY', '');
    render(
      <Step4DepositPayPal pending={pending({ stripeClientSecret: 'pi_1_secret_x' })} onAuthorized={vi.fn()} onExpired={vi.fn()} onBack={vi.fn()} />,
    );
    expect(screen.queryByText(/29 days/)).not.toBeInTheDocument();
  });

  it('warns when the visit date is already inside the D-2 penalty window', () => {
    vi.stubEnv('VITE_PAYPAL_CLIENT_ID', '');
    const p = pending();
    p.summary.reservedDate = addDaysYmd(getTodayKst(), 1);
    render(<Step4DepositPayPal pending={p} onAuthorized={vi.fn()} onExpired={vi.fn()} onBack={vi.fn()} />);
    expect(screen.getByTestId('penalty-window-warning')).toBeInTheDocument();
  });

  it('shows a retry when the PayPal SDK fails to load and loads it again', () => {
    vi.stubEnv('VITE_PAYPAL_CLIENT_ID', 'sandbox-client');
    render(<Step4DepositPayPal pending={pending()} onAuthorized={vi.fn()} onExpired={vi.fn()} onBack={vi.fn()} />);
    const first = document.getElementById('paypal-js-sdk') as HTMLScriptElement;
    expect(first.src).toContain('client-id=sandbox-client');
    fireEvent.error(first);

    fireEvent.click(screen.getByRole('button', { name: 'Retry Loading Payment Form' }));
    const second = document.getElementById('paypal-js-sdk');
    expect(second).not.toBeNull();
    expect(second).not.toBe(first);
    expect(screen.queryByTestId('paypal-sdk-error')).not.toBeInTheDocument();
  });

  it('renders only the card button and shows our own pay button while the inline card form is open', () => {
    vi.stubEnv('VITE_PAYPAL_CLIENT_ID', 'sandbox-client');
    let resize: (h: number) => void = () => {};
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(cb: (e: Array<{ contentRect: { height: number } }>) => void) {
          resize = (h) => act(() => cb([{ contentRect: { height: h } }]));
        }
        observe() {}
        disconnect() {}
      },
    );
    const submitCardForm = vi.fn(() => Promise.resolve());
    const Buttons = vi.fn(() => ({ render: () => Promise.resolve(), submitCardForm }));
    vi.stubGlobal('paypal', { Buttons });
    try {
      render(<Step4DepositPayPal pending={pending()} onAuthorized={vi.fn()} onExpired={vi.fn()} onBack={vi.fn()} />);
      expect(Buttons).toHaveBeenCalledWith(expect.objectContaining({ fundingSource: 'card' }));
      expect(screen.queryByTestId('card-submit-btn')).not.toBeInTheDocument();
      resize(386); // PayPal's loading spinner
      expect(screen.queryByTestId('card-submit-btn')).not.toBeInTheDocument();
      resize(659);
      // Our own pay button replaces PayPal's: blocked until consent, then submits the card form.
      expect(Buttons).toHaveBeenCalledWith(expect.objectContaining({ hideSubmitButtonForCardForm: true }));
      fireEvent.click(screen.getByTestId('card-submit-btn'));
      expect(submitCardForm).not.toHaveBeenCalled();
      fireEvent.click(screen.getByTestId('deposit-consent'));
      fireEvent.click(screen.getByTestId('card-submit-btn'));
      expect(submitCardForm).toHaveBeenCalledTimes(1);
      resize(48);
      expect(screen.queryByTestId('card-submit-btn')).not.toBeInTheDocument();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('counts down and, at 00:00, swaps the payment controls for a start-again message', () => {
    vi.useFakeTimers();
    try {
      const onExpired = vi.fn();
      render(
        <Step4DepositPayPal
          pending={pending({ paymentExpiresAt: new Date(Date.now() + 61_000).toISOString() })}
          onAuthorized={vi.fn()}
          onExpired={onExpired}
          onBack={vi.fn()}
        />,
      );
      // Sticky selection bar (not urgent above 1 min): it takes space in the flow, so it covers nothing.
      const bar = screen.getByTestId('deposit-timer-bar');
      expect(bar).toHaveClass('sticky');
      expect(bar).not.toHaveAttribute('data-urgent');
      expect(screen.getByTestId('deposit-timer')).toHaveTextContent('01:01');
      expect(screen.getByTestId('deposit-timer-announcement')).toHaveTextContent('2 minutes left');
      act(() => vi.advanceTimersByTime(2000));
      expect(screen.getByTestId('deposit-timer-announcement')).toHaveTextContent('1 minute left');
      expect(screen.getByTestId('deposit-timer-bar')).toHaveAttribute('data-urgent', 'true');
      act(() => vi.advanceTimersByTime(60_000));
      // Expired: the bar goes away; the expired alert takes over.
      expect(screen.queryByTestId('deposit-timer-bar')).not.toBeInTheDocument();
      expect(screen.getByTestId('deposit-expired')).toHaveTextContent('Nothing was charged');
      expect(screen.queryByTestId('sandbox-paypal-authorize-btn')).not.toBeInTheDocument();
      expect(screen.queryByTestId('deposit-consent')).not.toBeInTheDocument();
      expect(onExpired).not.toHaveBeenCalled();
      fireEvent.click(screen.getByTestId('deposit-restart-btn'));
      expect(onExpired).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('countdown helpers', () => {
  it('formats mm:ss and never goes negative', () => {
    expect(formatCountdown(600)).toBe('10:00');
    expect(formatCountdown(65.9)).toBe('01:05');
    expect(formatCountdown(0)).toBe('00:00');
    expect(formatCountdown(-3)).toBe('00:00');
  });

  it('announces only at the 5 / 2 / 1 minute thresholds', () => {
    expect(countdownAnnouncementKey(301)).toBeNull();
    expect(countdownAnnouncementKey(300)).toBe('booking:timerFiveMinutes');
    expect(countdownAnnouncementKey(121)).toBe('booking:timerFiveMinutes');
    expect(countdownAnnouncementKey(120)).toBe('booking:timerTwoMinutes');
    expect(countdownAnnouncementKey(60)).toBe('booking:timerOneMinute');
    expect(countdownAnnouncementKey(0)).toBeNull();
  });
});
