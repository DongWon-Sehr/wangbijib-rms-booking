import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import i18n from '../../src/i18n';
import { saveConfirmedSummary, Step5Confirmed, type ConfirmedSummary } from '../../src/features/booking/Step5Confirmed';

const summary: ConfirmedSummary = {
  reservationCode: 'WBJ-ABC123',
  branchName: 'Myeongdong',
  address: 'Seoul',
  googleMapLink: null,
  reservedDate: '2027-01-10',
  slotTime: '18:00',
  pax: 2,
  guestName: 'Jane Doe',
  guestEmail: 'jane@gmail.com',
  guestPhone: '+14155550199',
  notes: null,
};

function viewMyReservationHref() {
  render(
    <MemoryRouter initialEntries={['/confirmed/WBJ-ABC123']}>
      <Routes>
        <Route path="/confirmed/:code" element={<Step5Confirmed />} />
      </Routes>
    </MemoryRouter>,
  );
  return screen.getByRole('link', { name: 'View My Reservation' }).getAttribute('href');
}

describe('Step5Confirmed View My Reservation', () => {
  beforeEach(async () => {
    sessionStorage.clear();
    await i18n.changeLanguage('en');
  });

  it('opens the manage page (email deep-link route) when the summary has a manage token', () => {
    saveConfirmedSummary({ ...summary, manageToken: 'tok-1' });
    expect(viewMyReservationHref()).toBe('/r/tok-1');
  });

  it.each([undefined, null])('falls back to the lookup form when the token is %s', (manageToken) => {
    saveConfirmedSummary({ ...summary, manageToken });
    expect(viewMyReservationHref()).toBe('/manage/find');
  });

  it('falls back to the lookup form when no summary is stored (new tab)', () => {
    expect(viewMyReservationHref()).toBe('/manage/find');
  });
});
