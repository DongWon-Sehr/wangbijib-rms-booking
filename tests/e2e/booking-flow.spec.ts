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

interface MockOptions {
  activeConflict?: boolean;
  /** Revoke the first issued booking session so the first availability call returns 401. */
  availability401Once?: boolean;
  /** First POST /reservations returns 401 BOOKING_SESSION_REQUIRED. */
  reservation401Once?: boolean;
  /** Error codes returned (in order) by POST /reservations before it succeeds. */
  reservationErrors?: string[];
  /** HTTP statuses returned (in order) by GET /manage/:token before it succeeds. */
  manageGetStatuses?: number[];
  manageOverrides?: Record<string, unknown>;
  /** Error codes returned (in order) by the cancel endpoint before it succeeds. */
  cancelErrors?: string[];
  /** First PATCH simulates a change from another tab and returns 409 VERSION_CONFLICT. */
  patchConflictOnce?: boolean;
  /** Server clock ahead of the device by this many ms (sent as the Date header). */
  serverClockAheadMs?: number;
}

const apiError = (code: string, message = code) => ({ error: { code, message } });

async function mockBookingApi(page: Page, opts: MockOptions = {}) {
  const rec = {
    turnstileTokens: [] as string[],
    availabilitySessions: [] as string[],
    reservationKeys: [] as string[],
    cancelKeys: [] as string[],
    authorizeOrders: [] as string[],
  };
  const issuedSessions = new Set<string>();
  let revokeFirstSession = Boolean(opts.availability401Once);
  let reservation401 = Boolean(opts.reservation401Once);
  const reservationErrors = [...(opts.reservationErrors ?? [])];
  const manageGetStatuses = [...(opts.manageGetStatuses ?? [])];
  const cancelErrors = [...(opts.cancelErrors ?? [])];
  let patchConflict = Boolean(opts.patchConflictOnce);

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

  // Real API verifies the Turnstile token: the old fake `manage-…` / `refresh-…` tokens must fail.
  await page.route('**/api/v1/public/booking-session', async (route) => {
    const { turnstileToken } = route.request().postDataJSON() as { turnstileToken: string };
    rec.turnstileTokens.push(turnstileToken);
    if (!turnstileToken || /^(manage|refresh)-/.test(turnstileToken)) {
      await route.fulfill({ status: 422, json: apiError('TURNSTILE_FAILED', 'Turnstile verification failed.') });
      return;
    }
    const sessionToken = `sess-e2e-${rec.turnstileTokens.length}`;
    issuedSessions.add(sessionToken);
    await route.fulfill({
      json: {
        data: {
          bookingSessionToken: sessionToken,
          expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(),
        },
      },
    });
  });

  await page.route('**/api/v1/public/branches/*/availability*', async (route) => {
    const session = route.request().headers()['x-booking-session'] ?? '';
    rec.availabilitySessions.push(session);
    if (revokeFirstSession && issuedSessions.has(session)) {
      revokeFirstSession = false;
      issuedSessions.delete(session);
    }
    if (!issuedSessions.has(session)) {
      await route.fulfill({ status: 401, json: apiError('BOOKING_SESSION_REQUIRED') });
      return;
    }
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
    rec.reservationKeys.push(route.request().headers()['idempotency-key'] ?? '');
    if (reservation401) {
      reservation401 = false;
      await route.fulfill({ status: 401, json: apiError('BOOKING_SESSION_REQUIRED') });
      return;
    }
    const nextError = reservationErrors.shift();
    if (nextError) {
      await route.fulfill({ status: 409, json: apiError(nextError) });
      return;
    }
    const body9 = route.request().postDataJSON();
    if (body9.pax >= 9 && !opts.activeConflict) {
      const serverNow = Date.now() + (opts.serverClockAheadMs ?? 0);
      state.code = `WBJ-GRP${rec.reservationKeys.length}`;
      await route.fulfill({
        status: 201,
        headers: {
          date: new Date(serverNow).toUTCString(),
          'access-control-allow-origin': '*',
          'access-control-expose-headers': 'Date',
        },
        json: {
          data: {
            reservationCode: state.code,
            status: 'PENDING_PAYMENT',
            depositStatus: 'PENDING',
            depositAmountUsd: body9.pax >= 20 ? 200 : 100,
            paymentExpiresAt: new Date(serverNow + 15 * 60_000).toISOString(),
            paypal: { orderId: `ORDER-${state.code}` },
          },
        },
      });
      return;
    }
    if (opts.activeConflict) {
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
      const failStatus = manageGetStatuses.shift();
      if (failStatus) {
        await route.fulfill({
          status: failStatus,
          json: apiError(failStatus === 404 ? 'INVALID_MANAGE_TOKEN' : 'INTERNAL_ERROR'),
        });
        return;
      }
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
            ...opts.manageOverrides,
          },
        },
      });
      return;
    }

    if (method === 'PATCH') {
      const body = route.request().postDataJSON();
      if (patchConflict) {
        patchConflict = false;
        state.pax = 6;
        state.notes = 'Changed in another tab';
        state.version += 1;
        await route.fulfill({ status: 409, json: apiError('VERSION_CONFLICT') });
        return;
      }
      if (body.version !== state.version) {
        await route.fulfill({ status: 409, json: apiError('VERSION_CONFLICT') });
        return;
      }
      let rotated: string | null = null;
      if (body.reservedDate) state.reservedDate = body.reservedDate;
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
    rec.cancelKeys.push(route.request().headers()['idempotency-key'] ?? '');
    const nextError = cancelErrors.shift();
    if (nextError) {
      await route.fulfill({ status: 409, json: apiError(nextError) });
      return;
    }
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

  await page.route('**/api/v1/public/reservations/*/paypal/authorize', async (route) => {
    rec.authorizeOrders.push((route.request().postDataJSON() as { orderId: string }).orderId);
    await route.fulfill({
      json: { data: { reservationCode: state.code, status: 'CONFIRMED', depositStatus: 'AUTHORIZED' } },
    });
  });

  return rec;
}

const LOCAL_TURNSTILE = /^local-turnstile-token-\d+$/;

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
  await expect(page.getByRole('status')).toContainText('Your reservation has been updated');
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
  await page.getByLabel(/이메일 주소/).fill('jane@gmail.com');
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

test('direct /r/:token entry in a fresh context gets a Turnstile-backed session and modifies the slot', async ({
  page,
}) => {
  const rec = await mockBookingApi(page);
  await page.goto('/r/tok-v1?lang=en');

  await expect(page.getByTestId('manage-code')).toHaveText('WBJ-E2E123');
  await expect(page.getByTestId('manage-code')).toHaveAttribute('translate', 'no');

  await page.getByRole('button', { name: 'Modify Reservation' }).click();
  const slotSelect = page.locator('#mod-slot');
  await expect(slotSelect.locator('option[value="19:00"]')).toHaveCount(1);
  await expect(slotSelect).toHaveValue('18:00');
  // BREAK_TIME and FULL slots are listed but not selectable.
  await expect(slotSelect.locator('option[value="15:00"]')).toBeDisabled();
  await expect(slotSelect.locator('option[value="15:00"]')).toContainText('Break Time');
  await expect(slotSelect.locator('option[value="20:00"]')).toContainText('Sold Out');

  expect(rec.turnstileTokens.length).toBeGreaterThan(0);
  for (const token of rec.turnstileTokens) expect(token).toMatch(LOCAL_TURNSTILE);
  expect(rec.availabilitySessions.every((s) => s.startsWith('sess-e2e-'))).toBe(true);

  // Changing the date drops the old slot; Save stays disabled until a new slot is picked.
  // Must stay inside the native min/max (today .. today + maxAdvanceDays, KST).
  const newDate = new Date(Date.now() + 9 * 3_600_000 + 2 * 86_400_000).toISOString().slice(0, 10);
  await page.locator('#mod-date').fill(newDate);
  await expect(slotSelect).toHaveValue('');
  await expect(page.getByRole('button', { name: 'Save' })).toBeDisabled();
  await slotSelect.selectOption('19:00');
  await page.getByRole('button', { name: 'Save' }).click();

  await expect(page.getByRole('status')).toContainText('Your reservation has been updated');
  await expect(page.getByTestId('manage-datetime')).toContainText(newDate);
  await expect(page.getByTestId('manage-datetime')).toContainText('19:00');
});

test('Step 2: 401 on availability re-runs Turnstile and retries once', async ({ page }) => {
  const rec = await mockBookingApi(page, { availability401Once: true });
  await page.goto('/?store=myeongdong-central&lang=en');

  await page.getByRole('tab', { name: /Dinner/ }).click();
  await expect(page.getByTestId('slot-18:00')).toBeEnabled();
  await expect(page.getByTestId('slot-18:00')).toHaveAttribute('translate', 'no');

  expect(rec.turnstileTokens).toHaveLength(2);
  for (const token of rec.turnstileTokens) expect(token).toMatch(LOCAL_TURNSTILE);
  expect(rec.availabilitySessions.slice(0, 2)).toEqual(['sess-e2e-1', 'sess-e2e-2']);
});

test('Step 3: 401 re-runs Turnstile, IDEMPOTENCY_IN_PROGRESS retries with the same key', async ({ page }) => {
  const rec = await mockBookingApi(page, {
    reservation401Once: true,
    reservationErrors: ['IDEMPOTENCY_IN_PROGRESS'],
  });
  await page.goto('/?store=myeongdong-central&lang=en');
  await page.getByRole('tab', { name: /Dinner/ }).click();
  await page.getByTestId('slot-18:00').click();
  await page.getByRole('button', { name: 'Continue' }).click();

  await page.getByLabel(/Full Name/i).fill('Jane Doe');
  await page.getByLabel(/Email Address/i).fill('jane@gmail.com');
  await page.getByLabel(/Mobile Phone/i).fill('4155550199');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Confirm Reservation' }).click();

  await expect(page).toHaveURL(/\/confirmed\/WBJ-E2E123$/);
  expect(rec.turnstileTokens).toHaveLength(2);
  for (const token of rec.turnstileTokens) expect(token).toMatch(LOCAL_TURNSTILE);
  expect(rec.reservationKeys).toHaveLength(3);
  expect(new Set(rec.reservationKeys).size).toBe(1);
});

test('Step 2: separate pax errors for invalid, per-branch max and 80+ groups', async ({ page }) => {
  await mockBookingApi(page);
  await page.goto('/?store=myeongdong-central&lang=en');
  const paxInput = page.locator('#pax-input');
  const paxError = page.getByTestId('pax-error');

  await paxInput.fill('50');
  await expect(paxError).toContainText('Max 38 guests for this branch');
  await expect(paxError.getByRole('link', { name: 'wangbijib@gmail.com' })).toHaveAttribute(
    'href',
    'mailto:wangbijib@gmail.com',
  );
  await expect(page.getByRole('button', { name: 'Continue' })).toBeDisabled();

  await paxInput.fill('85');
  await expect(paxError).not.toContainText('Max 38');
  await expect(paxError).toContainText('groups of 80+');
  await expect(paxError.getByRole('link', { name: 'wangbijib@gmail.com' })).toBeVisible();

  await paxInput.fill('0');
  await expect(paxError).toContainText('valid number of guests');
  await expect(paxError.getByRole('link')).toHaveCount(0);
});

test('manage: after the cutoff the buttons stay visible but disabled with the policy text', async ({ page }) => {
  await mockBookingApi(page, { manageOverrides: { canModify: false, canCancel: true } });
  await page.goto('/r/tok-v1?lang=en');
  await expect(page.getByRole('button', { name: 'Modify Reservation' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Cancel Reservation' })).toBeEnabled();
  await expect(page.getByTestId('cutoff-notice')).toContainText('30 minutes before your visit');
});

test('manage: after the cancel cutoff both buttons are disabled with a contact link', async ({ page }) => {
  await mockBookingApi(page, { manageOverrides: { canModify: false, canCancel: false } });
  await page.goto('/r/tok-v1?lang=ko');
  await expect(page.getByRole('button', { name: '예약 변경' })).toBeDisabled();
  await expect(page.getByRole('button', { name: '예약 취소' })).toBeDisabled();
  await expect(page.getByTestId('cutoff-notice')).toContainText('셀프 변경·취소 마감 시간이 지났습니다');
  await expect(page.getByTestId('cutoff-notice').getByRole('link')).toHaveAttribute(
    'href',
    'mailto:wangbijib@gmail.com',
  );
});

test('manage: only 404 shows the invalid-link screen; 5xx is retryable', async ({ page }) => {
  await mockBookingApi(page, { manageGetStatuses: [500] });
  await page.goto('/r/tok-v1?lang=en');
  await expect(page.getByTestId('manage-load-error')).toBeVisible();
  await expect(page.getByTestId('manage-invalid-link')).toHaveCount(0);
  await page.getByRole('button', { name: 'Try Again' }).click();
  await expect(page.getByTestId('manage-code')).toHaveText('WBJ-E2E123');
});

test('manage: 404 shows the invalid-link screen with Find My Reservation', async ({ page }) => {
  await mockBookingApi(page, { manageGetStatuses: [404] });
  await page.goto('/r/tok-old?lang=en');
  await expect(page.getByTestId('manage-invalid-link')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Find My Reservation' }).last()).toHaveAttribute(
    'href',
    '/manage/find',
  );
});

test('manage: moved reservation card links to Find My Reservation', async ({ page }) => {
  await mockBookingApi(page, {
    manageOverrides: {
      status: 'CANCELLED',
      depositStatus: 'TRANSFERRED',
      canModify: false,
      canCancel: false,
      transferredTo: { branchNameI18n: { en: 'Wangbijib Jongno Branch', ko: '왕비집 종로점' } },
    },
  });
  await page.goto('/r/tok-v1?lang=en');
  const moved = page.getByTestId('moved-notice');
  await expect(moved).toContainText('Wangbijib Jongno Branch');
  await moved.getByRole('link', { name: 'Find My Reservation' }).click();
  await expect(page).toHaveURL(/\/manage\/find$/);
});

test('manage: cancel retries IN_PROGRESS with the same key and rotates the key after MISMATCH', async ({
  page,
}) => {
  const rec = await mockBookingApi(page, { cancelErrors: ['IDEMPOTENCY_IN_PROGRESS', 'IDEMPOTENCY_MISMATCH'] });
  await page.goto('/r/tok-v1?lang=en');
  await page.getByRole('button', { name: 'Cancel Reservation' }).click();
  await page.getByRole('button', { name: 'Confirm Cancellation' }).click();
  await expect(page.getByRole('alert')).toContainText('Request parameters changed');
  expect(rec.cancelKeys).toHaveLength(2);
  expect(rec.cancelKeys[1]).toBe(rec.cancelKeys[0]);

  await page.getByRole('button', { name: 'Confirm Cancellation' }).click();
  await expect(page.getByTestId('manage-status')).toHaveText('Cancelled');
  expect(rec.cancelKeys).toHaveLength(3);
  expect(rec.cancelKeys[2]).not.toBe(rec.cancelKeys[1]);
});

test('manage: VERSION_CONFLICT reloads and refills the modify form', async ({ page }) => {
  await mockBookingApi(page, { patchConflictOnce: true });
  await page.goto('/r/tok-v1?lang=en');
  await page.getByRole('button', { name: 'Modify Reservation' }).click();
  await page.locator('#mod-pax').fill('3');
  await page.getByRole('button', { name: 'Save' }).click();

  await expect(page.getByRole('alert')).toContainText('updated elsewhere');
  await expect(page.locator('#mod-pax')).toHaveValue('6');
  await expect(page.locator('#mod-notes')).toHaveValue('Changed in another tab');
  await expect(page.getByTestId('manage-pax')).toHaveText('6');

  await page.locator('#mod-pax').fill('4');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByTestId('manage-pax')).toHaveText('4');
});

test('modals close on Escape and return focus to the opener', async ({ page }) => {
  await mockBookingApi(page);
  await page.goto('/r/tok-v1?lang=en');
  const opener = page.getByRole('button', { name: 'Edit Email Address' });
  await opener.click();
  const dialog = page.getByRole('dialog', { name: 'Edit Email Address' });
  await expect(dialog).toBeVisible();
  await expect(page.locator('#edit-email-input')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
});

const kstYmd = (daysAhead: number) =>
  new Date(Date.now() + 9 * 3_600_000 + daysAhead * 86_400_000).toISOString().slice(0, 10);

async function reachGroupStep3(page: Page, pax: string) {
  await page.goto('/?store=myeongdong-central&lang=en');
  await page.locator('#pax-input').fill(pax);
  // Outside the D-2 penalty window (the wizard defaults to tomorrow).
  await page.getByTestId(`date-opt-${kstYmd(5)}`).click();
  await page.getByRole('tab', { name: /Dinner/ }).click();
  await page.getByTestId('slot-18:00').click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel(/Full Name/i).fill('Jane Doe');
  await page.getByLabel(/Email Address/i).fill('jane@gmail.com');
  await page.getByLabel(/Mobile Phone/i).fill('4155550199');
}

test('9+ group: Step 3 consents -> Step 4 penalty consent -> stub PayPal hold -> Step 5 deposit card', async ({
  page,
}) => {
  const rec = await mockBookingApi(page, { serverClockAheadMs: 10 * 60_000 });
  await reachGroupStep3(page, '10');

  await expect(page.getByTestId('step3-deposit-estimate')).toContainText('$100 USD');
  const submit = page.getByRole('button', { name: 'Continue to Deposit Hold ($100 USD)' });
  await page.getByRole('checkbox').first().check();
  await expect(submit).toBeDisabled();
  await page.getByTestId('group-deposit-consent').check();
  await submit.click();

  // Step 4: expiry is server time + 15 min with the server 10 min ahead; with the Date-header
  // correction the timer shows ~15:00 (device clock alone would show ~25:00).
  await expect(page.getByTestId('deposit-timer')).toHaveText(/^1[45]:\d\d$/);
  await expect(page.getByTestId('penalty-table')).toContainText('2 days before');
  await expect(page.getByTestId('penalty-window-warning')).toHaveCount(0);
  const pay = page.getByTestId('sandbox-paypal-authorize-btn');
  await expect(pay).toBeDisabled();
  await page.getByTestId('deposit-consent').check();
  await pay.click();

  await expect(page).toHaveURL(/\/confirmed\/WBJ-GRP1$/);
  await expect(page.getByTestId('confirmed-deposit-card')).toContainText('$100 USD — Authorization Hold Active');
  expect(rec.authorizeOrders).toEqual(['ORDER-WBJ-GRP1']);
  expect(await page.evaluate(() => sessionStorage.getItem('wbj_pending_payment'))).toBeNull();
});

test('9+ group: Step 4 survives a refresh and Back asks before leaving', async ({ page }) => {
  await mockBookingApi(page);
  await reachGroupStep3(page, '25');
  await page.getByRole('checkbox').first().check();
  await page.getByTestId('group-deposit-consent').check();
  await page.getByRole('button', { name: 'Continue to Deposit Hold ($200 USD)' }).click();
  await expect(page.getByTestId('deposit-amount')).toHaveText('$200.00 USD');

  await page.reload();
  await expect(page.getByTestId('deposit-amount')).toHaveText('$200.00 USD');
  await expect(page.getByText('WBJ-GRP1')).toBeVisible();

  await page.getByRole('button', { name: 'Back', exact: true }).click();
  const modal = page.getByTestId('leave-deposit-modal');
  await expect(modal).toBeVisible();
  await modal.getByRole('button', { name: 'Go back' }).click();
  await expect(page.getByRole('heading', { name: 'Guest Details' })).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem('wbj_pending_payment'))).toBeNull();
});

test('9+ group: browser Back on Step 4 confirms, and resubmitting uses a new Idempotency-Key', async ({ page }) => {
  const rec = await mockBookingApi(page);
  await reachGroupStep3(page, '10');
  await page.getByRole('checkbox').first().check();
  await page.getByTestId('group-deposit-consent').check();
  const submit = page.getByRole('button', { name: 'Continue to Deposit Hold ($100 USD)' });
  await submit.click();
  await expect(page.getByTestId('deposit-timer')).toBeVisible();

  await page.goBack();
  const modal = page.getByTestId('leave-deposit-modal');
  await modal.getByRole('button', { name: 'Stay and pay' }).click();
  await expect(page.getByTestId('deposit-timer')).toBeVisible();

  await page.goBack();
  await modal.getByRole('button', { name: 'Go back' }).click();
  await expect(page.getByLabel(/Full Name/i)).toHaveValue('Jane Doe');
  await submit.click();
  await expect(page.getByTestId('deposit-timer')).toBeVisible();
  expect(rec.reservationKeys).toHaveLength(2);
  expect(rec.reservationKeys[1]).not.toBe(rec.reservationKeys[0]);
});

test('9+ group: D-1 visit shows the penalty-window warning on Step 4', async ({ page }) => {
  await mockBookingApi(page);
  await page.goto('/?store=myeongdong-central&lang=en');
  await page.locator('#pax-input').fill('10');
  await page.getByTestId(`date-opt-${kstYmd(1)}`).click();
  await page.getByRole('tab', { name: /Dinner/ }).click();
  await page.getByTestId('slot-18:00').click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel(/Full Name/i).fill('Jane Doe');
  await page.getByLabel(/Email Address/i).fill('jane@gmail.com');
  await page.getByLabel(/Mobile Phone/i).fill('4155550199');
  await page.getByRole('checkbox').first().check();
  await page.getByTestId('group-deposit-consent').check();
  await page.getByRole('button', { name: /Continue to Deposit Hold/ }).click();
  await expect(page.getByTestId('penalty-window-warning')).toContainText('penalty window');
});

test('manage: deposit section, penalty branch hint, D-2 date lock and pax-decrease banner', async ({ page }) => {
  await mockBookingApi(page, {
    manageOverrides: {
      reservedDate: kstYmd(1),
      pax: 12,
      depositStatus: 'AUTHORIZED',
      totalAuthorizedAmountUsd: 200,
      depositExpiresAt: new Date(Date.now() + 20 * 86_400_000).toISOString(),
      cancellationPreview: { tier: 'D1', penaltyRate: 100, penaltyAmountUsd: 200, releaseAmountUsd: 0 },
    },
  });
  await page.goto('/r/tok-v1?lang=en');

  const deposit = page.getByTestId('deposit-section');
  await expect(page.getByTestId('deposit-status')).toHaveText('Hold Active');
  await expect(page.getByTestId('deposit-total')).toHaveText('$200 USD');
  await expect(deposit).toContainText('Hold valid until');
  await expect(page.getByTestId('deposit-retained')).toContainText('$200 USD');

  const hint = page.getByTestId('branch-hint').first();
  await expect(hint).toContainText("please don't cancel");
  await expect(hint.getByRole('link')).toHaveAttribute('href', /^mailto:wangbijib@gmail\.com\?subject=.*WBJ-E2E123/);

  await page.getByRole('button', { name: 'Modify Reservation' }).click();
  await expect(page.getByTestId('date-lock-banner')).toBeVisible();
  await expect(page.locator('#mod-date')).toBeDisabled();
  await expect(page.getByTestId('pax-decrease-banner')).toHaveCount(0);
  await page.locator('#mod-pax').fill('6');
  await expect(page.getByTestId('pax-decrease-banner')).toContainText('$200 USD');

  // Saving a decrease goes through the confirm modal first (booking-spec.md 4.2).
  await page.locator('#mod-slot').selectOption('19:00');
  await page.getByRole('button', { name: 'Save' }).click();
  const confirm = page.getByTestId('pax-decrease-modal');
  await expect(confirm).toContainText('$200 USD');
  await confirm.getByRole('button', { name: 'Back' }).click();
  await expect(confirm).toHaveCount(0);
  await page.getByRole('button', { name: 'Save' }).click();
  await confirm.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('status')).toContainText('Your reservation has been updated');
});
