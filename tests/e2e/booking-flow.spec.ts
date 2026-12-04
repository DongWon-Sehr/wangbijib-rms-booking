import { expect, test, type Page } from '@playwright/test';

const BRANCHES = [
  {
    id: '11111111-1111-4111-8111-111111111101',
    slug: 'myeongdong-central',
    displayOrder: 1,
    bookingMode: 'ONLINE',
    isNew: true,
    nameI18n: { en: 'Wangbijib Myeongdong Central Branch', ko: '왕비집 명동 센터점' },
    descriptionI18n: { en: 'Charcoal Korean BBQ in Myeongdong.', ko: '명동 숯불 갈비 전문점입니다.' },
    address: '2nd Floor, 45 Myeongdong 8na-gil, Jung District, Seoul',
    googleMapLink: 'https://maps.google.com/?q=wangbijib',
    maxPax: 38,
    bookingCutoffHours: 6,
    modifyCutoffMinutes: 30,
    cancelCutoffMinutes: 1,
    maxAdvanceDays: 21,
    promoTextI18n: {
      en: '🧀 Free Grilling Cheese on BBQ meat orders',
      ko: '🧀 BBQ 고기 주문 시 구워먹는 치즈 무료 제공',
    },
    operatingHours: Array.from({ length: 7 }, (_, dayOfWeek) => ({
      dayOfWeek,
      isClosed: false,
      openTime: '11:30',
      closeTime: '21:00',
      breakStartTime: '14:00',
      breakEndTime: '17:00',
    })),
  },
  {
    id: '11111111-1111-4111-8111-111111111109',
    slug: 'myeongdong-main',
    displayOrder: 9,
    bookingMode: 'WALK_IN_ONLY',
    isNew: false,
    nameI18n: { en: 'Wangbijib Myeongdong Main Store', ko: '왕비집 명동 본점' },
    descriptionI18n: { en: 'Walk-in only flagship.', ko: '워크인 전용 본점입니다.' },
    address: '26 Myeongdong 8ga-gil, Jung District, Seoul',
    googleMapLink: 'https://maps.google.com/?q=wangbijib-main',
    maxPax: 0,
    bookingCutoffHours: 6,
    modifyCutoffMinutes: 30,
    cancelCutoffMinutes: 1,
    maxAdvanceDays: 21,
    promoTextI18n: null,
    operatingHours: Array.from({ length: 7 }, (_, dayOfWeek) => ({
      dayOfWeek,
      isClosed: false,
      openTime: '11:30',
      closeTime: '21:00',
      breakStartTime: null,
      breakEndTime: null,
    })),
  },
];

async function mockBookingApi(page: Page, opts?: { activeConflict?: boolean }) {
  const state = {
    code: 'WBJ-E2E123',
    token: 'tok-v1',
    version: 1,
    reservedDate: '2026-12-26',
    slotTime: '18:00',
    pax: 2,
    guestName: 'Jane Doe',
    guestEmail: 'jane@gmail.com',
    guestPhone: '+14155550199',
    notes: 'Window seat',
    status: 'CONFIRMED',
  };

  await page.route('**/api/v1/public/branches', async (route) => {
    await route.fulfill({ json: { data: BRANCHES } });
  });

  await page.route('**/api/v1/public/booking-session', async (route) => {
    await route.fulfill({
      json: {
        data: {
          bookingSessionToken: 'sess-e2e-token',
          expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(),
        },
      },
    });
  });

  await page.route('**/api/v1/public/branches/*/availability*', async (route) => {
    const url = new URL(route.request().url());
    const date = url.searchParams.get('date') ?? '2026-12-26';
    const pax = Number(url.searchParams.get('pax') ?? '2');
    await route.fulfill({
      json: {
        data: {
          branchSlug: 'myeongdong-central',
          date,
          pax,
          depositRequired: pax >= 9,
          depositAmountUsd: pax >= 9 ? 100 : 0,
          isPublicHoliday: false,
          holidayName: null,
          operatingHours: BRANCHES[0]!.operatingHours[0],
          slots: [
            { slotTime: '12:00', remainingTeams: 1, status: 'AVAILABLE' },
            { slotTime: '14:00', remainingTeams: 0, status: 'BREAK_TIME' },
            { slotTime: '15:00', remainingTeams: 0, status: 'BREAK_TIME' },
            { slotTime: '16:00', remainingTeams: 0, status: 'BREAK_TIME' },
            { slotTime: '18:00', remainingTeams: 1, status: 'AVAILABLE' },
            { slotTime: '19:00', remainingTeams: 1, status: 'AVAILABLE' },
            { slotTime: '20:00', remainingTeams: 0, status: 'FULL' },
          ],
        },
      },
    });
  });

  await page.route('**/api/v1/public/reservations', async (route) => {
    if (opts?.activeConflict) {
      await route.fulfill({
        status: 409,
        json: {
          error: {
            code: 'ACTIVE_RESERVATION_EXISTS',
            message: 'An upcoming active reservation already exists.',
          },
        },
      });
      return;
    }
    const body = route.request().postDataJSON();
    state.reservedDate = body.reservedDate;
    state.slotTime = body.slotTime;
    state.pax = body.pax;
    state.guestName = body.guestName;
    state.guestEmail = body.guestEmail;
    state.guestPhone = body.guestPhone;
    state.notes = body.notes;
    await route.fulfill({
      status: 201,
      json: {
        data: {
          reservationCode: state.code,
          status: 'CONFIRMED',
          depositStatus: 'NA',
          depositAmountUsd: 0,
          paymentExpiresAt: null,
          paypal: null,
        },
      },
    });
  });

  // Register generic /manage/* FIRST because Playwright evaluates routes in LIFO order.
  await page.route('**/api/v1/public/manage/*', async (route) => {
    const method = route.request().method();
    if (method === 'GET') {
      await route.fulfill({
        json: {
          data: {
            reservationCode: state.code,
            version: state.version,
            branch: BRANCHES[0],
            reservedDate: state.reservedDate,
            slotTime: state.slotTime,
            pax: state.pax,
            guestName: state.guestName,
            guestEmail: state.guestEmail,
            guestPhone: state.guestPhone,
            notes: state.notes,
            locale: 'en',
            status: state.status,
            depositStatus: 'NA',
            totalAuthorizedAmountUsd: 0,
            depositExpiresAt: null,
            payments: [],
            cancellationPreview: null,
            transferredTo: null,
            canModify: state.status === 'CONFIRMED',
            canCancel: state.status === 'CONFIRMED',
            modifyCutoffAt: new Date(Date.now() + 3_600_000).toISOString(),
            cancelCutoffAt: new Date(Date.now() + 7_200_000).toISOString(),
          },
        },
      });
      return;
    }

    if (method === 'PATCH') {
      const body = route.request().postDataJSON();
      let rotated: string | null = null;
      if (body.slotTime) state.slotTime = body.slotTime;
      if (body.pax) state.pax = body.pax;
      if (body.notes !== undefined) state.notes = body.notes;
      if (body.guestEmail && body.guestEmail !== state.guestEmail) {
        state.guestEmail = body.guestEmail;
        state.token = 'tok-v2';
        rotated = state.token;
      }
      state.version += 1;
      await route.fulfill({
        json: {
          data: {
            reservationCode: state.code,
            version: state.version,
            branch: BRANCHES[0],
            reservedDate: state.reservedDate,
            slotTime: state.slotTime,
            pax: state.pax,
            guestName: state.guestName,
            guestEmail: state.guestEmail,
            guestPhone: state.guestPhone,
            notes: state.notes,
            locale: 'en',
            status: state.status,
            depositStatus: 'NA',
            totalAuthorizedAmountUsd: 0,
            depositExpiresAt: null,
            payments: [],
            cancellationPreview: null,
            transferredTo: null,
            canModify: true,
            canCancel: true,
            modifyCutoffAt: new Date(Date.now() + 3_600_000).toISOString(),
            cancelCutoffAt: new Date(Date.now() + 7_200_000).toISOString(),
            requiresAdditionalDeposit: false,
            manageToken: rotated,
          },
        },
      });
      return;
    }

    await route.fallback();
  });

  await page.route('**/api/v1/public/manage/lookup', async (route) => {
    await route.fulfill({
      json: {
        data: {
          manageToken: state.token,
          manageUrl: `http://127.0.0.1:4174/r/${state.token}`,
        },
      },
    });
  });

  await page.route('**/api/v1/public/manage/resend-link', async (route) => {
    await route.fulfill({
      json: {
        data: {
          message:
            'If there are upcoming reservations for this email address, their management links have been sent to it.',
        },
      },
    });
  });

  await page.route('**/api/v1/public/manage/*/cancel', async (route) => {
    state.status = 'CANCELLED';
    state.version += 1;
    await route.fulfill({
      json: {
        data: {
          reservationCode: state.code,
          status: 'CANCELLED',
          depositStatus: 'NA',
          penaltyRate: 0,
          capturedAmountUsd: 0,
          releasedAmountUsd: 0,
          depositProcessing: 'COMPLETED',
          cancelledAt: new Date().toISOString(),
        },
      },
    });
  });
}

test('full booking flow (Step 1 -> 2 -> 3 -> 5) and self-manage (lookup -> modify -> email rotate -> cancel)', async ({
  page,
}) => {
  await mockBookingApi(page);
  await page.goto('/?lang=en');

  // Step 1: WALK_IN_ONLY card is disabled, ONLINE card works
  const walkInCard = page.getByTestId('branch-card-myeongdong-main');
  await expect(walkInCard.getByRole('button', { name: 'Not Available' })).toBeDisabled();

  const centralCard = page.getByTestId('branch-card-myeongdong-central');
  await expect(centralCard).toContainText('Free Grilling Cheese');
  await centralCard.getByRole('button', { name: 'Select Branch' }).click();

  // Step 2: Lunch/Dinner segmented tabs, single merged break-time region in Lunch tab, hourly slot selection
  await expect(page.getByRole('tab', { name: /Lunch/ })).toBeVisible();
  await expect(page.getByRole('tab', { name: /Dinner/ })).toBeVisible();
  await page.getByRole('tab', { name: /Lunch/ }).click();
  await expect(page.getByTestId('break-time-region')).toContainText('14:00–17:00');
  await page.getByRole('tab', { name: /Dinner/ }).click();
  await page.getByTestId('slot-18:00').click();
  await page.getByRole('button', { name: 'Continue' }).click();

  // Step 3: English-only validation & email typo one-click fix
  await page.getByLabel(/Full Name/i).fill('홍길동');
  await expect(page.getByText(/English letters only/i)).toBeVisible();
  await page.getByLabel(/Full Name/i).fill('Jane Doe');

  await page.getByLabel(/Email Address/i).fill('jane@gmial.com');
  await page.getByRole('button', { name: /Did you mean jane@gmail\.com/i }).click();
  await expect(page.getByTestId('email-domain-select')).toHaveValue('gmail.com');
  await expect(page.getByTestId('email-submit-preview')).toContainText('jane@gmail.com');

  await page.getByLabel(/Mobile Phone/i).fill('4155550199');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Confirm Reservation' }).click();

  // Step 5: Confirmed page
  await expect(page).toHaveURL(/\/confirmed\/WBJ-E2E123$/);
  await expect(page.getByTestId('confirmed-code')).toHaveText('WBJ-E2E123');

  // Navigate to Find My Reservation -> Lookup -> Manage page
  await page.getByRole('link', { name: 'View My Reservation' }).click();
  await expect(page).toHaveURL(/\/manage\/find$/);
  await page.getByLabel(/Reservation Code/i).fill('WBJ-E2E123');
  await page.getByLabel(/Email Address/i).fill('jane@gmail.com');
  await page.getByRole('button', { name: 'Find Reservation' }).click();

  await expect(page).toHaveURL(/\/r\/tok-v1$/);
  await expect(page.getByTestId('manage-code')).toHaveText('WBJ-E2E123');

  // Modify slot to 19:00 and pax to 4
  await page.getByRole('button', { name: 'Modify Reservation' }).click();
  await page.locator('#mod-pax').fill('4');
  await page.locator('#mod-slot').selectOption('19:00');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByTestId('manage-datetime')).toContainText('19:00');
  await expect(page.getByTestId('manage-pax')).toHaveText('4');

  // Edit email rotates URL to /r/tok-v2
  await page.getByRole('button', { name: 'Edit Email Address' }).click();
  await page.locator('#edit-email-input').fill('jane.updated@gmail.com');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page).toHaveURL(/\/r\/tok-v2$/);
  await expect(page.getByTestId('manage-email')).toHaveText('jane.updated@gmail.com');

  // Cancel reservation
  await page.getByRole('button', { name: 'Cancel Reservation' }).click();
  await page.getByRole('button', { name: 'Confirm Cancellation' }).click();
  await expect(page.getByTestId('manage-status')).toHaveText('Cancelled');
});

test('deep link (?store=&lang=ko), active reservation conflict modal, and resend-link neutral flow', async ({
  page,
}) => {
  await mockBookingApi(page, { activeConflict: true });
  await page.goto('/?store=myeongdong-central&lang=ko');

  // Deep link opens directly on Step 2 in Korean
  await expect(page.getByText('왕비집 명동 센터점')).toBeVisible();
  await page.getByRole('tab', { name: /저녁/ }).click();
  await page.getByTestId('slot-18:00').click();
  await page.getByRole('button', { name: '다음' }).click();

  await page.getByLabel(/성명/i).fill('Jane Doe');
  await page.getByLabel(/이메일/i).fill('jane@gmail.com');
  await page.getByLabel(/휴대폰/i).fill('4155550199');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: '예약 확정하기' }).click();

  // 409 ACTIVE_RESERVATION_EXISTS modal -> resend tab
  await expect(page.getByRole('dialog')).toContainText('방문 예정인 예약이 이미 있습니다');
  await page.getByRole('link', { name: '이메일로 링크 받기' }).click();
  await expect(page).toHaveURL(/\/manage\/find\?tab=resend$/);
  await page.locator('#resend-email').fill('jane@gmail.com');
  await page.getByRole('button', { name: '관리 링크 받기' }).click();
  await expect(page.getByTestId('resend-success')).toBeVisible();
});
