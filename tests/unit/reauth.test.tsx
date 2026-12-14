import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../../src/i18n';
import { ApiError } from '../../src/api/client';
import * as queries from '../../src/api/queries';
import type { ManageDetail, ReauthorizationData } from '../../src/api/queries';
import {
  AdditionalDepositModal,
  clearPendingReauth,
  loadPendingReauth,
  savePendingReauth,
} from '../../src/features/manage/AdditionalDepositModal';
import { addDaysYmd, getTodayKst } from '../../src/utils/kst';
import { needsDateReauth } from '../../src/utils/policy';

function reauth(overrides: Partial<ReauthorizationData> = {}): ReauthorizationData {
  return {
    requiresAdditionalDeposit: true,
    reauthorizationReason: 'PAX_INCREASE',
    reservationCode: 'WBJ-GRP001',
    currentAuthorizedTotalUsd: 100,
    newDepositAmountUsd: 200,
    paymentExpiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
    pendingChanges: { reservedDate: addDaysYmd(getTodayKst(), 10), slotTime: '19:00', pax: 22, notes: null },
    paypal: { orderId: 'ORDER-RE1', currency: 'USD', amount: '200.00' },
    stripe: null,
    ...overrides,
  };
}

const detail = {
  reservationCode: 'WBJ-GRP001',
  branch: { slug: 'central', address: 'Seoul', googleMapLink: null },
  guestName: 'Jane Doe',
  guestEmail: 'jane@gmail.com',
  guestPhone: '+14155550199',
} as unknown as ManageDetail;

describe('needsDateReauth', () => {
  it('compares (new date + 2 days) 04:00 KST with the hold expiry', () => {
    // 2026-12-24 + 2 days 04:00 KST = 2026-12-25T19:00:00Z
    expect(needsDateReauth('2026-12-24', '2026-12-25T19:00:00.000Z')).toBe(false);
    expect(needsDateReauth('2026-12-24', '2026-12-25T18:59:59.000Z')).toBe(true);
    expect(needsDateReauth('2026-12-24', null)).toBe(false);
  });
});

describe('pending re-authorization storage', () => {
  beforeEach(() => clearPendingReauth());

  it('restores only for the same token while the TTL runs', () => {
    savePendingReauth({ token: 'tok-1', reauth: reauth(), clockOffsetMs: 0 });
    expect(loadPendingReauth('tok-2')).toBeNull();
    savePendingReauth({ token: 'tok-1', reauth: reauth(), clockOffsetMs: 0 });
    expect(loadPendingReauth('tok-1')?.reauth.paypal?.orderId).toBe('ORDER-RE1');

    savePendingReauth({
      token: 'tok-1',
      reauth: reauth({ paymentExpiresAt: new Date(Date.now() - 1000).toISOString() }),
      clockOffsetMs: 0,
    });
    expect(loadPendingReauth('tok-1')).toBeNull();
    expect(sessionStorage.getItem('wbj_pending_reauth')).toBeNull();
  });
});

describe('AdditionalDepositModal', () => {
  beforeEach(() => vi.stubEnv('VITE_PAYPAL_CLIENT_ID', ''));
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  const renderModal = (props: Partial<Parameters<typeof AdditionalDepositModal>[0]> = {}) => {
    const handlers = { onAuthorized: vi.fn(), onExpired: vi.fn(), onClose: vi.fn(), onAuthorizeError: vi.fn(() => false) };
    render(
      <AdditionalDepositModal
        pending={{ token: 'tok-1', reauth: reauth(), clockOffsetMs: 0 }}
        detail={detail}
        branchName="Central"
        {...handlers}
        {...props}
      />,
    );
    return handlers;
  };

  it('shows current -> new amounts with the release sentence, policy collapsed, and authorizes the new order', async () => {
    const spy = vi.spyOn(queries, 'authorizeAdditionalDeposit').mockResolvedValue({} as never);
    const h = renderModal();
    expect(screen.getByRole('dialog', { name: 'Update Deposit Hold' })).toBeInTheDocument();
    expect(screen.getByTestId('reauth-current')).toHaveTextContent('$100');
    expect(screen.getByTestId('reauth-new')).toHaveTextContent('$200');
    expect(screen.getByTestId('reauth-summary')).toHaveTextContent(
      'Once the new $200 USD hold is approved, your current $100 USD hold is released right away — it is never charged.',
    );
    expect(screen.getByText('I agree to the cancellation policy and a $200 USD temporary hold on my card.')).toBeInTheDocument();
    // No duplicate code/amount block; the long notice and penalty table sit in a closed disclosure.
    expect(screen.queryByTestId('deposit-amount')).not.toBeInTheDocument();
    expect(screen.getByTestId('policy-disclosure')).not.toHaveAttribute('open');
    expect(screen.getByTestId('policy-disclosure')).toContainElement(screen.getByTestId('penalty-table'));

    const pay = screen.getByTestId('sandbox-paypal-authorize-btn');
    expect(pay).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(screen.getByTestId('deposit-consent'));
    fireEvent.click(pay);
    await waitFor(() => expect(h.onAuthorized).toHaveBeenCalled());
    expect(spy).toHaveBeenCalledWith('tok-1', 'ORDER-RE1', expect.stringMatching(/^[0-9a-f-]{36}$/));
  });

  it('shows the one-line penalty-window warning when the new visit date is within 2 days', () => {
    renderModal({
      pending: {
        token: 'tok-1',
        reauth: reauth({ pendingChanges: { reservedDate: addDaysYmd(getTodayKst(), 1), slotTime: '19:00', pax: 22, notes: null } }),
        clockOffsetMs: 0,
      },
    });
    expect(screen.getByTestId('penalty-window-warning')).toHaveTextContent(
      "Your visit is within 2 days: cancelling now is charged 50–100%, and the date can't be changed online.",
    );
  });

  it('uses the same short release sentence for a date-expiry re-authorization', () => {
    renderModal({ pending: { token: 'tok-1', reauth: reauth({ reauthorizationReason: 'DATE_EXPIRY' }), clockOffsetMs: 0 } });
    expect(screen.getByTestId('reauth-summary')).toHaveTextContent('released right away');
  });

  it('lets the caller handle errors; PAYMENT_TTL_EXPIRED shows the expired state, then onExpired', async () => {
    const spy = vi.spyOn(queries, 'authorizeAdditionalDeposit');
    spy.mockRejectedValueOnce(new ApiError(502, 'PAYMENT_PROVIDER_ERROR', 'down'));
    const h = renderModal();
    fireEvent.click(screen.getByTestId('deposit-consent'));
    fireEvent.click(screen.getByTestId('sandbox-paypal-authorize-btn'));
    await waitFor(() => expect(h.onAuthorizeError).toHaveBeenCalled());
    expect(await screen.findByText(/could not load the payment screen/)).toBeInTheDocument();

    spy.mockRejectedValueOnce(new ApiError(409, 'PAYMENT_TTL_EXPIRED', 'expired'));
    fireEvent.click(screen.getByTestId('sandbox-paypal-authorize-btn'));
    fireEvent.click(await screen.findByTestId('deposit-restart-btn'));
    expect(h.onExpired).toHaveBeenCalled();
  });

  it('expires at 00:00 and closes from the Close button', async () => {
    const h = renderModal({
      pending: { token: 'tok-1', reauth: reauth({ paymentExpiresAt: new Date(Date.now() + 500).toISOString() }), clockOffsetMs: 0 },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(h.onClose).toHaveBeenCalled();
    fireEvent.click(await screen.findByTestId('deposit-restart-btn', {}, { timeout: 2500 }));
    expect(h.onExpired).toHaveBeenCalled();
  });
});
