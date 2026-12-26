import { expect, test, type Locator, type Page } from '@playwright/test';
import { en } from '../../src/i18n/locales/en';
import { ja } from '../../src/i18n/locales/ja';
import { ko } from '../../src/i18n/locales/ko';
import { zhHans } from '../../src/i18n/locales/zh-Hans';
import { zhHant } from '../../src/i18n/locales/zh-Hant';
import { calcDepositUsd, DEFAULT_DEPOSIT_TIERS, type DepositTier } from '../../src/utils/policy';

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
  /** GET /public/branches answer (default: BRANCHES). */
  branches?: typeof BRANCHES;
  /** GET /public/site-settings allLocationsMap (default: on). */
  allLocationsMap?: boolean;
  /** GET /public/payment-providers (default: PayPal only). */
  providers?: string[];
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
  /** Initial reservation fields (e.g. pax, reservedDate). */
  initial?: Record<string, unknown>;
  /** Initial deposit fields of GET /manage (depositStatus, totalAuthorizedAmountUsd, ...). */
  deposit?: Record<string, unknown>;
  /** PATCH answers requiresAdditionalDeposit: true with this reason (amount from the requested pax). */
  patchReauth?: 'PAX_INCREASE' | 'DATE_EXPIRY' | 'BOTH' | 'DEPOSIT_RETRY';
  /** Stripe save-only checkout (SetupIntent): the card is saved and the hold is placed at this time (ISO). */
  stripeHoldAt?: string;
  /** Error codes returned (in order) by PATCH before it succeeds. */
  patchErrors?: string[];
  /** Error codes returned (in order) by authorize-additional before it succeeds. */
  reauthErrors?: string[];
  /** Cancel answers depositProcessing: RETRYING (PayPal call failed, outbox retries). */
  cancelRetrying?: boolean;
  /** Delay (ms) before POST /reservations/:code/payment/authorize answers. */
  authorizeDelayMs?: number;
  /** Error codes returned (in order, 409) by POST /reservations/:code/payment/authorize before it succeeds. */
  authorizeErrors?: string[];
  /** depositTiers of GET /public/booking-policy (default: 5–8 $50, 9–19 $100, … 70–79 $700). */
  depositTiers?: DepositTier[];
}

const apiError = (code: string, message = code) => ({ error: { code, message } });

async function mockBookingApi(page: Page, opts: MockOptions = {}) {
  const rec = {
    turnstileTokens: [] as string[],
    createTurnstileTokens: [] as string[],
    availabilitySessions: [] as string[],
    /** X-Manage-Token of each availability call ('' when absent). */
    availabilityManageTokens: [] as string[],
    reservationKeys: [] as string[],
    cancelKeys: [] as string[],
    authorizeOrders: [] as string[],
    reauthOrders: [] as string[],
    reauthKeys: [] as string[],
    patchBodies: [] as Record<string, unknown>[],
    /** Slots the availability mock reports FULL from now on (tests push to it mid-flow). */
    fullSlots: [] as string[],
    /** resumePendingToken of each POST /reservations body (null when absent). */
    resumeTokens: [] as (string | null)[],
    /** paymentProvider of each POST /reservations body (null when absent). */
    providers: [] as (string | null)[],
    releases: [] as { code: string; pendingToken: string }[],
  };
  const authorizeErrors = [...(opts.authorizeErrors ?? [])];
  // Like the API: the order opens at the one enabled provider.
  const viaStripe = (opts.providers ?? ['paypal'])[0] === 'stripe';
  const stripeIdPrefix = opts.stripeHoldAt ? 'seti' : 'pi';
  // The single PENDING_PAYMENT hold the API keeps for this guest (reservation-api.md 4.3.1 reuse rules).
  let hold: { code: string; token: string; expiresAt: string; orderId: string; amount: number; live: boolean } | null =
    null;
  const patchErrors = [...(opts.patchErrors ?? [])];
  const reauthErrors = [...(opts.reauthErrors ?? [])];
  let pendingChanges: Record<string, unknown> | null = null;
  let reauthAmount = 0;
  const issuedSessions = new Set<string>();
  let revokeFirstSession = Boolean(opts.availability401Once);
  let reservation401 = Boolean(opts.reservation401Once);
  const reservationErrors = [...(opts.reservationErrors ?? [])];
  const manageGetStatuses = [...(opts.manageGetStatuses ?? [])];
  const cancelErrors = [...(opts.cancelErrors ?? [])];
  let patchConflict = Boolean(opts.patchConflictOnce);
  const depositTiers = opts.depositTiers ?? DEFAULT_DEPOSIT_TIERS;
  // Like the API: the deposit comes from the booking-policy tier table.
  const tierUsd = (pax: number) => calcDepositUsd(pax, depositTiers);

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
    ...opts.initial,
  };
  const deposit: Record<string, unknown> = {
    depositStatus: 'NA',
    totalAuthorizedAmountUsd: 0,
    depositAmountUsd: 0,
    depositExpiresAt: null,
    payments: [],
    cancellationPreview: null,
    staffPaxRequest: null,
    ...opts.deposit,
  };

  await page.route('**/api/v1/public/branches', async (route) => {
    await route.fulfill({ json: { data: opts.branches ?? BRANCHES } });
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
    rec.availabilityManageTokens.push(route.request().headers()['x-manage-token'] ?? '');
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
          depositRequired: tierUsd(pax) > 0,
          depositAmountUsd: tierUsd(pax),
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
          ].map((slot) => (rec.fullSlots.includes(slot.slotTime) ? { ...slot, remainingTeams: 0, status: 'FULL' } : slot)),
        },
      },
    });
  });

  await page.route('**/api/v1/public/booking-policy', (route) =>
    route.fulfill({
      json: { data: { bookingCutoffHours: 6, modifyCutoffMinutes: 30, cancelCutoffMinutes: 30, maxAdvanceDays: 21, depositTiers } },
    }),
  );

  await page.route('**/api/v1/public/site-settings', (route) =>
    route.fulfill({ json: { data: { allLocationsMap: opts.allLocationsMap ?? true } } }),
  );

  await page.route('**/api/v1/public/payment-providers', (route) =>
    route.fulfill({ json: { data: { providers: opts.providers ?? ['paypal'] } } }),
  );

  await page.route('**/api/v1/public/reservations', async (route) => {
    const chosen = (route.request().postDataJSON() as { paymentProvider?: string }).paymentProvider ?? null;
    rec.providers.push(chosen);
    rec.reservationKeys.push(route.request().headers()['idempotency-key'] ?? '');
    rec.createTurnstileTokens.push((route.request().postDataJSON() as { turnstileToken: string }).turnstileToken);
    rec.resumeTokens.push((route.request().postDataJSON() as { resumePendingToken?: string | null }).resumePendingToken ?? null);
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
    if (tierUsd(body9.pax) > 0 && !opts.activeConflict) {
      const serverNow = Date.now() + (opts.serverClockAheadMs ?? 0);
      const amount = tierUsd(body9.pax);
      if (hold?.live && body9.resumePendingToken === hold.token) {
        // Reuse: same code and expiry (TTL never extended); a new order only when the amount changed.
        if (hold.amount !== amount) Object.assign(hold, { amount, orderId: `${hold.orderId}-B` });
      } else {
        state.code = `WBJ-GRP${rec.reservationKeys.length}`;
        hold = {
          code: state.code,
          token: `ptok-${state.code}`,
          expiresAt: new Date(serverNow + 10 * 60_000).toISOString(),
          orderId: `ORDER-${state.code}`,
          amount,
          live: true,
        };
      }
      await route.fulfill({
        status: 201,
        headers: {
          date: new Date(serverNow).toUTCString(),
          'access-control-allow-origin': '*',
          'access-control-expose-headers': 'Date',
        },
        json: {
          data: {
            reservationCode: hold.code,
            status: 'PENDING_PAYMENT',
            depositStatus: 'PENDING',
            depositAmountUsd: hold.amount,
            paymentExpiresAt: hold.expiresAt,
            paypal: viaStripe ? null : { orderId: hold.orderId },
            stripe: viaStripe
              ? { paymentIntentId: `${stripeIdPrefix}_${hold.code}`, clientSecret: `${stripeIdPrefix}_${hold.code}_secret_x`, currency: 'USD', amount: `${hold.amount}.00`, holdAt: opts.stripeHoldAt ?? null }
              : null,
            pendingToken: hold.token,
            manageToken: null,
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
          manageToken: state.token,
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
            status: state.status,
            ...deposit,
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
      rec.patchBodies.push(body);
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
      const patchError = patchErrors.shift();
      if (patchError) {
        await route.fulfill({ status: 409, json: apiError(patchError) });
        return;
      }
      if (opts.patchReauth && !body.guestEmail) {
        const current = Number(deposit.totalAuthorizedAmountUsd);
        // A body with only the version (deposit retry) keeps the reservation as it is.
        const next = { reservedDate: state.reservedDate, slotTime: state.slotTime, pax: state.pax, notes: state.notes, ...body };
        const tier = tierUsd(next.pax);
        reauthAmount = Math.max(tier, current);
        pendingChanges = { reservedDate: next.reservedDate, slotTime: next.slotTime, pax: next.pax, notes: next.notes };
        const serverNow = Date.now() + (opts.serverClockAheadMs ?? 0);
        await route.fulfill({
          headers: { date: new Date(serverNow).toUTCString(), 'access-control-expose-headers': 'Date' },
          json: {
            data: {
              requiresAdditionalDeposit: true,
              reauthorizationReason: opts.patchReauth,
              reservationCode: state.code,
              currentAuthorizedTotalUsd: current,
              newDepositAmountUsd: reauthAmount,
              paymentExpiresAt: new Date(serverNow + 10 * 60_000).toISOString(),
              pendingChanges,
              paypal: viaStripe ? null : { orderId: `ORDER-RE${rec.reauthOrders.length + 1}`, currency: 'USD', amount: `${reauthAmount}.00` },
              stripe: viaStripe ? { paymentIntentId: 'pi_RE1', clientSecret: 'pi_RE1_secret_x', currency: 'USD', amount: `${reauthAmount}.00`, holdAt: null } : null,
            },
          },
        });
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
          message: 'The management link has been sent to this email address.',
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
    const preview = deposit.cancellationPreview as
      | { penaltyRate: number; penaltyAmountUsd: number; releaseAmountUsd: number }
      | null;
    let depositStatus = String(deposit.depositStatus);
    if (depositStatus === 'AUTHORIZED' && preview && !opts.cancelRetrying) {
      depositStatus = preview.penaltyRate > 0 ? 'CAPTURED' : 'VOIDED';
      Object.assign(deposit, { depositStatus, cancellationPreview: null });
    }
    await route.fulfill({
      json: {
        data: {
          reservationCode: state.code,
          status: 'CANCELLED',
          depositStatus,
          penaltyRate: preview?.penaltyRate ?? 0,
          capturedAmountUsd: preview?.penaltyAmountUsd ?? 0,
          releasedAmountUsd: preview?.releaseAmountUsd ?? 0,
          depositProcessing: opts.cancelRetrying ? 'RETRYING' : 'COMPLETED',
          cancelledAt: new Date().toISOString(),
        },
      },
    });
  });

  await page.route('**/api/v1/public/manage/*/payment/authorize-additional', async (route) => {
    rec.reauthOrders.push((route.request().postDataJSON() as { orderId: string }).orderId);
    rec.reauthKeys.push(route.request().headers()['idempotency-key'] ?? '');
    const nextError = reauthErrors.shift();
    if (nextError) {
      const status = nextError === 'PAYMENT_AUTHORIZATION_FAILED' ? 422 : nextError === 'PAYMENT_PROVIDER_ERROR' ? 502 : 409;
      if (nextError === 'VERSION_CONFLICT') {
        state.notes = 'Changed in another tab';
        state.version += 1;
      }
      await route.fulfill({ status, json: apiError(nextError) });
      return;
    }
    Object.assign(state, pendingChanges);
    state.version += 1;
    const old = Number(deposit.totalAuthorizedAmountUsd);
    const expiresAt = new Date(Date.now() + 29 * 86_400_000).toISOString();
    Object.assign(deposit, {
      depositStatus: 'AUTHORIZED',
      staffPaxRequest: null,
      totalAuthorizedAmountUsd: reauthAmount,
      depositExpiresAt: expiresAt,
      payments: [
        ...(old > 0
          ? [{ id: 'p1', paymentKind: 'INITIAL', currency: 'USD', authorizedAmountUsd: old, capturedAmountUsd: null, status: 'VOID_PENDING', expiresAt: null }]
          : []),
        { id: 'p2', paymentKind: 'INCREMENTAL', currency: 'USD', authorizedAmountUsd: reauthAmount, capturedAmountUsd: null, status: 'AUTHORIZED', expiresAt },
      ],
    });
    await route.fulfill({
      json: {
        data: {
          reservationCode: state.code,
          status: 'CONFIRMED',
          reservedDate: state.reservedDate,
          slotTime: state.slotTime,
          pax: state.pax,
          depositStatus: 'AUTHORIZED',
          totalAuthorizedAmountUsd: reauthAmount,
          depositExpiresAt: expiresAt,
          depositHoldAt: null,
        },
      },
    });
  });

  await page.route('**/api/v1/public/reservations/*/release', async (route) => {
    const { pendingToken } = route.request().postDataJSON() as { pendingToken: string };
    const code = route.request().url().split('/').at(-2) ?? '';
    rec.releases.push({ code, pendingToken });
    if (hold && hold.token === pendingToken) hold.live = false;
    await route.fulfill({ status: 204, body: '' });
  });

  await page.route('**/api/v1/public/reservations/*/payment/authorize', async (route) => {
    rec.authorizeOrders.push((route.request().postDataJSON() as { orderId: string }).orderId);
    if (opts.authorizeDelayMs) await new Promise((r) => setTimeout(r, opts.authorizeDelayMs));
    const authError = authorizeErrors.shift();
    if (authError) {
      await route.fulfill({ status: 409, json: apiError(authError) });
      return;
    }
    await route.fulfill({
      json: {
        data: {
          reservationCode: state.code,
          status: 'CONFIRMED',
          depositStatus: opts.stripeHoldAt ? 'CARD_SAVED' : 'AUTHORIZED',
          depositHoldAt: opts.stripeHoldAt ?? null,
          manageToken: state.token,
        },
      },
    });
  });

  return rec;
}

const LOCAL_TURNSTILE = /^local-turnstile-token-\d+$/;

// Bottom contact line shown on every booking step, with a real mailto link.
async function expectHelpNote(page: Page) {
  const note = page.getByTestId('booking-help-note');
  await expect(note).toBeVisible();
  await expect(note.getByRole('link', { name: 'wangbijib@gmail.com' })).toHaveAttribute('href', 'mailto:wangbijib@gmail.com');
}

test('full booking flow (Step 1 -> 2 -> 3 -> 5) and self-manage (lookup -> modify -> email rotate -> cancel)', async ({
  page,
}) => {
  await mockBookingApi(page);
  await page.goto('/?lang=en');

  await expect(page.getByText('New bookings close 6 hours before your visit.')).toBeVisible(); // always shown, not folded
  await expectHelpNote(page);
  // Step 1: WALK_IN_ONLY card is disabled, ONLINE card works
  const walkInCard = page.getByTestId('branch-card-myeongdong-main');
  await expect(walkInCard.getByRole('button', { name: 'Not Available' })).toBeDisabled();
  await walkInCard.getByTestId('toggle-map-myeongdong-main').click();
  await expect(walkInCard.getByTestId('branch-map-myeongdong-main')).toBeVisible();
  await expect(page.getByTestId('all-locations-map')).toHaveAttribute('src', /google\.com\/maps\/d\/embed\?mid=.+hl=en/);
  // Cards carry the map's pin numbers in the API's list order (the fixture lists the walk-in branch last).
  await expect(page.getByTestId('branch-pin-myeongdong-central')).toHaveText('1');
  const pins = page.locator('[data-testid^="branch-pin-"]');
  await expect(page.getByTestId('branch-pin-myeongdong-main')).toHaveText(String(await pins.count()));

  const centralCard = page.getByTestId('branch-card-myeongdong-central');
  await expect(centralCard).toContainText('Free Grilling Cheese');
  await centralCard.getByRole('button', { name: 'Select Branch' }).click();

  // Step 2: Lunch/Dinner segmented tabs, single merged break-time region in Lunch tab, hourly slot selection
  await expect(page.getByRole('tab', { name: /Lunch/ })).toBeVisible();
  await expectHelpNote(page);
  await expect(page.getByRole('tab', { name: /Dinner/ })).toBeVisible();
  await page.getByRole('tab', { name: /Lunch/ }).click();
  await expect(page.getByTestId('break-time-region')).toContainText('2:00 PM\u00a0– 5:00 PM');
  await page.getByRole('tab', { name: /Dinner/ }).click();
  await page.getByTestId('slot-18:00').click();
  await page.getByRole('button', { name: 'Continue' }).click();

  // Step 3: English-only validation & email typo one-click fix
  await page.getByLabel(/Full Name/i).fill('홍길동');
  await expect(page.getByText(/English letters only/i)).toBeVisible();
  await expectHelpNote(page);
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
  await expectHelpNote(page);

  // Copy: label goes Copy -> Copy again (no revert); the result is a toast; a clipboard failure shows an error toast.
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  const codeBox = await page.getByTestId('confirmed-code').boundingBox();
  const copyWidth = (await page.getByRole('button', { name: 'Copy', exact: true }).boundingBox())?.width;
  await page.getByRole('button', { name: 'Copy', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Copied to clipboard' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('WBJ-E2E123');
  const copyAgain = page.getByRole('button', { name: 'Copy again' });
  await expect(page.getByTestId('toast')).toHaveCount(0, { timeout: 4000 });
  await expect(copyAgain).toBeVisible();
  // The label change must not resize the button or move the code beside it.
  expect((await copyAgain.boundingBox())?.width).toBe(copyWidth);
  expect(await page.getByTestId('confirmed-code').boundingBox()).toEqual(codeBox);
  await page.evaluate(() => {
    navigator.clipboard.writeText = () => Promise.reject(new Error('denied'));
  });
  await copyAgain.click();
  await expect(page.getByTestId('toast')).toHaveText('Could not copy. Please copy it manually.');

  // View My Reservation opens the manage page directly (token from the create response).
  await page.getByRole('link', { name: 'View My Reservation' }).click();
  await expect(page).toHaveURL(/\/r\/tok-v1$/);
  await expect(page.getByTestId('manage-code')).toHaveText('WBJ-E2E123');

  // Find My Reservation -> Lookup -> Manage page
  await page.getByRole('link', { name: 'Find My Reservation' }).first().click();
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
  await page.getByTestId('change-confirm-modal').getByRole('button', { name: 'Change' }).click();
  await expect(page.getByRole('status')).toContainText('Your reservation has been updated');
  await expect(page.getByTestId('manage-datetime')).toContainText('7:00 PM');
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
  await expect(page.getByRole('heading', { name: 'Wangbijib Myeongdong Central Branch' })).toBeVisible();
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
  // Our own Korean text, not the server's English message.
  await expect(page.getByTestId('resend-success')).toHaveText(
    '이 이메일 주소로 예약 관리 링크를 보냈습니다. 메일함(스팸함 포함)을 확인해 주세요.',
  );
});

test('find page: every lookup / resend sends its own fresh Turnstile token', async ({ page }) => {
  await mockBookingApi(page);
  const tokens: string[] = [];
  await page.route('**/api/v1/public/manage/lookup', (route) => {
    tokens.push((route.request().postDataJSON() as { turnstileToken: string }).turnstileToken);
    return route.fulfill({ status: 404, json: apiError('RESERVATION_LOOKUP_FAILED') });
  });
  await page.route('**/api/v1/public/manage/resend-link', (route) => {
    tokens.push((route.request().postDataJSON() as { turnstileToken: string }).turnstileToken);
    return route.fulfill({ json: { data: { message: 'sent' } } });
  });
  await page.goto('/manage/find?lang=en');
  await page.locator('#lookup-code').fill('WBJ-A3F9KX');
  await page.locator('#lookup-email').fill('jane@gmail.com');
  const submit = page.locator('form button[type="submit"]');
  await submit.click();
  await expect(page.getByRole('alert')).toBeVisible();
  await submit.click();
  await expect.poll(() => tokens.length).toBe(2);

  await page.getByRole('button', { name: 'Resend Link by Email' }).click();
  await page.locator('#resend-email').fill('jane@gmail.com');
  const send = page.getByRole('button', { name: 'Send Management Links' });
  await send.click();
  await expect(page.getByTestId('resend-success')).toBeVisible();
  await send.click();
  await expect.poll(() => tokens.length).toBe(4);
  for (const token of tokens) expect(token).toMatch(LOCAL_TURNSTILE);
  expect(new Set(tokens.slice(0, 2)).size).toBe(2);
  expect(new Set(tokens.slice(2)).size).toBe(2);
});

test('find page: not-found and unfinished-payment messages on lookup and email resend', async ({ page }) => {
  await mockBookingApi(page);
  const lookupErrors = [
    { status: 404, json: apiError('RESERVATION_LOOKUP_FAILED') },
    { status: 409, json: apiError('RESERVATION_PAYMENT_INCOMPLETE') },
  ];
  await page.route('**/api/v1/public/manage/lookup', (route) => route.fulfill(lookupErrors.shift()!));
  await page.route('**/api/v1/public/manage/resend-link', (route) =>
    route.fulfill({ status: 404, json: apiError('RESERVATION_LOOKUP_FAILED') }),
  );
  await page.goto('/manage/find?lang=ko');
  await page.locator('#lookup-code').fill('WBJ-A3F9KX');
  await page.locator('#lookup-email').fill('jane@gmail.com');
  const submit = page.locator('form button[type="submit"]');
  await submit.click();
  await expect(page.getByRole('alert')).toContainText('예약 정보가 없습니다');
  await submit.click();
  await expect(page.getByRole('alert')).toHaveText('예약 도중 이탈되어 확정된 예약이 없습니다. 약 10분 뒤 새 예약을 진행해 주세요.');
  await expect(page).toHaveURL(/\/manage\/find/); // no manage token, stays on the page

  await page.getByRole('button', { name: '이메일로 링크 받기' }).click();
  await page.locator('#resend-email').fill('nobody@example.com');
  await page.getByRole('button', { name: '관리 링크 받기' }).click();
  await expect(page.getByRole('alert')).toContainText('예약 정보가 없습니다');
  await expect(page.getByTestId('resend-success')).toHaveCount(0);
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
  // Two days ahead, or three when that lands on the mocked booking's own date (then the slot would not reset).
  const ahead = (days: number) => new Date(Date.now() + 9 * 3_600_000 + days * 86_400_000).toISOString().slice(0, 10);
  const newDate = ahead(2) === '2026-12-26' ? ahead(3) : ahead(2);
  await page.locator('#mod-date').fill(newDate);
  await expect(slotSelect).toHaveValue('');
  const newLabel = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(`${newDate}T12:00:00Z`));
  await expect(page.getByTestId('mod-date-label')).toHaveText(newLabel); // spelled-out month next to the native picker
  await expect(page.getByRole('button', { name: 'Save' })).toBeDisabled();
  await slotSelect.selectOption('19:00');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByTestId('change-confirm-modal').getByRole('button', { name: 'Change' }).click();

  await expect(page.getByRole('status')).toContainText('Your reservation has been updated');
  await expect(page.getByTestId('manage-datetime')).toContainText(newLabel); // e.g. "Wed, Dec 9", never 12/9
  await expect(page.getByTestId('manage-datetime')).toContainText('7:00 PM');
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

test('Step 3: a payment provider failure shows its own message and the retry carries a new Turnstile token', async ({ page }) => {
  const rec = await mockBookingApi(page, { reservationErrors: ['PAYMENT_PROVIDER_ERROR'] });
  await page.goto('/?store=myeongdong-central&lang=en');
  await page.getByRole('tab', { name: /Dinner/ }).click();
  await page.getByTestId('slot-18:00').click();
  await page.getByRole('button', { name: 'Continue' }).click();

  await page.getByLabel(/Full Name/i).fill('Jane Doe');
  await page.getByLabel(/Email Address/i).fill('jane@gmail.com');
  await page.getByLabel(/Mobile Phone/i).fill('4155550199');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Confirm Reservation' }).click();
  await expect(page.getByText('We could not load the payment screen.')).toBeVisible();

  // The first token may be spent server-side: the retry must not reuse it (it would fail as a bot check).
  await page.getByRole('button', { name: 'Confirm Reservation' }).click();
  await expect(page).toHaveURL(/\/confirmed\/WBJ-E2E123$/);
  expect(rec.createTurnstileTokens).toHaveLength(2);
  expect(rec.createTurnstileTokens[1]).not.toBe(rec.createTurnstileTokens[0]);
});

test('Step 5: without a manage token (older API) View My Reservation falls back to the lookup form', async ({ page }) => {
  await mockBookingApi(page);
  await page.route('**/api/v1/public/reservations', async (route) => {
    await route.fulfill({
      status: 201,
      json: { data: { reservationCode: 'WBJ-E2E123', status: 'CONFIRMED', depositStatus: 'NA', depositAmountUsd: 0, paymentExpiresAt: null, paypal: null } },
    });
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
  await expect(page.getByRole('link', { name: 'View My Reservation' })).toHaveAttribute('href', '/manage/find');
});

test('Step 3: a pending reservation without a known checkout is never shown as confirmed', async ({ page }) => {
  await mockBookingApi(page, { providers: ['stripe'] });
  // A checkout shape this build does not know (e.g. a provider added after the tab was opened).
  await page.route('**/api/v1/public/reservations', async (route) => {
    await route.fulfill({
      status: 201,
      json: { data: { reservationCode: 'WBJ-NEWPAY', status: 'PENDING_PAYMENT', depositStatus: 'PENDING', depositAmountUsd: 100, paymentExpiresAt: new Date(Date.now() + 600_000).toISOString(), paypal: null, stripe: null } },
    });
  });
  await reachGroupStep3(page, '12');
  await page.getByRole('checkbox').first().check();
  await page.getByTestId('group-deposit-consent').check();
  await page.getByRole('button', { name: /Continue to Deposit Hold/ }).click();
  await expect(page.getByText('Reload the page to continue with the latest version.')).toBeVisible();
  await expect(page).not.toHaveURL(/\/confirmed\//);
});

test('Step 3: SLOT_FULL returns to Step 2 and re-fetches that date\'s slots (cache would still show it free)', async ({
  page,
}) => {
  const rec = await mockBookingApi(page, { reservationErrors: ['SLOT_FULL'] });
  await page.goto('/?store=myeongdong-central&lang=en');
  await page.getByRole('tab', { name: /Dinner/ }).click();
  await page.getByTestId('slot-18:00').click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel(/Full Name/i).fill('Jane Doe');
  await page.getByLabel(/Email Address/i).fill('jane@gmail.com');
  await page.getByLabel(/Mobile Phone/i).fill('4155550199');
  await page.getByRole('checkbox').check();
  const before = rec.availabilitySessions.length;
  await page.getByRole('button', { name: 'Confirm Reservation' }).click();
  await expect(page.getByText('That time slot is no longer available')).toBeVisible();
  await expect(page.locator('#pax-input')).toBeVisible();
  await expect.poll(() => rec.availabilitySessions.length).toBeGreaterThan(before);
});

test('Step 2: pax field is clamped to the branch max and accepts digits only (no leading 0 / minus)', async ({
  page,
}) => {
  await mockBookingApi(page);
  await page.goto('/?store=myeongdong-central&lang=en');
  const paxInput = page.locator('#pax-input');
  const plus = page.getByRole('button', { name: 'Increase guests' });
  const minus = page.getByRole('button', { name: 'Decrease guests' });
  await expect(paxInput).toHaveAttribute('inputmode', 'numeric');

  // Typing past the branch max (38) is capped, never flagged afterwards.
  await paxInput.fill('50');
  await expect(paxInput).toHaveValue('38');
  await expect(plus).toBeDisabled();
  await expect(page.getByTestId('pax-error')).toHaveCount(0);
  await expect(page.getByTestId('pax-group-contact')).toHaveCount(0);

  await paxInput.fill('');
  await paxInput.pressSequentially('012');
  await expect(paxInput).toHaveValue('12');
  await paxInput.fill('');
  await paxInput.pressSequentially('-3');
  await expect(paxInput).toHaveValue('3');
  await paxInput.fill('2.5e');
  await expect(paxInput).toHaveValue('25');

  // Emptied field falls back to the last valid count on blur; minus stops at 1.
  await paxInput.fill('');
  await paxInput.blur();
  await expect(paxInput).toHaveValue('25');
  await paxInput.fill('1');
  await expect(minus).toBeDisabled();
  await plus.click();
  await expect(paxInput).toHaveValue('2');
});

test('manage: after the cutoff the buttons stay visible but disabled with the policy text', async ({ page }) => {
  await mockBookingApi(page, { manageOverrides: { canModify: false, canCancel: true } });
  await page.goto('/r/tok-v1?lang=en');
  await expect(page.getByRole('button', { name: 'Modify Reservation' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Cancel Reservation' })).toBeEnabled();
  await expect(page.getByTestId('cutoff-notice')).toContainText('30 minutes before your visit');
  // Regular reservation: the same prominent branch notice, without the penalty line.
  await expect(page.getByTestId('branch-hint')).toContainText("A reservation's branch can't be changed.");
  await expect(page.getByTestId('branch-penalty-hint')).toHaveCount(0);
});

test('manage: after the cancel cutoff both buttons are disabled with a contact link', async ({ page }) => {
  await mockBookingApi(page, { manageOverrides: { canModify: false, canCancel: false } });
  await page.goto('/r/tok-v1?lang=ko');
  await expect(page.getByRole('button', { name: '예약 변경' })).toBeDisabled();
  await expect(page.getByRole('button', { name: '예약 취소' })).toBeDisabled();
  await expect(page.getByTestId('cutoff-notice')).toContainText('온라인 변경·취소 마감 시간이 지났습니다');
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
  // 1–8 bookings (depositStatus NA): no deposit summary, no acknowledgement.
  await expect(page.getByTestId('cancel-deposit-summary')).toHaveCount(0);
});

test('manage: VERSION_CONFLICT reloads and refills the modify form', async ({ page }) => {
  await mockBookingApi(page, { patchConflictOnce: true });
  await page.goto('/r/tok-v1?lang=en');
  await page.getByRole('button', { name: 'Modify Reservation' }).click();
  await page.locator('#mod-pax').fill('3');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByTestId('change-confirm-modal').getByRole('button', { name: 'Change' }).click();

  await expect(page.getByRole('alert')).toContainText('updated elsewhere');
  await expect(page.locator('#mod-pax')).toHaveValue('6');
  await expect(page.locator('#mod-notes')).toHaveValue('Changed in another tab');
  await expect(page.getByTestId('manage-pax')).toHaveText('6');

  await page.locator('#mod-pax').fill('4');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByTestId('change-confirm-modal').getByRole('button', { name: 'Change' }).click();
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

// Booking rules are one global setting, so the api copies the same values onto every branch.
const withRules = (rules: Record<string, number>) => BRANCHES.map((b) => ({ ...b, ...rules }));

for (const [code, L] of [
  ['en', en],
  ['ko', ko],
  ['ja', ja],
  ['zh-Hans', zhHans],
  ['zh-Hant', zhHant],
] as const) {
  test(`booking window ${code}: Step 1 shows the branch maxAdvanceDays (30) and Step 2 lists dates up to it`, async ({ page }) => {
    await mockBookingApi(page, { branches: withRules({ maxAdvanceDays: 30 }) });
    await page.goto(`/?lang=${code}`);
    await expect(page.getByText(L.booking.policyFooterNotice.replace('{{days}}', '30'))).toBeVisible();
    await page.getByTestId('branch-card-myeongdong-central').getByRole('button', { name: L.booking.selectBranch }).click();
    await expect(page.getByTestId(`date-opt-${kstYmd(30)}`)).toBeAttached();
    await expect(page.getByTestId(`date-opt-${kstYmd(31)}`)).toHaveCount(0);
  });
}

test('booking rules: Step 1 deadline line follows the server values', async ({ page }) => {
  await mockBookingApi(page, {
    branches: withRules({ bookingCutoffHours: 1, modifyCutoffMinutes: 1, cancelCutoffMinutes: 15 }),
  });
  await page.goto('/?lang=en');
  await expect(
    page.getByText(
      'New bookings close 1 hour before your visit. You can change a booking online until 1 minute before, and cancel until 15 minutes before. Party-size changes that raise the deposit are only possible until 2 hours before.',
    ),
  ).toBeVisible();
  await page.goto('/?lang=ko');
  await expect(page.getByText('신규 예약은 방문 1시간 전, 온라인 변경은 1분 전, 취소는 15분 전까지 가능합니다.')).toBeVisible();
});

test('booking window: with only walk-in branches Step 1 shows no booking-window line', async ({ page }) => {
  await mockBookingApi(page, { branches: BRANCHES.map((b) => ({ ...b, bookingMode: 'WALK_IN_ONLY' })) });
  await page.goto('/?lang=en');
  await expect(page.getByText('New bookings close 6 hours before your visit.', { exact: false })).toBeVisible();
  await expect(page.getByText(/Book up to \d+ days ahead/)).toHaveCount(0);
});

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

test('small group (5–8): Step 2 banner, Step 3 deposit consent, stub hold for the configured $50', async ({ page }) => {
  await mockBookingApi(page);
  await page.goto('/?store=myeongdong-central&lang=en');
  await page.locator('#pax-input').fill('4');
  await expect(page.getByText(/temporary hold on your card/)).toHaveCount(0);
  await reachGroupStep3(page, '6');

  await expect(page.getByTestId('group-deposit-consent')).toBeVisible();
  const submit = page.getByRole('button', { name: 'Continue to Deposit Hold ($50 USD)' });
  await page.getByRole('checkbox').first().check();
  await page.getByTestId('group-deposit-consent').check();
  await submit.click();
  await expect(page.getByTestId('deposit-amount')).toContainText('$50 USD');
  await page.getByTestId('deposit-consent').check();
  await page.getByTestId('sandbox-paypal-authorize-btn').click();
  await expect(page).toHaveURL(/\/confirmed\/WBJ-GRP1$/);
  await expect(page.getByTestId('confirmed-deposit-card')).toContainText('$50 USD — Card Hold Active');
});

test('small group: the Step 2 banner names the party size and the server amount', async ({ page }) => {
  await mockBookingApi(page);
  await page.goto('/?store=myeongdong-central&lang=en');
  await page.locator('#pax-input').fill('7');
  await expect(page.getByRole('status').filter({ hasText: 'Reservations for 7 guests require a $50 USD temporary hold' })).toBeVisible();
});

test('no tier covers 6 guests (tier gap): they confirm without a deposit', async ({ page }) => {
  await mockBookingApi(page, { depositTiers: DEFAULT_DEPOSIT_TIERS.slice(1) });
  await reachGroupStep3(page, '6');
  await expect(page.getByTestId('group-deposit-consent')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Confirm Reservation' })).toBeVisible();
});

test('9+ group: Step 3 consents -> Step 4 penalty consent -> stub PayPal hold -> Step 5 deposit card', async ({
  page,
}) => {
  const rec = await mockBookingApi(page, { serverClockAheadMs: 10 * 60_000 });
  await reachGroupStep3(page, '10');

  const submit = page.getByRole('button', { name: 'Continue to Deposit Hold ($100 USD)' });
  await page.getByRole('checkbox').first().check();
  await expect(submit).toBeDisabled();
  await page.getByTestId('group-deposit-consent').check();
  await page.evaluate(() => window.scrollTo(0, 100_000));
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
  await submit.click();
  // Step 4 opens at the top even though Step 3 was scrolled down to its bottom bar.
  await expect(page.getByTestId('deposit-amount')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThanOrEqual(1);

  // Step 4: expiry is server time + 10 min with the server 10 min ahead; with the Date-header
  // correction the timer shows ~10:00 (device clock alone would show ~20:00).
  await expect(page.getByTestId('deposit-timer')).toHaveText(/^(10:00|09:\d\d)$/);
  await expectHelpNote(page);
  // Short summary up front; the full table waits in the closed policy disclosure.
  await expect(page.getByTestId('cancel-summary')).toContainText('Cancel 3+ days beforeFree');
  await expect(page.getByTestId('penalty-table')).toBeHidden();
  await page.getByText('Cancellation & no-show policy', { exact: true }).click();
  await expect(page.getByTestId('penalty-table')).toContainText('2 days before');
  await expect(page.getByText(/29 days/)).toHaveCount(0); // the maximum hold period is not shown
  await expect(page.getByTestId('penalty-window-warning')).toHaveCount(0);
  const pay = page.getByTestId('sandbox-paypal-authorize-btn');
  await expect(pay).toHaveAttribute('aria-disabled', 'true');
  await page.getByTestId('deposit-consent').check();
  await pay.click();

  await expect(page).toHaveURL(/\/confirmed\/WBJ-GRP1$/);
  await expect(page.getByTestId('confirmed-deposit-card')).toContainText('$100 USD — Card Hold Active');
  // The manage token comes from the authorize response.
  await expect(page.getByRole('link', { name: 'View My Reservation' })).toHaveAttribute('href', '/r/tok-v1');
  expect(rec.authorizeOrders).toEqual(['ORDER-WBJ-GRP1']);
  expect(await page.evaluate(() => sessionStorage.getItem('wbj_pending_payment'))).toBeNull();
});

test('9+ group: Back asks before leaving Step 4 and keeps the hold; a refresh releases it and resumes at Step 3', async ({
  page,
}) => {
  // Requests sent while the page unloads never reach page.route, so record the pagehide release call itself.
  await page.addInitScript(() => {
    const orig = window.fetch;
    window.fetch = (input, init) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.endsWith('/release')) {
        localStorage.setItem('e2e_release', JSON.stringify({ url, keepalive: init?.keepalive, body: init?.body }));
      }
      return orig(input, init);
    };
  });
  const rec = await mockBookingApi(page);
  await reachGroupStep3(page, '25');
  await page.getByRole('checkbox').first().check();
  await page.getByTestId('group-deposit-consent').check();
  const submit = page.getByRole('button', { name: 'Continue to Deposit Hold ($200 USD)' });
  await submit.click();
  await expect(page.getByTestId('deposit-amount')).toHaveText('$200 USD temporary hold');

  await page.getByRole('button', { name: 'Back', exact: true }).click();
  const modal = page.getByTestId('leave-deposit-modal');
  await expect(modal).toContainText('Your table stays held until the timer runs out');
  await modal.getByRole('button', { name: 'Go back' }).click();
  await expect(page.getByRole('heading', { name: 'Guest Details' })).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem('wbj_pending_payment'))).toBeNull();
  // Plain Back keeps the hold for reuse: no release call.
  expect(rec.releases).toEqual([]);

  await page.getByRole('checkbox').first().check();
  await page.getByTestId('group-deposit-consent').check();
  await submit.click();
  await expect(page.getByTestId('deposit-amount')).toBeVisible();
  // pagehide (reload / tab close) frees the seats with the pendingToken; the reload lands on Step 3, details kept.
  await page.reload();
  const sent = JSON.parse((await page.evaluate(() => localStorage.getItem('e2e_release'))) ?? 'null');
  expect(sent).toEqual({
    url: expect.stringMatching(/\/api\/v1\/public\/reservations\/WBJ-GRP1\/release$/),
    keepalive: true,
    body: JSON.stringify({ pendingToken: 'ptok-WBJ-GRP1' }),
  });
  await expect(page.getByRole('heading', { name: 'Guest Details' })).toBeVisible();
  await expect(page.getByTestId('deposit-amount')).toHaveCount(0);
  await expect(page.getByLabel(/Full Name/i)).toHaveValue('Jane Doe');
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
  await modal.getByRole('button', { name: 'Stay and Place Hold' }).click();
  await expect(page.getByTestId('deposit-timer')).toBeVisible();

  await page.goBack();
  await modal.getByRole('button', { name: 'Go back' }).click();
  await expect(page.getByLabel(/Full Name/i)).toHaveValue('Jane Doe');
  await submit.click();
  await expect(page.getByTestId('deposit-timer')).toBeVisible();
  expect(rec.reservationKeys).toHaveLength(2);
  expect(rec.reservationKeys[1]).not.toBe(rec.reservationKeys[0]);
});

test('9+ group: Step 4 countdown; at 00:00 back to Step 2 with the still-free slot kept and details prefilled', async ({ page }) => {
  await page.clock.install({ time: new Date() });
  const rec = await mockBookingApi(page);
  await reachGroupStep3(page, '10');
  await page.getByRole('checkbox').first().check();
  await page.getByTestId('group-deposit-consent').check();
  await page.getByRole('button', { name: 'Continue to Deposit Hold ($100 USD)' }).click();

  const bar = page.getByTestId('deposit-timer-bar');
  const timer = page.getByTestId('deposit-timer');
  await expect(timer).toHaveText(/^(10:00|09:\d\d)$/);
  await expect(bar).toContainText('Complete your booking in');
  // One bar: the countdown sits in the shared selection bar, which floats in view wherever the page is scrolled.
  await expect(page.getByTestId('selection-bar').filter({ visible: true })).toHaveCount(0);
  await expect(bar).toContainText('Myeongdong Central');
  await expect(bar).toContainText('6:00 PM');
  const vh = page.viewportSize()!.height;
  for (const y of [0, 100_000]) {
    await page.evaluate((top) => window.scrollTo(0, top), y);
    const box = (await bar.boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(vh);
  }
  // At the page end the bar sits below the pay button and above the footer (sticky), covering neither.
  const barBox = (await bar.boundingBox())!;
  const payBox = (await page.getByTestId('sandbox-paypal-authorize-btn').boundingBox())!;
  const footerBox = (await page.locator('footer').boundingBox())!;
  expect(payBox.y + payBox.height).toBeLessThanOrEqual(barBox.y);
  expect(footerBox.y).toBeGreaterThanOrEqual(barBox.y + barBox.height);
  await expect(bar).not.toHaveAttribute('data-urgent');

  await page.clock.fastForward('05:00');
  await expect(timer).toHaveText(/^0[45]:\d\d$/);
  await expect(page.getByTestId('deposit-timer-announcement')).toHaveText('5 minutes left to complete the deposit hold.');
  await page.clock.fastForward('04:10');
  await expect(bar).toHaveAttribute('data-urgent', 'true');

  await page.clock.fastForward('00:55');
  await expect(bar).toHaveCount(0);
  await expect(page.getByTestId('deposit-expired')).toContainText('Nothing was charged');
  await expect(page.getByTestId('sandbox-paypal-authorize-btn')).toHaveCount(0);
  await expect(page.getByTestId('deposit-consent')).toHaveCount(0);

  const before = rec.availabilitySessions.length;
  await page.getByTestId('deposit-restart-btn').click();
  // Step 2 re-fetches slots; 18:00 is still free, so it stays selected with no banner.
  await expect(page.locator('#pax-input')).toBeVisible();
  await expect.poll(() => rec.availabilitySessions.length).toBeGreaterThan(before);
  await expect(page.getByTestId('selection-bar').filter({ visible: true })).toContainText('6:00 PM');
  await expect(page.getByText('That time slot is no longer available')).toHaveCount(0);
  expect(await page.evaluate(() => sessionStorage.getItem('wbj_pending_payment'))).toBeNull();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByLabel(/Full Name/i)).toHaveValue('Jane Doe');
  await expect(page.getByLabel(/Mobile Phone/i)).toHaveValue('4155550199');
});

test('9+ group: payment expiry with the slot taken meanwhile clears it on Step 2 with a banner; details kept', async ({
  page,
}) => {
  await page.clock.install({ time: new Date() });
  const rec = await mockBookingApi(page);
  await reachGroupStep3(page, '10');
  await page.getByRole('checkbox').first().check();
  await page.getByTestId('group-deposit-consent').check();
  await page.getByRole('button', { name: 'Continue to Deposit Hold ($100 USD)' }).click();
  await expect(page.getByTestId('deposit-timer')).toBeVisible();

  rec.fullSlots.push('18:00');
  await page.clock.fastForward('10:05');
  await page.getByTestId('deposit-restart-btn').click();
  await expect(page.getByText('That time slot is no longer available. Please select another time.')).toBeVisible();
  const bar = page.getByTestId('selection-bar').filter({ visible: true });
  await expect(bar).toContainText('Select a time');
  await expect(bar.getByRole('button', { name: 'Continue' })).toBeDisabled();
  await page.getByRole('tab', { name: /Dinner/ }).click();
  await expect(page.getByTestId('slot-18:00')).toBeDisabled();

  await page.getByTestId('slot-19:00').click();
  await bar.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByLabel(/Full Name/i)).toHaveValue('Jane Doe');
  await expect(page.getByLabel(/Mobile Phone/i)).toHaveValue('4155550199');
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
  await expect(page.getByTestId('penalty-window-warning')).toContainText('Your visit is within 2 days');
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

  // Time-zone notice once at the top instead of a "KST" suffix after each time.
  await expect(page.getByTestId('timezone-notice')).toContainText('All times are Korea Standard Time (Seoul)');
  await expect(page.locator('main')).not.toContainText('KST');

  // Group (penalty window): the common branch notice plus the no-penalty email route.
  const hint = page.getByTestId('branch-hint').first();
  await expect(hint).toContainText("A reservation's branch can't be changed.");
  await expect(hint.getByTestId('branch-penalty-hint')).toContainText('without one');
  await expect(hint.getByRole('link')).toHaveAttribute('href', /^mailto:wangbijib@gmail\.com\?subject=.*WBJ-E2E123/);

  await page.getByRole('button', { name: 'Modify Reservation' }).click();
  await expect(page.getByTestId('date-lock-banner')).toContainText("Date can't be changed from 2 days before your visit");
  await expect(page.locator('#mod-date')).toBeDisabled();
  await expect(page.getByTestId('pax-decrease-banner')).toHaveCount(0);
  await page.locator('#mod-pax').fill('6');
  await expect(page.getByTestId('pax-decrease-banner')).toContainText('$200 USD');

  // Saving goes through the change confirm dialog: changed fields only, plus the kept-hold notice (booking-spec.md 4.2).
  await page.locator('#mod-slot').selectOption('19:00');
  const save = page.getByRole('button', { name: 'Save' });
  await save.click();
  const confirm = page.getByRole('dialog', { name: 'Change your reservation?' });
  await expect(confirm.getByTestId('change-row-pax')).toHaveText(/12\s*→\s*6/);
  await expect(confirm.getByTestId('change-row-datetime')).toContainText('7:00 PM');
  await expect(confirm.getByTestId('change-row-notes')).toHaveCount(0);
  await expect(confirm).toContainText('$200 USD');
  await expect(confirm.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(confirm).toHaveCount(0);
  await expect(save).toBeFocused();
  await expect(page.locator('#mod-pax')).toHaveValue('6');
  await save.click();
  await confirm.getByRole('button', { name: 'Cancel' }).click();
  await expect(confirm).toHaveCount(0);
  await save.click();
  await confirm.getByRole('button', { name: 'Change' }).click();
  await expect(page.getByRole('status')).toContainText('Your reservation has been updated');
});

const groupHold = (days: number, amount: number, expiresInDays = 25) => ({
  initial: { pax: 12, reservedDate: kstYmd(days) },
  deposit: {
    depositStatus: 'AUTHORIZED',
    totalAuthorizedAmountUsd: amount,
    depositExpiresAt: new Date(Date.now() + expiresInDays * 86_400_000).toISOString(),
    payments: [
      { id: 'p0', paymentKind: 'INITIAL', currency: 'USD', authorizedAmountUsd: amount, capturedAmountUsd: null, status: 'AUTHORIZED', expiresAt: null },
    ],
    cancellationPreview: { tier: 'D3_OR_EARLIER', penaltyRate: 0, penaltyAmountUsd: 0, releaseAmountUsd: amount },
  },
});

async function saveModify(page: Page, pax: string) {
  await page.getByRole('button', { name: 'Modify Reservation' }).click();
  await page.locator('#mod-pax').fill(pax);
  await page.locator('#mod-slot').selectOption('19:00');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByTestId('change-confirm-modal').getByRole('button', { name: 'Change' }).click();
}

test('9+ modify: pax increase -> AdditionalDepositModal -> stub PayPal re-authorization -> two-holds notice', async ({
  page,
}) => {
  const rec = await mockBookingApi(page, { ...groupHold(6, 100), patchReauth: 'PAX_INCREASE', serverClockAheadMs: 10 * 60_000 });
  await page.goto('/r/tok-v1?lang=en');
  await page.getByRole('button', { name: 'Modify Reservation' }).click();
  await expect(page.getByText('Guests (1–38)')).toBeVisible();
  await expect(page.locator('#mod-pax')).toHaveAttribute('max', '38');
  await page.locator('#mod-pax').fill('22');
  await expect(page.getByTestId('pax-reauth-notice')).toContainText('$200 USD');
  await page.locator('#mod-slot').selectOption('19:00');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByTestId('change-confirm-modal').getByRole('button', { name: 'Change' }).click();

  const modal = page.getByTestId('additional-deposit-modal');
  await expect(modal).toBeVisible();
  await expect(modal.getByRole('heading', { name: 'Update Deposit Hold' })).toBeVisible();
  await expect(modal.getByTestId('reauth-current')).toHaveText('$100 USD');
  await expect(modal.getByTestId('reauth-new')).toHaveText('$200 USD');
  await expect(modal.getByTestId('reauth-summary')).toContainText('your current $100 USD hold is released right away');
  await expect(modal.getByTestId('penalty-table')).toBeHidden();
  await modal.getByText('Cancellation & no-show policy', { exact: true }).click();
  await expect(modal.getByTestId('penalty-table')).toBeVisible();
  // Clock offset from the PATCH Date header: server 10 min ahead still shows ~10:00.
  await expect(modal.getByTestId('deposit-timer')).toHaveText(/^(10:00|09:\d\d)$/);
  await page.screenshot({ path: `test-results/reauth-modal-${test.info().project.name}.png` });

  const pay = modal.getByTestId('sandbox-paypal-authorize-btn');
  await expect(pay).toHaveAttribute('aria-disabled', 'true');
  await modal.getByTestId('deposit-consent').check();
  await pay.click();

  await expect(modal).toHaveCount(0);
  await expect(page.getByTestId('action-banner')).toContainText('new deposit hold');
  await expect(page.getByTestId('manage-pax')).toHaveText('22');
  await expect(page.getByTestId('deposit-total')).toHaveText('$200 USD');
  await expect(page.getByTestId('two-holds-notice')).toContainText('two holds may show');
  expect(rec.reauthOrders).toEqual(['ORDER-RE1']);
  expect(rec.reauthKeys[0]).toMatch(/^[0-9a-f-]{36}$/);
  expect(await page.evaluate(() => sessionStorage.getItem('wbj_pending_reauth'))).toBeNull();
  await page.screenshot({ path: `test-results/reauth-done-${test.info().project.name}.png`, fullPage: true });
});

test('manage: staff pax request (8 -> 12) shows the alert; paying sends version + pax and applies the new party', async ({ page }) => {
  const expiresAt = '2026-12-31T03:30:00.000Z'; // 12:30 PM KST (the mock does not enforce it)
  const rec = await mockBookingApi(page, {
    initial: { pax: 8, reservedDate: kstYmd(6) },
    deposit: { staffPaxRequest: { pax: 12, newDepositAmountUsd: 100, expiresAt, cancelsIfUnpaid: false } },
    patchReauth: 'PAX_INCREASE',
  });
  await page.goto('/r/tok-v1?lang=en');
  const alert = page.getByTestId('staff-pax-request');
  await expect(alert).toContainText('The restaurant has updated your party to 12 guests.');
  await expect(alert).toContainText('Please pay the $100 USD deposit by Dec 31, 2026 12:30 PM (Korea time)');
  await expect(alert).toContainText('your reservation stays as it is for 8 guests.');
  await expect(page.getByTestId('manage-pax')).toHaveText('8');
  await alert.getByRole('button', { name: 'Pay Deposit' }).click();

  const modal = page.getByTestId('additional-deposit-modal');
  await expect(modal).toBeVisible();
  expect(rec.patchBodies).toEqual([{ version: 1, pax: 12 }]);
  await modal.getByTestId('deposit-consent').check();
  await modal.getByTestId('sandbox-paypal-authorize-btn').click();

  await expect(modal).toHaveCount(0);
  await expect(page.getByTestId('manage-pax')).toHaveText('12');
  await expect(page.getByTestId('deposit-total')).toHaveText('$100 USD');
  await expect(page.getByTestId('staff-pax-request')).toHaveCount(0);
  expect(rec.reauthOrders).toEqual(['ORDER-RE1']);
});

test('9+ modify: re-authorization survives a refresh; closing keeps the original reservation', async ({ page }) => {
  const rec = await mockBookingApi(page, { ...groupHold(6, 100), patchReauth: 'PAX_INCREASE' });
  await page.goto('/r/tok-v1?lang=en');
  await saveModify(page, '22');
  const modal = page.getByTestId('additional-deposit-modal');
  await expect(modal).toBeVisible();

  await page.reload();
  await expect(modal.getByTestId('reauth-new')).toHaveText('$200 USD');
  await modal.getByRole('button', { name: 'Close' }).click();
  await expect(modal).toHaveCount(0);
  await expect(page.getByTestId('action-banner')).toContainText('original reservation and deposit hold are unchanged');
  await expect(page.getByTestId('manage-pax')).toHaveText('12');
  expect(rec.reauthOrders).toEqual([]);
  expect(await page.evaluate(() => sessionStorage.getItem('wbj_pending_reauth'))).toBeNull();
});

test('9+ modify: date past the hold validity shows the pre-notice and a DATE_EXPIRY modal', async ({ page }) => {
  await mockBookingApi(page, { ...groupHold(6, 100, 8), patchReauth: 'DATE_EXPIRY' });
  await page.goto('/r/tok-v1?lang=en');
  await page.getByRole('button', { name: 'Modify Reservation' }).click();
  await expect(page.getByTestId('date-reauth-notice')).toHaveCount(0);
  await page.locator('#mod-date').fill(kstYmd(7));
  await expect(page.getByTestId('date-reauth-notice')).toContainText('new card hold');
  await page.locator('#mod-slot').selectOption('19:00');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByTestId('change-confirm-modal').getByRole('button', { name: 'Change' }).click();
  const modal = page.getByTestId('additional-deposit-modal');
  await expect(modal.getByTestId('reauth-summary')).toContainText('released right away');
  await expect(modal.getByTestId('reauth-new')).toHaveText('$100 USD');
});

for (const [code, expected, formOpen] of [
  ['PAYMENT_TTL_EXPIRED', 'window ran out', true],
  ['SLOT_FULL', 'no longer available', true],
  ['PAYMENT_AUTHORIZATION_FAILED', 'declined', true],
  ['VERSION_CONFLICT', 'updated elsewhere', true],
  ['CUTOFF_EXCEEDED', 'deadline', false],
] as const) {
  test(`9+ modify: authorize-additional ${code} closes the modal and keeps the reservation`, async ({ page }) => {
    await mockBookingApi(page, { ...groupHold(6, 100), patchReauth: 'PAX_INCREASE', reauthErrors: [code] });
    await page.goto('/r/tok-v1?lang=en');
    await saveModify(page, '22');
    const modal = page.getByTestId('additional-deposit-modal');
    await modal.getByTestId('deposit-consent').check();
    await modal.getByTestId('sandbox-paypal-authorize-btn').click();
    // Time ran out: the modal shows the expired message first, then its Continue button closes it.
    if (code === 'PAYMENT_TTL_EXPIRED') await modal.getByTestId('deposit-restart-btn').click();
    await expect(modal).toHaveCount(0);
    await expect(page.getByTestId('action-banner')).toContainText(expected);
    await expect(page.getByTestId('manage-pax')).toHaveText('12');
    await expect(page.locator('#mod-pax')).toHaveCount(formOpen ? 1 : 0);
    if (code === 'VERSION_CONFLICT') await expect(page.locator('#mod-notes')).toHaveValue('Changed in another tab');
  });
}

test('9+ modify: PAYMENT_PROVIDER_ERROR stays in the modal and the retry reuses the Idempotency-Key', async ({ page }) => {
  const rec = await mockBookingApi(page, { ...groupHold(6, 100), patchReauth: 'PAX_INCREASE', reauthErrors: ['PAYMENT_PROVIDER_ERROR'] });
  await page.goto('/r/tok-v1?lang=en');
  await saveModify(page, '22');
  const modal = page.getByTestId('additional-deposit-modal');
  await modal.getByTestId('deposit-consent').check();
  await modal.getByTestId('sandbox-paypal-authorize-btn').click();
  await expect(modal.getByRole('alert')).toContainText('could not load the payment screen');
  await modal.getByTestId('sandbox-paypal-authorize-btn').click();
  await expect(modal).toHaveCount(0);
  await expect(page.getByTestId('manage-pax')).toHaveText('22');
  expect(rec.reauthKeys).toHaveLength(2);
  expect(rec.reauthKeys[1]).toBe(rec.reauthKeys[0]);
});

test('modify: MODIFY_RESTRICTED_PENALTY_WINDOW resets the date and shows the contact link', async ({
  page,
}) => {
  await mockBookingApi(page, { ...groupHold(6, 100), patchErrors: ['MODIFY_RESTRICTED_PENALTY_WINDOW'] });
  await page.goto('/r/tok-v1?lang=en');
  await page.getByRole('button', { name: 'Modify Reservation' }).click();
  await page.locator('#mod-date').fill(kstYmd(5));
  await page.locator('#mod-slot').selectOption('19:00');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByTestId('change-confirm-modal').getByRole('button', { name: 'Change' }).click();
  const banner = page.getByTestId('action-banner');
  await expect(banner).toContainText("Date can't be changed from 2 days before your visit");
  await expect(banner.getByRole('link')).toHaveAttribute('href', 'mailto:wangbijib@gmail.com');
  await expect(page.locator('#mod-date')).toHaveValue(kstYmd(6));
});

test('modify: LEGACY_CHANGE_CONTACT_STORE (old-website booking) shows the contact message and resets the form', async ({
  page,
}) => {
  await mockBookingApi(page, { ...groupHold(6, 100), patchErrors: ['LEGACY_CHANGE_CONTACT_STORE'] });
  await page.goto('/r/tok-v1?lang=en');
  await saveModify(page, '14');
  await expect(page.getByTestId('action-banner')).toHaveText(
    "This reservation was made on our previous website, so this change can't be made online. Please contact wangbijib@gmail.com to change the party size or date.",
  );
  await expect(page.locator('#mod-pax')).toHaveValue('12');
  await expect(page.getByTestId('reauth-summary')).toHaveCount(0);
});

test('modify: DEPOSIT_CHANGE_CONTACT_STORE (new hold too far ahead) shows the contact message and resets the form', async ({
  page,
}) => {
  await mockBookingApi(page, { ...groupHold(6, 100), patchErrors: ['DEPOSIT_CHANGE_CONTACT_STORE'] });
  await page.goto('/r/tok-v1?lang=en');
  await saveModify(page, '14');
  await expect(page.getByTestId('action-banner')).toHaveText(
    "This change or deposit payment can't be completed online this far ahead of your visit. Please contact wangbijib@gmail.com.",
  );
  await expect(page.locator('#mod-pax')).toHaveValue('12');
  await expect(page.getByTestId('reauth-summary')).toHaveCount(0);
});

test('modify: a booking beyond a shortened window keeps its own date selectable and sends the manage token for slots', async ({
  page,
}) => {
  // Window is 21 days (BRANCHES[0]); the booking was made 25 days ahead before it shrank.
  const rec = await mockBookingApi(page, { initial: { reservedDate: kstYmd(25) } });
  await page.goto('/r/tok-v1?lang=en');
  await page.getByRole('button', { name: 'Modify Reservation' }).click();
  const dateInput = page.locator('#mod-date');
  await expect(dateInput).toHaveAttribute('max', kstYmd(25));
  await expect(page.locator('#mod-slot')).toBeEnabled();
  expect(rec.availabilityManageTokens.at(-1)).toBe('tok-v1');
  // A date between the window end and the booking's date is not taken.
  await dateInput.fill(kstYmd(23));
  await expect(dateInput).toHaveValue(kstYmd(25));
  await expect(page.getByTestId('mod-date-out-of-range')).toHaveText(
    'This date is outside the booking window. Please choose one of the dates shown.',
  );
  await dateInput.fill(kstYmd(20));
  await expect(dateInput).toHaveValue(kstYmd(20));
  await expect(page.getByTestId('mod-date-out-of-range')).toHaveCount(0);
});

test('modify: a booking without a deposit increased into a deposit tier is told about the first deposit hold', async ({ page }) => {
  await mockBookingApi(page, { initial: { reservedDate: kstYmd(5) } });
  await page.goto('/r/tok-v1?lang=en');
  await page.getByRole('button', { name: 'Modify Reservation' }).click();
  await page.locator('#mod-pax').fill('4');
  await expect(page.getByTestId('pax-reauth-notice')).toHaveCount(0);
  await page.locator('#mod-pax').fill('6');
  await expect(page.getByTestId('pax-reauth-notice')).toContainText('$50 USD');
  await page.locator('#mod-pax').fill('12');
  await expect(page.getByTestId('pax-reauth-notice')).toContainText('$100 USD');
});

test('modify: with no tier for 5–8 guests, 8 guests need no deposit', async ({ page }) => {
  await mockBookingApi(page, { initial: { reservedDate: kstYmd(5) }, depositTiers: DEFAULT_DEPOSIT_TIERS.slice(1) });
  await page.goto('/r/tok-v1?lang=en');
  await page.getByRole('button', { name: 'Modify Reservation' }).click();
  await page.locator('#mod-pax').fill('8');
  await expect(page.getByTestId('pax-reauth-notice')).toHaveCount(0);
  await page.locator('#mod-pax').fill('9');
  await expect(page.getByTestId('pax-reauth-notice')).toContainText('$100 USD');
});

const withPreview = (days: number, amount: number, rate: 0 | 50 | 100, tier: string) => {
  const base = groupHold(days, amount);
  const penalty = (amount * rate) / 100;
  return {
    ...base,
    deposit: {
      ...base.deposit,
      cancellationPreview: { tier, penaltyRate: rate, penaltyAmountUsd: penalty, releaseAmountUsd: amount - penalty },
    },
  };
};

test('cancel deposit D-2: red alert, branch-move mailto, required acknowledgement, charge/release summary', async ({
  page,
}) => {
  await mockBookingApi(page, withPreview(2, 200, 50, 'D2'));
  await page.goto('/r/tok-v1?lang=en');
  await page.getByRole('button', { name: 'Cancel Reservation' }).click();
  const dialog = page.getByRole('dialog', { name: 'Cancel Reservation?' });
  const alert = dialog.getByTestId('cancel-penalty-alert');
  await expect(alert).toHaveAttribute('role', 'alert');
  await expect(alert).toContainText('2 days before (D-2) · 50%');
  await expect(dialog.getByTestId('cancel-penalty-amount')).toHaveText('$100 USD');
  await expect(dialog.getByTestId('cancel-release-amount')).toHaveText('$100 USD');
  await expect(dialog.getByTestId('cancel-branch-hint').getByRole('link')).toHaveAttribute(
    'href',
    /^mailto:wangbijib@gmail\.com\?subject=.*WBJ-E2E123/,
  );
  const confirm = dialog.getByRole('button', { name: 'Confirm Cancellation' });
  await expect(confirm).toBeDisabled();
  await dialog.getByTestId('cancel-penalty-ack').check();
  await page.screenshot({ path: `test-results/cancel-penalty-${test.info().project.name}.png` });
  await confirm.click();

  const summary = page.getByTestId('cancel-deposit-summary');
  await expect(summary).toContainText('Charged (50% penalty)');
  await expect(summary.getByTestId('cancel-charged')).toHaveText('$100 USD');
  await expect(summary.getByTestId('cancel-released')).toHaveText('$100 USD');
  await expect(summary.getByTestId('cancel-release-notice')).toHaveText(
    /^\$100 USD was charged as the cancellation penalty and the remaining \$100 USD of the hold has been released\./,
  );
  await expect(page.getByTestId('cancel-retrying')).toHaveCount(0);
  await expect(page.getByTestId('manage-status')).toHaveText('Cancelled');
  await expect(page.getByTestId('deposit-status')).toHaveText('Charged');
  // No misleading "$0 USD authorized" row once the hold is charged/released.
  await expect(page.getByTestId('deposit-total')).toHaveCount(0);
  await page.screenshot({ path: `test-results/cancel-summary-${test.info().project.name}.png`, fullPage: true });
});

test('cancel deposit D-1: 100% charge needs acknowledgement; reopening resets it', async ({ page }) => {
  await mockBookingApi(page, withPreview(1, 100, 100, 'D1'));
  await page.goto('/r/tok-v1?lang=en');
  await page.getByRole('button', { name: 'Cancel Reservation' }).click();
  const dialog = page.getByRole('dialog', { name: 'Cancel Reservation?' });
  await expect(dialog.getByTestId('cancel-penalty-amount')).toHaveText('$100 USD');
  await expect(dialog.getByTestId('cancel-release-amount')).toHaveText('$0 USD');
  await dialog.getByTestId('cancel-penalty-ack').check();
  await dialog.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'Cancel Reservation' }).click();
  await expect(dialog.getByTestId('cancel-penalty-ack')).not.toBeChecked();
  await expect(dialog.getByRole('button', { name: 'Confirm Cancellation' })).toBeDisabled();
});

test('cancel deposit D-3+: free release notice without acknowledgement', async ({ page }) => {
  await mockBookingApi(page, withPreview(6, 200, 0, 'D3_OR_EARLIER'));
  await page.goto('/r/tok-v1?lang=en');
  await page.getByRole('button', { name: 'Cancel Reservation' }).click();
  const dialog = page.getByRole('dialog', { name: 'Cancel Reservation?' });
  await expect(dialog.getByTestId('cancel-free-notice')).toContainText('$200 USD');
  await expect(dialog.getByTestId('cancel-penalty-alert')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Confirm Cancellation' }).click();
  const summary = page.getByTestId('cancel-deposit-summary');
  await expect(summary.getByTestId('cancel-charged')).toHaveText('$0 USD');
  await expect(summary.getByTestId('cancel-released')).toHaveText('$200 USD');
  await expect(summary.getByTestId('cancel-release-notice')).toHaveText(/^The hold has been released\./);
});

test('cancel deposit: depositProcessing RETRYING shows the automatic-retry notice', async ({ page }) => {
  await mockBookingApi(page, { ...withPreview(2, 200, 50, 'D2'), cancelRetrying: true });
  await page.goto('/r/tok-v1?lang=en');
  await page.getByRole('button', { name: 'Cancel Reservation' }).click();
  const dialog = page.getByRole('dialog', { name: 'Cancel Reservation?' });
  await dialog.getByTestId('cancel-penalty-ack').check();
  await dialog.getByRole('button', { name: 'Confirm Cancellation' }).click();
  await expect(page.getByTestId('cancel-retrying')).toContainText('retried automatically');
  await expect(page.getByTestId('manage-status')).toHaveText('Cancelled');
});

test('brand header mirrors the official GNB; lookup + language sit in the bar above the stepper', async ({
  page,
  isMobile,
}) => {
  await mockBookingApi(page);
  await page.goto('/?lang=en');
  await expect(page).toHaveTitle('Reservations | Wangbijib Seoul');
  const official = 'https://www.wangbijib-restaurant.com';
  let scope = page.locator('header');
  if (isMobile) {
    const burger = page.getByRole('button', { name: 'Open Menu' });
    await burger.click();
    scope = page.getByRole('dialog', { name: 'Main menu' });
    await expect(scope.getByRole('button', { name: 'Close Menu' })).toBeFocused();
  }
  const nav = scope.getByRole('navigation', { name: 'Main menu' });
  await expect(nav.getByRole('link', { name: 'Menu', exact: true })).toHaveAttribute('href', `${official}/menu`);
  await expect(nav.getByRole('link', { name: 'Branches' })).toHaveAttribute('href', `${official}/branches`);
  await expect(nav.getByRole('link', { name: 'Reservations' })).toHaveAttribute('aria-current', 'page');
  await expect(page.locator(`a[href^="${official}"][target]`)).toHaveCount(0);
  if (isMobile) {
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Open Menu' })).toBeFocused();
  }
  // Lookup + language sit in the bar under the header, above the stepper, not in the GNB.
  await expect(page.locator('header').getByRole('link', { name: 'Find My Reservation' })).toHaveCount(0);
  await expect(page.locator('header').getByRole('combobox')).toHaveCount(0);
  const bar = page.getByTestId('locale-bar');
  const barBox = (await bar.boundingBox())!;
  const headerBox = (await page.locator('header').boundingBox())!;
  const stepperBox = (await page.getByRole('list', { name: 'Booking progress' }).boundingBox())!;
  expect(barBox.y).toBeGreaterThanOrEqual(headerBox.y + headerBox.height - 1);
  expect(barBox.y + barBox.height).toBeLessThanOrEqual(stepperBox.y + 1);
  // Both items sit on the right: lookup link immediately left of the language selector.
  const findBox = (await bar.getByRole('link', { name: 'Find My Reservation' }).boundingBox())!;
  const langBox = (await bar.getByRole('combobox', { name: 'Language' }).boundingBox())!;
  expect(findBox.x + findBox.width).toBeLessThanOrEqual(langBox.x);
  expect(findBox.x).toBeGreaterThan(barBox.x + barBox.width / 3);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  // Custom listbox (no native <select>): click to open, pick an option; keyboard works too.
  await bar.getByRole('combobox', { name: 'Language' }).click();
  await bar.getByRole('option', { name: '한국어' }).click();
  await expect(bar.getByRole('link', { name: '예약 조회' })).toBeVisible();
  const langKo = bar.getByRole('combobox', { name: '언어' });
  await expect(langKo).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Home');
  await page.keyboard.press('Enter');
  await bar.getByRole('link', { name: 'Find My Reservation' }).click();
  await expect(page).toHaveURL(/\/manage\/find$/);
  await expect(page.getByTestId('locale-bar').getByRole('combobox', { name: 'Language' })).toBeVisible();
  // Footer is logo only (no links, no ticker).
  await expect(page.locator('footer').getByRole('img', { name: 'Wangbijib' })).toBeVisible();
  await expect(page.locator('footer a')).toHaveCount(0);
});

test('Step 3 focus: Full Name on arrival, domain pick jumps to the next field, Custom focuses its input', async ({
  page,
}) => {
  await mockBookingApi(page);
  await page.goto('/?store=myeongdong-central&lang=en');
  await page.getByRole('tab', { name: /Dinner/ }).click();
  await page.getByTestId('slot-18:00').click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByLabel(/Full Name/i)).toBeFocused();

  await page.getByLabel(/Email Address/i).fill('jane');
  const domain = page.getByRole('combobox', { name: 'Email domain' });
  await domain.click();
  await domain.pressSequentially('gm');
  const list = page.getByTestId('email-domain-select-listbox');
  await expect(list.getByRole('option')).toHaveText(['gmail.com', 'Custom domain']);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(domain).toHaveValue('gmail.com');
  await expect(page.getByRole('combobox', { name: 'Country dial code' })).toBeFocused();
  await expect(page.getByTestId('email-submit-preview')).toContainText('jane@gmail.com');

  // Custom is pinned at the bottom even when the filter matches nothing.
  await domain.click();
  await domain.pressSequentially('nomatch');
  await expect(list.getByRole('option')).toHaveText(['Custom domain']);
  await list.getByRole('option', { name: 'Custom domain' }).click();
  const custom = page.getByTestId('email-custom-domain');
  await expect(custom).toBeFocused();
  await custom.fill('company.com');
  await expect(page.getByTestId('email-submit-preview')).toContainText('jane@company.com');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('Back sits top-right in the step header on Steps 2, 3 and 4', async ({ page }) => {
  await mockBookingApi(page);
  await reachGroupStep3(page, '10');
  const back = page.getByRole('button', { name: 'Back', exact: true });
  expect((await back.boundingBox())!.y).toBeLessThan((await page.getByLabel(/Full Name/i).boundingBox())!.y);

  await page.getByRole('checkbox').first().check();
  await page.getByTestId('group-deposit-consent').check();
  await page.getByRole('button', { name: 'Continue to Deposit Hold ($100 USD)' }).click();
  await expect(page.getByTestId('deposit-amount')).toBeVisible();
  await expect(back).toHaveCount(1);
  // Above the reservation summary and the PayPal button, like Steps 2/3.
  const backBox = (await back.boundingBox())!;
  expect(backBox.y).toBeLessThan((await page.getByTestId('deposit-amount').boundingBox())!.y);
  expect(backBox.y).toBeLessThan((await page.getByTestId('sandbox-paypal-authorize-btn').boundingBox())!.y);
});

test('top clock shows "Current time" in Seoul and turns over within a second of the minute change', async ({ page }) => {
  // 2026-12-07 15:29:58 KST
  await page.clock.install({ time: new Date('2026-12-07T06:29:58Z') });
  await mockBookingApi(page);
  await page.goto('/?lang=en');
  const now = page.getByTestId('seoul-now');
  await expect(now).toHaveText('Current timeMon, Dec 7, 3:29 PM');
  await page.clock.fastForward(3_000);
  await expect(now).toHaveText('Current timeMon, Dec 7, 3:30 PM');
});

test('one bottom selection bar on Steps 2 and 3; Step 3 CTA lives in it and waits for valid input', async ({ page }) => {
  await mockBookingApi(page);
  await page.goto('/?store=myeongdong-central&lang=en');
  // Meal tabs carry no remaining-slot counts.
  await expect(page.getByRole('tab')).toHaveText(['Lunch (~4:50 PM)', 'Dinner (5:00 PM~)']);
  await page.getByRole('tab', { name: /Dinner/ }).click();
  await page.getByTestId('slot-18:00').click();
  const bar = page.getByTestId('selection-bar').filter({ visible: true });
  await expect(bar).toContainText('Wangbijib Myeongdong Central Branch');
  await expect(bar).toContainText('6:00 PM');
  await bar.getByRole('button', { name: 'Continue' }).click();

  // Step 3: no summary at the top, no submit button in the page body; the bar holds the CTA.
  await expect(page.getByTestId('step3-summary-datetime')).toHaveCount(0);
  await expect(page.locator('form button[type=submit]')).toHaveCount(0);
  await expect(bar).toHaveCount(1);
  await expect(bar).toContainText('Wangbijib Myeongdong Central Branch');
  await expect(bar).toContainText('2 guests');
  const cta = bar.getByRole('button', { name: 'Confirm Reservation' });
  await expect(cta).toBeDisabled();
  await page.getByLabel(/Full Name/i).fill('Jane Doe');
  await page.getByLabel(/Email Address/i).fill('jane@gmail.com');
  await page.getByLabel(/Mobile Phone/i).fill('4155550199');
  await expect(cta).toBeDisabled();
  await page.getByRole('checkbox').check();
  await expect(cta).toBeEnabled();
  await page.getByLabel(/Full Name/i).fill('홍길동');
  await expect(cta).toBeDisabled();
});

test('Step 3 fields: blue focus, red border + glow when invalid (kept after blur), untouched empty fields stay neutral', async ({
  page,
}) => {
  await mockBookingApi(page);
  await page.goto('/?store=myeongdong-central&lang=en');
  await page.getByRole('tab', { name: /Dinner/ }).click();
  await page.getByTestId('slot-18:00').click();
  await page.getByRole('button', { name: 'Continue' }).click();

  const name = page.getByLabel(/Full Name/i);
  const email = page.getByLabel(/Email Address/i);
  await expect(name).toBeFocused();
  await expect(name).toHaveCSS('border-top-color', 'rgb(37, 99, 235)');
  await expect(name).not.toHaveAttribute('aria-invalid', 'true');

  await name.fill('홍길동');
  await expect(name).toHaveAttribute('aria-invalid', 'true');
  await expect(name).toHaveAccessibleDescription(/English letters only/);
  await email.click();
  // Still red after blur, with the glow.
  await expect(name).toHaveCSS('border-top-color', 'rgb(239, 68, 68)');
  await expect(name).toHaveCSS('box-shadow', /rgba\(239, 68, 68/);
  // Email is focused and untouched: blue, not red.
  await expect(email).not.toHaveAttribute('aria-invalid', 'true');
  await expect(email).toHaveCSS('border-top-color', 'rgb(37, 99, 235)');

  // Leaving the email group with an incomplete address marks it (and its domain Combobox) invalid.
  await email.fill('jane');
  await page.getByLabel(/Mobile Phone/i).click();
  await expect(email).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByRole('combobox', { name: 'Email domain' })).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByText('Please enter a valid email address.')).toBeVisible();

  await name.fill('Jane Doe');
  await expect(name).not.toHaveAttribute('aria-invalid', 'true');
});

test('9+ group: Step 4 consent gates the pay button with a visible hint; paying goes loading -> confirmed with no other screen', async ({
  page,
}) => {
  await mockBookingApi(page, { authorizeDelayMs: 800 });
  await reachGroupStep3(page, '10');
  await page.getByRole('checkbox').first().check();
  await page.getByTestId('group-deposit-consent').check();
  await page.getByRole('button', { name: 'Continue to Deposit Hold ($100 USD)' }).click();

  // Unchecked consent: the button reads as disabled; clicking it explains why and marks the checkbox.
  const pay = page.getByTestId('sandbox-paypal-authorize-btn');
  const consent = page.getByTestId('deposit-consent');
  await expect(pay).toHaveAttribute('aria-disabled', 'true');
  await pay.click({ force: true }); // aria-disabled stays clickable so it can explain itself
  await expect(page.getByText('Please agree to the terms above to continue.')).toBeVisible();
  await expect(consent).toHaveAttribute('aria-invalid', 'true');
  await expect(consent).toBeFocused();
  await consent.check();
  await expect(page.getByText('Please agree to the terms above to continue.')).toHaveCount(0);
  await expect(pay).not.toHaveAttribute('aria-disabled', 'true');

  // Record every screen shown between paying and the confirmed page.
  await page.evaluate(() => {
    const w = window as unknown as { seen: string[] };
    w.seen = [];
    const note = () => {
      const name = document.getElementById('guest-name');
      if (name && name.offsetParent !== null) w.seen.push('step3');
      if (document.querySelector('[data-testid="deposit-expired"]')) w.seen.push('expired');
      if (document.querySelector('[role="alert"]')) w.seen.push('alert');
      if (document.querySelector('#pax-input')) w.seen.push('step2');
    };
    new MutationObserver(note).observe(document.body, { childList: true, subtree: true, attributes: true });
  });
  await pay.click();
  await expect(page.getByTestId('deposit-authorizing')).toBeVisible();
  await expect(page).toHaveURL(/\/confirmed\/WBJ-GRP1$/);
  await expect(page.getByTestId('confirmed-code')).toHaveText('WBJ-GRP1');
  expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual([]);
});

test('9+ group: Back from Step 4 (also after a refresh) returns to Step 3 with every entered detail kept', async ({
  page,
}) => {
  await mockBookingApi(page);
  await reachGroupStep3(page, '10');
  // Custom domain, non-default dial code and notes: every field the guest can fill.
  await page.getByLabel(/Email Address/i).fill('jane');
  const domain = page.getByRole('combobox', { name: 'Email domain' });
  await domain.click();
  await page.getByTestId('email-domain-select-listbox').getByRole('option', { name: 'Custom domain' }).click();
  await page.getByTestId('email-custom-domain').fill('company.com');
  const dial = page.getByRole('combobox', { name: 'Country dial code' });
  await dial.click();
  await dial.pressSequentially('82');
  await page.keyboard.press('Enter');
  await page.getByLabel(/Mobile Phone/i).fill('1012345678');
  await page.locator('#guest-notes').fill('Window seat please');
  await page.getByRole('checkbox').first().check();
  await page.getByTestId('group-deposit-consent').check();

  const expectKept = async () => {
    await expect(page.getByRole('heading', { name: 'Guest Details' })).toBeVisible();
    await expect(page.getByLabel(/Full Name/i)).toHaveValue('Jane Doe');
    await expect(page.getByLabel(/Email Address/i)).toHaveValue('jane');
    await expect(domain).toHaveValue('Custom domain');
    await expect(page.getByTestId('email-custom-domain')).toHaveValue('company.com');
    await expect(dial).toHaveValue('+82');
    await expect(page.getByLabel(/Mobile Phone/i)).toHaveValue('1012345678');
    await expect(page.locator('#guest-notes')).toHaveValue('Window seat please');
  };
  const goBackFromStep4 = async () => {
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await page.getByTestId('leave-deposit-modal').getByRole('button', { name: 'Go back' }).click();
  };
  const submit = page.getByRole('button', { name: 'Continue to Deposit Hold ($100 USD)' });

  await submit.click();
  await expect(page.getByTestId('deposit-amount')).toBeVisible();
  await goBackFromStep4();
  await expectKept();

  // A refresh on Step 4 releases the hold and remounts the wizard on Step 3, rebuilt from storage.
  await page.getByRole('checkbox').first().check();
  await page.getByTestId('group-deposit-consent').check();
  await submit.click();
  await expect(page.getByTestId('deposit-amount')).toBeVisible();
  await page.reload();
  await expectKept();
});

async function submitGroupStep3(page: Page, amount = 100) {
  await page.getByRole('checkbox').first().check();
  await page.getByTestId('group-deposit-consent').check();
  await page.getByRole('button', { name: `Continue to Deposit Hold ($${amount} USD)` }).click();
  await expect(page.getByTestId('deposit-amount')).toBeVisible();
}

async function backToStep3(page: Page) {
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByTestId('leave-deposit-modal').getByRole('button', { name: 'Go back' }).click();
  await expect(page.getByRole('heading', { name: 'Guest Details' })).toBeVisible();
}

test('9+ group: Back -> resubmit reuses the hold with resumePendingToken; the countdown continues, not restarts', async ({
  page,
}) => {
  const rec = await mockBookingApi(page);
  await reachGroupStep3(page, '10');
  await submitGroupStep3(page);
  await expect(page.getByTestId('deposit-timer')).toHaveText(/^(10:00|09:5\d)$/);
  await page.waitForTimeout(2_200);

  await backToStep3(page);
  await submitGroupStep3(page);
  // Same hold (code + expiry from the latest response): the timer kept running instead of jumping back to 10:00.
  await expect(page.getByTestId('deposit-timer')).toHaveText(/^09:5[0-7]$/);
  expect(rec.resumeTokens).toEqual([null, 'ptok-WBJ-GRP1']);
  expect(rec.reservationKeys[1]).not.toBe(rec.reservationKeys[0]);
  // The first token was spent by the successful submit: the resubmit carries a fresh one.
  expect(rec.createTurnstileTokens).toHaveLength(2);
  expect(rec.createTurnstileTokens[1]).not.toBe(rec.createTurnstileTokens[0]);
  expect(rec.releases).toEqual([]);

  await page.getByTestId('deposit-consent').check();
  await page.getByTestId('sandbox-paypal-authorize-btn').click();
  await expect(page).toHaveURL(/\/confirmed\/WBJ-GRP1$/);
  expect(rec.authorizeOrders).toEqual(['ORDER-WBJ-GRP1']);
});

test('9+ group: starting over from Step 4 (Reservations / logo reset) releases the hold', async ({ page, isMobile }) => {
  const rec = await mockBookingApi(page);
  await reachGroupStep3(page, '10');
  await submitGroupStep3(page);

  if (isMobile) await page.getByRole('button', { name: 'Open Menu' }).click();
  await page.getByRole('navigation', { name: 'Main menu' }).getByRole('link', { name: 'Reservations' }).click();
  await expect(page.getByRole('heading', { name: 'Select a Branch' })).toBeVisible();
  await expect.poll(() => rec.releases).toEqual([{ code: 'WBJ-GRP1', pendingToken: 'ptok-WBJ-GRP1' }]);
  expect(await page.evaluate(() => sessionStorage.getItem('wbj_pending_payment'))).toBeNull();
});

test('9+ group: a superseded PayPal order shows the retry message; Back -> resubmit continues with the latest order', async ({
  page,
}) => {
  const rec = await mockBookingApi(page, { authorizeErrors: ['PAYMENT_ORDER_SUPERSEDED'] });
  await reachGroupStep3(page, '10');
  await submitGroupStep3(page);
  await page.getByTestId('deposit-consent').check();
  await page.getByTestId('sandbox-paypal-authorize-btn').click();
  await expect(page.getByText('This payment was replaced by a newer one')).toBeVisible();
  await expect(page).not.toHaveURL(/\/confirmed\//);

  await backToStep3(page);
  await submitGroupStep3(page);
  await page.getByTestId('deposit-consent').check();
  await page.getByTestId('sandbox-paypal-authorize-btn').click();
  await expect(page).toHaveURL(/\/confirmed\/WBJ-GRP1$/);
  expect(rec.resumeTokens).toEqual([null, 'ptok-WBJ-GRP1']);
  expect(rec.authorizeOrders).toEqual(['ORDER-WBJ-GRP1', 'ORDER-WBJ-GRP1']);
});

// i18n: ja / zh-Hans / zh-Hant through Steps 1–4 with no horizontal overflow (also at 360px) and no raw keys.
const SHOT_DIR = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.I18N_SHOT_DIR;
const EN_KEY_NAMES = (function names(o: unknown): string[] {
  return o && typeof o === 'object'
    ? Object.entries(o).flatMap(([k, v]) => (Array.isArray(v) || typeof v !== 'object' ? [k] : [k, ...names(v)]))
    : [];
})(en).filter((k) => /^[a-z]+[A-Z]/.test(k) && k.length > 6);

for (const [code, L, branchHeading] of [
  ['ja', ja, '店舗を選択'],
  ['zh-hans', zhHans, '选择门店'],
  ['zh-Hant', zhHant, '選擇分店'],
] as const) {
  test(`i18n ${code}: Steps 1–4 render translated, without overflow or raw keys`, async ({ page, isMobile }) => {
    await mockBookingApi(page);
    const canonical = code === 'zh-hans' ? 'zh-Hans' : code; // ?lang= accepts lowercase variants
    const check = async (step: number) => {
      await page.waitForTimeout(200);
      const text = await page.locator('body').innerText();
      expect(text).not.toMatch(/\b(?:common|booking|manage|errors)[:.][a-zA-Z]/);
      for (const key of EN_KEY_NAMES) expect(text, key).not.toContain(key);
      const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(await overflow()).toBeLessThanOrEqual(0);
      if (SHOT_DIR) await page.screenshot({ path: `${SHOT_DIR}/i18n-${canonical}-${isMobile ? 'mobile' : 'desktop'}-step${step}.png`, fullPage: true });
      if (isMobile) {
        await page.setViewportSize({ width: 360, height: 780 });
        expect(await overflow(), `360px step ${step}`).toBeLessThanOrEqual(0);
        await page.setViewportSize({ width: 390, height: 664 });
      }
    };

    await page.goto(`/?lang=${code}`);
    await expect(page.getByRole('heading', { name: branchHeading })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', canonical);
    await expect(page).toHaveTitle(L.common.pageTitle);
    // Branch names are never translated.
    // Card titles drop the trailing " Branch"; the Step 2 heading keeps the full name.
    await expect(page.getByTestId('branch-card-myeongdong-central').getByRole('heading')).toHaveText('Wangbijib Myeongdong Central');
    await check(1);

    await page.getByTestId('branch-card-myeongdong-central').getByRole('button', { name: L.booking.selectBranch }).click();
    await expect(page.getByRole('heading', { name: 'Wangbijib Myeongdong Central Branch' })).toBeVisible();
    await page.locator('#pax-input').fill('10');
    await page.getByTestId(`date-opt-${kstYmd(5)}`).click();
    await page.getByRole('tab').filter({ hasText: L.booking.dinnerSection }).click();
    await page.getByTestId('slot-18:00').click();
    await check(2);

    await page.getByRole('button', { name: L.common.continue, exact: true }).click();
    await expect(page.getByRole('heading', { name: L.booking.step3Title })).toBeVisible();
    await page.locator('#guest-name').fill('Jane Doe');
    await page.locator('#guest-email').fill('jane@gmail.com');
    await page.locator('#guest-phone').fill('4155550199');
    await page.getByRole('checkbox').first().check();
    await page.getByTestId('group-deposit-consent').check();
    await check(3);

    await page.getByRole('button', { name: L.booking.continueToDeposit.replace('{{amount}}', '100') }).click();
    await expect(page.getByTestId('deposit-amount')).toBeVisible();
    await page.getByText(L.booking.policyDisclosure, { exact: true }).click();
    await expect(page.getByTestId('penalty-table')).toContainText(L.booking.penaltyTableRows[1].tier);
    await check(4);
  });
}

test('unknown URL shows the shared 404 page with booking and lookup links', async ({ page }) => {
  await page.goto('/no-such-page');
  const p = page.getByTestId('status-page');
  await expect(p).toHaveAttribute('data-kind', 'notFound');
  await expect(p).toContainText('404');
  await expect(p.getByRole('link')).toHaveCount(2);
});

/** Stubs Stripe.js; `confirms` is the JS source of the confirmPayment / confirmSetup members. Returns the `pk|clientSecret` log. */
async function stubStripeJs(page: Page, confirms: string) {
  const stripeCalls: string[] = [];
  await page.exposeFunction('recordStripe', (v: string) => stripeCalls.push(v));
  await page.route('https://js.stripe.com/v3/', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: `window.Stripe = (pk) => ({
        elements: ({ clientSecret }) => { window.recordStripe(pk + '|' + clientSecret); return { create: () => ({ mount: (el) => { el.innerHTML = '<input aria-label="Card number" />'; }, destroy: () => {} }) }; },
        ${confirms}
      });`,
    }),
  );
  return stripeCalls;
}

// Needs a build with VITE_STRIPE_PUBLISHABLE_KEY (CI sets a dummy one); Stripe.js itself is stubbed here.
test('Stripe is the enabled provider: no choice is shown, a card error is shown, the retry holds the card and confirms', async ({ page }) => {
  const rec = await mockBookingApi(page, { providers: ['stripe'] });
  const stripeCalls = await stubStripeJs(
    page,
    `confirmPayment: async () => (window.__stripeTries = (window.__stripeTries || 0) + 1) === 1
          ? { error: { message: 'Your card was declined.' } }
          : { paymentIntent: { id: 'pi_WBJ-GRP1', status: 'requires_capture' } },`,
  );
  await reachGroupStep3(page, '10');
  await expect(page.getByTestId('payment-provider-choice')).toHaveCount(0);
  await submitGroupStep3(page);
  expect(rec.providers).toEqual([null]);

  // Stripe's card form, never PayPal's SDK or the stub button.
  await expect(page.getByLabel('Card number')).toBeVisible();
  await expect(page.getByTestId('sandbox-paypal-authorize-btn')).toHaveCount(0);
  await expect(page.getByText(/29 days/)).toHaveCount(0); // no maximum hold period for Stripe either
  expect(stripeCalls).toEqual(['pk_test_e2e|pi_WBJ-GRP1_secret_x']);
  const pay = page.getByTestId('card-submit-btn');
  await expect(pay).toHaveAttribute('aria-disabled', 'true'); // until the penalty consent is checked
  await page.getByTestId('deposit-consent').check();
  await pay.click();
  await expect(page.getByTestId('stripe-card-error')).toHaveText('Your card was declined.');
  expect(rec.authorizeOrders).toEqual([]);
  await pay.click();
  await expect(page).toHaveURL(/\/confirmed\/WBJ-GRP1$/);
  expect(rec.authorizeOrders).toEqual(['pi_WBJ-GRP1']);
});

test('a crash in the payment area shows the payment fallback, keeps the page and the booking, and the retry recovers', async ({ page }) => {
  await mockBookingApi(page, { providers: ['stripe'] });
  const stripeCalls: string[] = [];
  await page.exposeFunction('recordStripe', (v: string) => stripeCalls.push(v));
  // Stripe.js throws on its first call (inside the script's onload), then works.
  await page.route('https://js.stripe.com/v3/', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: `window.Stripe = (pk) => {
        if (!window.__stripeCrashed) { window.__stripeCrashed = true; throw new Error('stripe boom'); }
        return { elements: ({ clientSecret }) => { window.recordStripe(pk + '|' + clientSecret); return { create: () => ({ mount: (el) => { el.innerHTML = '<input aria-label="Card number" />'; }, destroy: () => {} }) }; } };
      };`,
    }),
  );
  await reachGroupStep3(page, '10');
  await page.getByRole('checkbox').first().check();
  await page.getByTestId('group-deposit-consent').check();
  await page.getByRole('button', { name: 'Continue to Deposit Hold ($100 USD)' }).click();

  const fallback = page.getByTestId('payment-error-fallback');
  await expect(fallback).toContainText(en.errors.PAYMENT_PROVIDER_ERROR);
  await expect(page.getByTestId('status-page')).toHaveCount(0);
  await expect(page.getByTestId('locale-bar')).toBeVisible();

  await fallback.getByRole('button', { name: en.booking.paymentFormRetry }).click();
  await expect(page.getByLabel('Card number')).toBeVisible();
  await expect(fallback).toHaveCount(0);
  // Same pending booking (client secret) after the retry.
  expect(stripeCalls).toEqual(['pk_test_e2e|pi_WBJ-GRP1_secret_x']);
});

test('the all-branches map is hidden when it is switched off in the console', async ({ page }) => {
  await mockBookingApi(page, { allLocationsMap: false });
  await page.goto('/');
  await expect(page.getByTestId('branch-card-myeongdong-central')).toBeVisible();
  await expect(page.getByTestId('all-locations-map')).toHaveCount(0);
  await expect(page.getByTestId('all-locations-tab')).toHaveCount(0);
  await expect(page.locator('[data-testid^="branch-pin-"]')).toHaveCount(0);
});

test('below 2368px the all-branches map slides out from behind the right edge with its tab; from 2368px it shows inline at the card size', async ({ page, hasTouch }) => {
  const press = (l: Locator) => (hasTouch ? l.tap() : l.click());
  const noHorizontalScroll = () =>
    page.evaluate(() => document.scrollingElement!.scrollWidth <= window.innerWidth);
  await mockBookingApi(page);
  await page.setViewportSize({ width: 390, height: 780 });
  await page.goto('/?lang=en');
  const tab = page.getByTestId('all-locations-tab');
  const card = page.getByTestId('all-locations-card');
  await expect(tab).toBeInViewport({ ratio: 1 });
  await expect(tab).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByTestId('all-locations-map')).toBeHidden();
  // Closed: the card waits off-screen behind the right edge, out of focus order and the accessibility tree.
  await expect(card).not.toBeInViewport();
  await expect(card).toHaveAttribute('inert', '');
  await expect(card.getByTestId('all-locations-card-map')).toHaveCount(0);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await noHorizontalScroll()).toBe(true);
  // The tab must not sit over any card action button (the list keeps a tab-wide right padding).
  const tabBox = (await tab.boundingBox())!;
  for (const button of await page.locator('[data-testid^="branch-card-"] button').all()) {
    const box = (await button.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(tabBox.x);
  }

  await press(tab);
  await expect(tab).toHaveAttribute('aria-expanded', 'true');
  await expect(card).toBeInViewport({ ratio: 1 });
  await expect(card).not.toHaveAttribute('inert');
  await expect(card).toHaveAttribute('role', 'dialog');
  await expect(card).toBeFocused();
  await expect(card.getByTestId('all-locations-card-map')).toHaveAttribute('src', /google\.com\/maps\/d\/embed\?mid=.+hl=en/);
  // Open: the tab is the handle on the card's left; the card is flush with the right edge. No fade.
  await expect.poll(async () => (await card.boundingBox())!.x + (await card.boundingBox())!.width).toBeCloseTo(390, 0);
  const openTab = (await tab.boundingBox())!;
  const openCard = (await card.boundingBox())!;
  expect(openTab.x + openTab.width).toBeCloseTo(openCard.x, 0);
  expect(await card.evaluate((el) => getComputedStyle(el).opacity)).toBe('1');
  expect(await noHorizontalScroll()).toBe(true);
  await page.keyboard.press('Escape');
  await expect(card).not.toBeInViewport();
  await expect(card).toHaveAttribute('inert', '');
  await expect(tab).toHaveAttribute('aria-expanded', 'false');
  await expect(tab).toBeFocused();

  // Re-open keeps the same iframe (no reload); tapping the tab again or outside closes it.
  const frame = await card.getByTestId('all-locations-card-map').elementHandle();
  await press(tab);
  await expect(card).toBeInViewport({ ratio: 1 });
  expect(await frame!.evaluate((el) => el.isConnected)).toBe(true);
  await press(tab);
  await expect(card).not.toBeInViewport();
  await press(tab);
  await expect(card).toBeInViewport({ ratio: 1 });
  await (hasTouch ? page.touchscreen.tap(6, 700) : page.mouse.click(6, 700));
  await expect(card).not.toBeInViewport();

  // Landscape phone: the card height is capped to the viewport (85% from md up).
  await page.setViewportSize({ width: 844, height: 390 });
  await press(tab);
  await expect(card).toBeInViewport({ ratio: 1 });
  expect((await card.boundingBox())!.height).toBeLessThanOrEqual(390 * 0.85 + 1);
  await page.keyboard.press('Escape');

  // A typical PC still uses the tab; the open card is the md+ size (44rem x min(48rem, 85dvh)).
  await page.setViewportSize({ width: 1920, height: 1080 });
  await expect(tab).toBeVisible();
  await expect(page.getByTestId('all-locations-map')).toBeHidden();
  await press(tab);
  await expect(card).toBeInViewport({ ratio: 1 });
  const pcCard = (await card.boundingBox())!;
  expect(pcCard.width).toBeCloseTo(704, 0);
  expect(pcCard.height).toBeCloseTo(768, 0); // min(48rem, 85dvh)
  await page.keyboard.press('Escape');

  // Only where the right margin fits that card does the map sit inline, at the same size and fully on screen.
  await page.setViewportSize({ width: 2368, height: 1200 });
  await expect(tab).toBeHidden();
  const inline = page.getByTestId('all-locations-map');
  await expect(inline).toBeVisible();
  const block = (await inline.locator('xpath=../..').boundingBox())!;
  expect(block.width).toBeCloseTo(704, 0);
  expect(block.height).toBeCloseTo(768, 0);
  expect(block.x + block.width).toBeLessThanOrEqual(2368);
  expect(await noHorizontalScroll()).toBe(true);
});

test('Step 1 shows one list in the API (admin) order, walk-in branches in place', async ({ page }) => {
  // Walk-in branch first, as when the admin moves the main store to the top.
  await mockBookingApi(page, { branches: [...BRANCHES].reverse() });
  await page.goto('/?lang=en');
  const cards = page.locator('[data-testid^="branch-card-"]');
  await expect(cards).toHaveCount(2);
  expect(await cards.evaluateAll((els) => els.map((el) => el.getAttribute('data-testid')))).toEqual([
    'branch-card-myeongdong-main',
    'branch-card-myeongdong-central',
  ]);
  await expect(page.getByTestId('branch-pin-myeongdong-main')).toHaveText('1');
  await expect(page.getByTestId('branch-pin-myeongdong-central')).toHaveText('2');
  await expect(cards.first().getByRole('button', { name: 'Not Available' })).toBeDisabled();
  // New-branch badge: the ✨ emoji as text, not an icon.
  await expect(page.getByTestId('branch-card-myeongdong-central')).toContainText('✨Recently Opened');
  await expect(page.getByTestId('branch-card-myeongdong-main')).not.toContainText('Recently Opened');
  // Promo badge only where the branch has promo text.
  await expect(page.getByTestId('promo-badge-myeongdong-central')).toHaveText('🎁Promo');
  await expect(page.getByTestId('promo-badge-myeongdong-main')).toHaveCount(0);
});

test('one provider: no choice is shown and none is sent', async ({ page }) => {
  const rec = await mockBookingApi(page, { providers: ['stripe'] });
  await reachGroupStep3(page, '10');
  await expect(page.getByTestId('group-deposit-consent')).toBeVisible();
  await expect(page.getByTestId('payment-provider-choice')).toHaveCount(0);
  await submitGroupStep3(page);
  expect(rec.providers).toEqual([null]);
});

const kstDateTimeEn = (iso: string) =>
  `${new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Seoul', year: 'numeric', month: 'short', day: 'numeric' }).format(new Date(iso))} 12:00 PM`;
// 12:00 KST, 3 days before the visit that reachGroupStep3 books (5 days ahead).
const holdAtIso = () => `${kstYmd(2)}T03:00:00.000Z`;

test('Stripe save-only: Step 4 says nothing is held today, the card is saved (SetupIntent) and Step 5 shows the scheduled hold', async ({ page }) => {
  const holdAt = holdAtIso();
  const rec = await mockBookingApi(page, { providers: ['stripe'], stripeHoldAt: holdAt });
  const stripeCalls = await stubStripeJs(
    page,
    `confirmPayment: async () => ({ error: { message: 'confirmPayment must not be used for a SetupIntent' } }),
        confirmSetup: async () => ({ setupIntent: { id: 'seti_WBJ-GRP1', status: 'succeeded' } }),`,
  );
  await reachGroupStep3(page, '10');
  await submitGroupStep3(page);

  // Save-card wording everywhere: nothing on this step says a hold is placed now.
  await expect(page.getByRole('heading', { name: 'Deposit', exact: true })).toBeVisible();
  await expect(page.getByTestId('deposit-amount')).toHaveText('Save your card for the $100 USD deposit');
  await expect(page.getByTestId('deposit-timer')).toHaveAttribute('aria-label', 'Time remaining to save your card');
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByTestId('leave-deposit-modal').getByRole('button', { name: 'Stay and Save Card' }).click();

  const notice = page.getByTestId('card-saved-notice');
  await expect(notice).toContainText('Nothing is held on your card today.');
  await expect(notice).toContainText(`A temporary hold of $100 USD will be placed on your card on ${kstDateTimeEn(holdAt)}`);
  await expect(notice).toContainText('only charged if the cancellation policy applies');
  expect(stripeCalls).toEqual(['pk_test_e2e|seti_WBJ-GRP1_secret_x']);
  // Guests never see the provider's name.
  expect(await page.locator('body').innerText()).not.toMatch(/stripe/i);

  const pay = page.getByTestId('card-submit-btn');
  await expect(pay).toHaveText('Save Card');
  await page.getByTestId('deposit-consent').check();
  await pay.click();
  await expect(page).toHaveURL(/\/confirmed\/WBJ-GRP1$/);
  const card = page.getByTestId('confirmed-deposit-card');
  await expect(card).toContainText(`Card Saved — $100 USD hold on ${kstDateTimeEn(holdAt)}`);
  await expect(card).toContainText('Nothing is held on your card yet.');
  await expect(card).not.toContainText('Card Hold Active');
  expect(rec.authorizeOrders).toEqual(['seti_WBJ-GRP1']);
});

test('manage: CARD_SAVED shows the scheduled hold amount and date, and no active hold', async ({ page }) => {
  const holdAt = holdAtIso();
  await mockBookingApi(page, {
    initial: { pax: 12, reservedDate: kstYmd(5) },
    deposit: { depositStatus: 'CARD_SAVED', depositAmountUsd: 100, depositHoldAt: holdAt, depositHoldAmountUsd: 100 },
  });
  await page.goto('/r/tok-v1?lang=en');
  await expect(page.getByTestId('deposit-status')).toHaveText('Card Saved');
  await expect(page.getByTestId('deposit-scheduled')).toHaveText('$100 USD');
  await expect(page.getByTestId('deposit-hold-at')).toHaveText(kstDateTimeEn(holdAt));
  await expect(page.getByTestId('deposit-section')).toContainText('Nothing is held on your card yet.');
  await expect(page.getByTestId('deposit-total')).toHaveCount(0);
  // A pax increase is applied without a new checkout, so no "new hold" pre-notice.
  await page.getByRole('button', { name: 'Modify Reservation' }).click();
  await page.locator('#mod-pax').fill('22');
  await expect(page.getByTestId('pax-reauth-notice')).toHaveCount(0);
});

test('manage: AUTH_FAILED shows the alert; the button sends only the version and opens the payment step (DEPOSIT_RETRY)', async ({ page }) => {
  const rec = await mockBookingApi(page, {
    providers: ['stripe'],
    initial: { pax: 12, reservedDate: kstYmd(3) },
    deposit: { depositStatus: 'AUTH_FAILED', depositAmountUsd: 100, depositHoldAt: null, depositHoldAmountUsd: null, depositRetryDeadline: '2026-12-19T15:00:00.000Z' },
    patchReauth: 'DEPOSIT_RETRY',
  });
  await stubStripeJs(page, `confirmPayment: async () => ({ paymentIntent: { id: 'pi_RE1', status: 'requires_capture' } }),`);
  await page.goto('/r/tok-v1?lang=en');
  await expect(page.getByTestId('deposit-status')).toHaveText('Hold Failed');
  const alert = page.getByTestId('deposit-auth-failed');
  await expect(alert).toContainText('by Dec 19, 2026 11:59 PM (Korea time)');
  await expect(alert).toContainText('We could not place the deposit hold on your saved card.');
  await alert.getByRole('button', { name: 'Enter Card Details Again' }).click();

  const modal = page.getByTestId('additional-deposit-modal');
  await expect(modal.getByRole('heading', { name: 'Place Deposit Hold', exact: true })).toBeVisible();
  await expect(modal.getByTestId('reauth-retry-notice')).toContainText('Enter your card details again to place the $100 USD hold.');
  // Nothing was held before: no "current -> new" comparison.
  await expect(modal.getByTestId('reauth-summary')).toHaveCount(0);
  expect(rec.patchBodies).toEqual([{ version: 1 }]);

  // Closing says the hold is still missing (not "your deposit hold is unchanged"); the alert stays for another try.
  await modal.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByTestId('action-banner')).toHaveText(
    'The deposit hold was not completed. Your reservation is unchanged, but the deposit hold is still missing. Please enter your card details again.',
  );
  await alert.getByRole('button', { name: 'Enter Card Details Again' }).click();
  await expect(modal.getByLabel('Card number')).toBeVisible();
  await modal.getByTestId('deposit-consent').check();
  await modal.getByRole('button', { name: 'Place Deposit Hold ($100 USD)' }).click();

  await expect(modal).toHaveCount(0);
  await expect(page.getByTestId('deposit-status')).toHaveText('Hold Active');
  await expect(page.getByTestId('deposit-total')).toHaveText('$100 USD');
  await expect(page.getByTestId('two-holds-notice')).toHaveCount(0);
  expect(rec.reauthOrders).toEqual(['pi_RE1']);
});

test('manage: DEPOSIT_PENDING shows the deposit-pending alert and opens the payment step (DEPOSIT_RETRY)', async ({ page }) => {
  const rec = await mockBookingApi(page, {
    providers: ['stripe'],
    initial: { pax: 12, reservedDate: kstYmd(20) },
    deposit: { depositStatus: 'DEPOSIT_PENDING', depositAmountUsd: 100, depositHoldAt: null, depositHoldAmountUsd: null, depositRetryDeadline: '2026-12-19T15:00:00.000Z' },
    patchReauth: 'DEPOSIT_RETRY',
  });
  await page.goto('/r/tok-v1?lang=en');
  await expect(page.getByTestId('deposit-status')).toHaveText('Deposit Due');
  const alert = page.getByTestId('deposit-pending');
  await expect(alert).toContainText('Thank you for your reservation. The deposit for this reservation has not been paid yet.');
  await expect(alert).toContainText('by Dec 19, 2026 11:59 PM (Korea time)');
  await expect(page.getByTestId('deposit-auth-failed')).toHaveCount(0);
  await alert.getByRole('button', { name: 'Pay Deposit' }).click();
  const modal = page.getByTestId('additional-deposit-modal');
  await expect(modal.getByTestId('reauth-retry-notice')).toHaveText('This places a hold of $100 USD on your card for the deposit of your reservation. This is a hold, not a charge.');
  expect(rec.patchBodies).toEqual([{ version: 1 }]);
});

test('manage: DEPOSIT_PENDING with a staff pax request (6 -> 10): only the new amount is offered; unpaid cancels the reservation', async ({ page }) => {
  const expiresAt = '2026-12-19T15:00:00.000Z';
  const rec = await mockBookingApi(page, {
    initial: { pax: 6, reservedDate: kstYmd(20) },
    deposit: {
      depositStatus: 'DEPOSIT_PENDING', depositAmountUsd: 50, depositHoldAt: null, depositHoldAmountUsd: null, depositRetryDeadline: expiresAt,
      staffPaxRequest: { pax: 10, newDepositAmountUsd: 100, expiresAt, cancelsIfUnpaid: true },
    },
    patchReauth: 'DEPOSIT_RETRY',
  });
  await page.goto('/r/tok-v1?lang=en');
  const alert = page.getByTestId('staff-pax-request');
  await expect(alert).toContainText('The restaurant has asked to change your party size to 10 guests. The deposit for the new party size is $100 USD');
  await expect(alert).toContainText('If it is not paid by then, your reservation will be cancelled automatically, free of charge.');
  await expect(page.getByTestId('deposit-pending')).toHaveCount(0); // no old-amount payment while the request is open
  await expect(page.getByTestId('deposit-retry-btn')).toHaveCount(0);
  await alert.getByRole('button', { name: 'Pay Deposit' }).click();
  await expect(page.getByTestId('additional-deposit-modal')).toBeVisible();
  expect(rec.patchBodies).toEqual([{ version: 1, pax: 10 }]);
});

test('manage: unpaid deposit the deadline does not cancel (imported, never mailed): the staff request alert has no auto-cancel line', async ({ page }) => {
  const expiresAt = '2026-12-19T15:00:00.000Z';
  await mockBookingApi(page, {
    initial: { pax: 6, reservedDate: kstYmd(20) },
    deposit: {
      depositStatus: 'DEPOSIT_PENDING', depositAmountUsd: 50, depositHoldAt: null, depositHoldAmountUsd: null, depositRetryDeadline: expiresAt,
      staffPaxRequest: { pax: 10, newDepositAmountUsd: 100, expiresAt, cancelsIfUnpaid: false },
    },
  });
  await page.goto('/r/tok-v1?lang=en');
  const alert = page.getByTestId('staff-pax-request');
  await expect(alert).toContainText('your reservation stays as it is for 6 guests.');
  await expect(alert).not.toContainText('cancelled automatically');
});

test('manage: DEPOSIT_PENDING past the online deadline asks the guest to contact the restaurant', async ({ page }) => {
  await mockBookingApi(page, {
    initial: { pax: 12 },
    deposit: { depositStatus: 'DEPOSIT_PENDING', depositAmountUsd: 100, depositRetryDeadline: null },
  });
  await page.goto('/r/tok-v1?lang=ko');
  await expect(page.getByTestId('deposit-pending-contact')).toContainText('예약해 주셔서 감사합니다. 이 예약의 예약금 결제가 아직 완료되지 않았습니다.');
  await expect(page.getByTestId('deposit-pending')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '예약금 결제하기' })).toHaveCount(0);
});

const TOO_LATE_EN = 'Party-size changes that raise the deposit are only possible until 2 hours before your visit. Please contact the restaurant.';

// The visit is 18:00 KST; the device clock is 16:30 KST, so it is 1.5 hours away.
// By default the deposit of the party's tier is held; pass `na` for a booking with no deposit (e.g. 5-8 made before the tier).
async function openModifyWithin2h(page: Page, pax: number, na = false, depositTiers = DEFAULT_DEPOSIT_TIERS) {
  await page.clock.setFixedTime(new Date('2026-12-26T16:30:00+09:00'));
  const held = calcDepositUsd(pax, depositTiers);
  await mockBookingApi(page, {
    depositTiers,
    initial: { pax, reservedDate: '2026-12-26', slotTime: '18:00' },
    deposit: na || held === 0 ? {} : { depositStatus: 'AUTHORIZED', totalAuthorizedAmountUsd: held, depositAmountUsd: held },
  });
  await page.goto('/r/tok-v1?lang=en');
  await page.getByRole('button', { name: 'Modify Reservation' }).click();
  return page.locator('#mod-pax');
}

test('manage: within 2 hours of the visit 8 -> 9 is blocked (DEPOSIT_REQUEST_TOO_LATE)', async ({ page }) => {
  const pax = await openModifyWithin2h(page, 8);
  await expect(pax).toHaveAttribute('max', '8');
  await pax.fill('9');
  await expect(pax).toHaveValue('8');
  await expect(page.getByTestId('pax-deposit-too-late')).toHaveText(TOO_LATE_EN);
  await pax.fill('5');
  await expect(pax).toHaveValue('5');
});

test('manage: within 2 hours of the visit 19 -> 20 (higher deposit tier) is blocked', async ({ page }) => {
  const pax = await openModifyWithin2h(page, 19);
  await expect(pax).toHaveAttribute('max', '19');
  await pax.fill('20');
  await expect(pax).toHaveValue('19');
  await expect(page.getByTestId('pax-deposit-too-late')).toHaveText(TOO_LATE_EN);
});

test('manage: within 2 hours an unpaid deposit compares with the stored owed amount, not the current tier', async ({ page }) => {
  // 12 guests owing $60 (lowered under an older table): 13 ($100 tier) would raise it, so 12 is the cap.
  await page.clock.setFixedTime(new Date('2026-12-26T16:30:00+09:00'));
  await mockBookingApi(page, {
    initial: { pax: 12, reservedDate: '2026-12-26', slotTime: '18:00' },
    deposit: { depositStatus: 'DEPOSIT_PENDING', depositAmountUsd: 60, depositRetryDeadline: null },
  });
  await page.goto('/r/tok-v1?lang=en');
  await page.getByRole('button', { name: 'Modify Reservation' }).click();
  await expect(page.locator('#mod-pax')).toHaveAttribute('max', '12');
});

test('manage: within 2 hours of the visit 9 -> 11 (same deposit) is allowed', async ({ page }) => {
  const pax = await openModifyWithin2h(page, 9);
  await expect(pax).toHaveAttribute('max', '19');
  await pax.fill('11');
  await expect(pax).toHaveValue('11');
  await expect(page.getByTestId('pax-deposit-too-late')).toBeVisible(); // 20+ is still capped, so the reason shows
  await expect(page.getByRole('button', { name: 'Save' })).toBeEnabled();
});

test('manage: within 2 hours a 6-guest booking without a deposit (made before the tier) cannot go to 7 but can go down', async ({ page }) => {
  const pax = await openModifyWithin2h(page, 6, true);
  await expect(pax).toHaveAttribute('max', '6'); // 7 now needs $50 against $0 owed
  await pax.fill('7');
  await expect(pax).toHaveValue('6');
  await expect(page.getByTestId('pax-deposit-too-late')).toHaveText(TOO_LATE_EN);
  await pax.fill('5'); // a decrease never needs a deposit, even into the $50 tier
  await expect(pax).toHaveValue('5');
  await expect(page.getByRole('button', { name: 'Save' })).toBeEnabled();
  await pax.fill('4');
  await expect(page.getByRole('button', { name: 'Save' })).toBeEnabled();
});

test('manage: within 2 hours tiers ending at 19 block 7–19 but leave 20+ (no tier) open', async ({ page }) => {
  const pax = await openModifyWithin2h(page, 6, true, DEFAULT_DEPOSIT_TIERS.slice(0, 2));
  await pax.fill('7');
  await expect(page.getByTestId('pax-deposit-too-late')).toHaveText(TOO_LATE_EN);
  await expect(page.getByRole('button', { name: 'Save' })).toBeDisabled();
  await pax.fill('25');
  await expect(pax).toHaveValue('25');
  await expect(page.getByTestId('pax-deposit-too-late')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Save' })).toBeEnabled();
});

test('manage: within 2 hours a 6-guest booking with its $50 deposit held can go to 7 (same deposit)', async ({ page }) => {
  const pax = await openModifyWithin2h(page, 6);
  await expect(pax).toHaveAttribute('max', '8');
  await pax.fill('7');
  await expect(pax).toHaveValue('7');
  await expect(page.getByRole('button', { name: 'Save' })).toBeEnabled();
});

test('manage: the promotion the guest booked with shows in English under the card, only when set', async ({ page }) => {
  await mockBookingApi(page, { manageOverrides: { promoText: 'Free Grilling Cheese on BBQ meat orders' } });
  await page.goto('/r/tok-v1?lang=ko');
  await expect(page.getByTestId('manage-promo')).toHaveText('Free Grilling Cheese on BBQ meat orders');
  await expect(page.getByTestId('manage-promo-badge')).toHaveText('🎁프로모션');
});

test('manage: no promotion line without one', async ({ page }) => {
  await mockBookingApi(page);
  await page.goto('/r/tok-v1');
  await expect(page.getByTestId('manage-code')).toBeVisible();
  await expect(page.getByTestId('manage-promo')).toHaveCount(0);
  await expect(page.getByTestId('manage-promo-badge')).toHaveCount(0);
});

test('manage: AUTH_FAILED after the modify cutoff shows no retry action', async ({ page }) => {
  await mockBookingApi(page, {
    initial: { pax: 12 },
    deposit: { depositStatus: 'AUTH_FAILED', depositAmountUsd: 100 },
    manageOverrides: { canModify: false },
  });
  await page.goto('/r/tok-v1?lang=en');
  await expect(page.getByTestId('deposit-status')).toHaveText('Hold Failed');
  await expect(page.getByTestId('deposit-auth-failed')).toHaveCount(0);
});

test('Stripe: the hold is placed but confirming fails -> clear message and "Check again" confirms the same intent', async ({ page }) => {
  const rec = await mockBookingApi(page, { providers: ['stripe'], authorizeErrors: ['INTERNAL_ERROR'] });
  await stubStripeJs(page, `confirmPayment: async () => ({ paymentIntent: { id: 'pi_WBJ-GRP1', status: 'requires_capture' } }),`);
  await reachGroupStep3(page, '10');
  await submitGroupStep3(page);
  await page.getByTestId('deposit-consent').check();
  await page.getByTestId('card-submit-btn').click();

  const failed = page.getByTestId('held-confirm-failed');
  await expect(failed).toContainText("Your card was accepted, but we couldn't finish confirming your reservation.");
  await expect(failed).toContainText('check your inbox for a confirmation email');
  // No second card entry: the card form (and its stuck spinner) is gone.
  await expect(page.getByTestId('card-submit-btn')).toBeHidden();
  await failed.getByRole('button', { name: 'Check again' }).click();
  await expect(page).toHaveURL(/\/confirmed\/WBJ-GRP1$/);
  expect(rec.authorizeOrders).toEqual(['pi_WBJ-GRP1', 'pi_WBJ-GRP1']);
});

test('Stripe: after the hold is placed, leaving the page (pagehide) never releases it', async ({ page }) => {
  await page.addInitScript(() => {
    const orig = window.fetch;
    window.fetch = (input, init) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.endsWith('/release')) localStorage.setItem('e2e_release', url);
      return orig(input, init);
    };
  });
  const rec = await mockBookingApi(page, { providers: ['stripe'], authorizeErrors: ['INTERNAL_ERROR'] });
  await stubStripeJs(page, `confirmPayment: async () => ({ paymentIntent: { id: 'pi_WBJ-GRP1', status: 'requires_capture' } }),`);
  await reachGroupStep3(page, '10');
  await submitGroupStep3(page);
  await page.getByTestId('deposit-consent').check();
  await page.getByTestId('card-submit-btn').click();
  await expect(page.getByTestId('held-confirm-failed')).toBeVisible();
  await page.reload();
  expect(await page.evaluate(() => localStorage.getItem('e2e_release'))).toBeNull();
  expect(rec.releases).toEqual([]);
});
