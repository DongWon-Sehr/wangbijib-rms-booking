import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '../../src/i18n';
import type { ManageDetail } from '../../src/api/queries';
import { ManageDetailPage } from '../../src/features/manage/ManageDetailPage';
import { addDaysYmd, getTodayKst } from '../../src/utils/kst';
import { DEFAULT_DEPOSIT_TIERS } from '../../src/utils/policy';

// A visit a few days out, so the 2-hour pax cap and cutoffs never kick in.
const visit = addDaysYmd(getTodayKst(), 5);

const patch = vi.fn();
const detail = {
  reservationCode: 'WBJ-E2E123',
  version: 1,
  status: 'CONFIRMED',
  depositStatus: 'NA',
  reservedDate: visit,
  slotTime: '18:00',
  pax: 2,
  notes: null,
  guestName: 'Jane Doe',
  guestEmail: 'jane@gmail.com',
  guestPhone: '+14155550199',
  canModify: true,
  canCancel: true,
  modifyCutoffAt: `${visit}T07:00:00.000Z`,
  cancelCutoffAt: `${visit}T07:00:00.000Z`,
  payments: [],
  cancellationPreview: null,
  totalAuthorizedAmountUsd: 0,
  depositAmountUsd: 0,
  depositExpiresAt: null,
  transferredTo: null,
  branch: { slug: 'central', nameI18n: { en: 'Central' }, maxAdvanceDays: 60, maxPax: 38, googleMapLink: null },
} as unknown as ManageDetail;

vi.mock('../../src/api/queries', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/api/queries')>()),
  useManageDetail: () => ({ data: detail, isLoading: false, error: null, refetch: vi.fn(async () => ({ data: detail })) }),
  useAvailability: () => ({
    data: { slots: ['18:00', '19:00'].map((slotTime) => ({ slotTime, status: 'AVAILABLE' })) },
    isPlaceholderData: false,
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  }),
  useDepositPolicy: () => DEFAULT_DEPOSIT_TIERS,
  patchManageReservation: (...args: unknown[]) => patch(...args),
}));
vi.mock('../../src/api/useBookingSession', () => ({
  useBookingSession: () => ({ ready: true, error: null, ensure: vi.fn(), onToken: vi.fn(), refresh: vi.fn(), resetSignal: 0 }),
}));

function openForm() {
  render(
    <MemoryRouter initialEntries={['/r/tok-v1']}>
      <Routes>
        <Route path="/r/:token" element={<ManageDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('button', { name: '예약 변경' }));
}

describe('manage change confirmation dialog', () => {
  beforeEach(async () => {
    patch.mockReset().mockResolvedValue({ requiresAdditionalDeposit: false, clockOffsetMs: 0 });
    await i18n.changeLanguage('ko');
  });

  it('lists only the changed fields; 취소 keeps the edits and sends nothing', () => {
    openForm();
    fireEvent.change(screen.getByLabelText(/방문 인원/), { target: { value: '4' } });
    fireEvent.change(screen.getByLabelText(/요청사항/), { target: { value: 'High chair' } });
    fireEvent.click(screen.getByRole('button', { name: '저장' }));

    const dialog = screen.getByRole('dialog', { name: '예약을 변경하시겠습니까?' });
    expect(within(dialog).getByTestId('change-row-pax')).toHaveTextContent('2 → 4');
    expect(within(dialog).getByTestId('change-row-notes')).toHaveTextContent('— → High chair');
    expect(within(dialog).queryByTestId('change-row-datetime')).toBeNull();
    expect(dialog.querySelector('s')).toHaveTextContent('2');
    expect(within(dialog).getByRole('button', { name: '취소' })).toHaveFocus();

    fireEvent.click(within(dialog).getByRole('button', { name: '취소' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(patch).not.toHaveBeenCalled();
    expect(screen.getByLabelText(/방문 인원/)).toHaveValue(4);
  });

  it('변경 sends the PATCH once and closes the dialog', async () => {
    openForm();
    fireEvent.change(screen.getByLabelText(/방문 시각/), { target: { value: '19:00' } });
    fireEvent.click(screen.getByRole('button', { name: '저장' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByTestId('change-row-datetime')).toHaveTextContent('6:00 PM');
    expect(within(dialog).getByTestId('change-row-datetime')).toHaveTextContent('7:00 PM');

    const confirm = within(dialog).getByRole('button', { name: '변경' });
    fireEvent.click(confirm);
    expect(confirm).toBeDisabled();
    fireEvent.click(confirm);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(patch).toHaveBeenCalledTimes(1);
    expect(patch.mock.calls[0]![1]).toMatchObject({ slotTime: '19:00', pax: 2, notes: null });
  });

  it('with nothing changed, Save goes straight through without a dialog', async () => {
    openForm();
    fireEvent.click(screen.getByRole('button', { name: '저장' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => expect(patch).toHaveBeenCalledTimes(1));
  });
});
