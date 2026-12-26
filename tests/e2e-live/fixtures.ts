import { test as base, expect, type Page } from '@playwright/test';

// Real-stack suite: no response mocking. The only route is a passthrough that adds X-Forwarded-For so
// each browser context gets its own rate-limit bucket (the API must run with TRUST_PROXY=true locally).
// No @types/node in this repo (same trick as playwright.config.ts).
const env: Record<string, string | undefined> =
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};
const randomInt = (min: number, max: number) => min + Math.floor(Math.random() * (max - min));
export const API = env.LIVE_API_URL ?? 'http://localhost:3000';
export const BOOKING_ORIGIN = env.LIVE_BOOKING_URL ?? 'http://localhost:5174';
// Branches reserved for this suite; the console live suite mutates the others.
export const BRANCHES = ['myeongdong-central', 'hansik-central', 'myeongdong-yukho'] as const;

const RUN = Date.now().toString(36);
let seq = 0;
export const fakeIp = () => `10.${randomInt(1, 255)}.${randomInt(1, 255)}.${randomInt(1, 255)}`;

export function guest(tag = 'g') {
  const n = `${tag}${++seq}${randomInt(1000, 9999)}`;
  return {
    name: 'Qa Live Tester',
    email: `qa+${RUN}-${n}@example.com`,
    // US number with a random 7-digit subscriber part (exchange starts 2-9); UI default dial code is +1.
    local: `415${randomInt(2, 10)}${String(randomInt(0, 1_000_000)).padStart(6, '0')}`,
    get phone() {
      return `+1${this.local}`;
    },
  };
}
export type Guest = ReturnType<typeof guest>;

export function kstYmd(offsetDays = 0): string {
  const kst = new Date(Date.now() + 9 * 3_600_000 + offsetDays * 86_400_000);
  return kst.toISOString().slice(0, 10);
}
export const kstNowHm = () => new Date(Date.now() + 9 * 3_600_000).toISOString().slice(11, 16);

/** Node-side API client (own fake IP per call) used to read availability and to set up preconditions. */
export async function api<T = any>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
  const res = await fetch(`${API}/api/v1${path}`, {
    method,
    headers: {
      Origin: BOOKING_ORIGIN,
      'Content-Type': 'application/json',
      'X-Forwarded-For': headers['X-Forwarded-For'] ?? fakeIp(),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, json: (await res.json().catch(() => null)) as T };
}

export async function session(ip = fakeIp()) {
  const r = await api('POST', '/public/booking-session', { turnstileToken: 'local-turnstile-token-live' }, { 'X-Forwarded-For': ip });
  expect(r.status).toBe(200);
  return r.json.data.bookingSessionToken as string;
}

export async function availableSlots(slug: string, date: string, pax: number): Promise<string[]> {
  const ip = fakeIp();
  const s = await session(ip);
  const r = await api('GET', `/public/branches/${slug}/availability?date=${date}&pax=${pax}`, undefined, {
    'X-Booking-Session': s,
    'X-Forwarded-For': ip,
  });
  expect(r.status, JSON.stringify(r.json)).toBe(200);
  return (r.json.data.slots as { slotTime: string; status: string }[])
    .filter((x) => x.status === 'AVAILABLE')
    .map((x) => x.slotTime);
}

/** A random free slot on the first date (from `offsets`, tried in random order) that has one. */
export async function pickSlot(slug: string, pax: number, offsets: number[], exclude: string[] = []) {
  const order = [...offsets].sort(() => Math.random() - 0.5);
  for (const off of order) {
    const date = kstYmd(off);
    const slots = (await availableSlots(slug, date, pax)).filter((s) => !exclude.includes(s));
    if (slots.length) return { date, slot: slots[randomInt(0, slots.length)]! };
  }
  throw new Error(`no free slot at ${slug} for offsets ${offsets}`);
}

/** Creates a reservation directly through the public API (precondition setup, e.g. filling a slot). */
export async function apiReserve(slug: string, date: string, slot: string, pax: number, g = guest('api')) {
  const ip = fakeIp();
  const s = await session(ip);
  return api(
    'POST',
    '/public/reservations',
    {
      branchSlug: slug,
      reservedDate: date,
      slotTime: slot,
      pax,
      guestName: g.name,
      guestEmail: g.email,
      guestPhone: g.phone,
      policyAgreed: true,
      policyVersion: '2026-12-v3',
      turnstileToken: 'local-turnstile-token-live',
    },
    { 'X-Booking-Session': s, 'X-Forwarded-For': ip, 'Idempotency-Key': crypto.randomUUID() },
  );
}

export const test = base.extend<{ clientIp: string }>({
  clientIp: async ({}, use) => use(fakeIp()),
  context: async ({ context, clientIp }, use) => {
    await context.route(`${API}/**`, (route) =>
      route.continue({ headers: { ...route.request().headers(), 'x-forwarded-for': clientIp } }),
    );
    await use(context);
  },
});
export { expect };

/** Opens a fresh browser context with its own fake IP (e.g. a link opened on another device). */
export async function freshPage(browser: import('@playwright/test').Browser, contextOptions = {}) {
  const ctx = await browser.newContext(contextOptions);
  const ip = fakeIp();
  await ctx.route(`${API}/**`, (route) =>
    route.continue({ headers: { ...route.request().headers(), 'x-forwarded-for': ip } }),
  );
  return { ctx, page: await ctx.newPage() };
}

/** Step 2 on /?store=<slug>: set pax, date, slot (tab index 0 = lunch < 17:00, 1 = dinner). */
export async function chooseStep2(page: Page, pax: number, date: string, slot: string) {
  await page.locator('#pax-input').fill(String(pax));
  await page.getByTestId(`date-opt-${date}`).click();
  await page.getByRole('tab').nth(slot < '17:00' ? 0 : 1).click();
  await page.getByTestId(`slot-${slot}`).click();
}

export async function fillGuest(page: Page, g: Guest, lang: 'en' | 'ko' = 'en') {
  await page.getByLabel(lang === 'en' ? /Full Name/i : /성명/).fill(g.name);
  await page.getByLabel(lang === 'en' ? /Email Address/i : /이메일 주소/).fill(g.email);
  await page.getByLabel(lang === 'en' ? /Mobile Phone/i : /휴대폰/).fill(g.local);
}

/** Books a party below the deposit tier through the UI (en) and returns the reservation code. */
export async function bookSmall(page: Page, slug: string, g: Guest, pax: number, date: string, slot: string) {
  await page.goto(`/?store=${slug}&lang=en`);
  await chooseStep2(page, pax, date, slot);
  await page.getByRole('button', { name: 'Continue' }).click();
  await fillGuest(page, g);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Confirm Reservation' }).click();
  await expect(page.getByTestId('confirmed-code')).toHaveText(/^WBJ-[A-Z0-9]{6}$/);
  return (await page.getByTestId('confirmed-code').innerText()).trim();
}

/** Books a deposit party through the UI with the stub PayPal button and returns the reservation code. */
export async function bookGroup(page: Page, slug: string, g: Guest, pax: number, date: string, slot: string) {
  await page.goto(`/?store=${slug}&lang=en`);
  await chooseStep2(page, pax, date, slot);
  await page.getByRole('button', { name: 'Continue' }).click();
  await fillGuest(page, g);
  await page.getByRole('checkbox').first().check();
  await page.getByTestId('group-deposit-consent').check();
  await page.getByRole('button', { name: /Continue to Deposit Hold/ }).click();
  await page.getByTestId('deposit-consent').check();
  await page.getByTestId('sandbox-paypal-authorize-btn').click();
  await expect(page.getByTestId('confirmed-deposit-card')).toContainText('Card Hold Active');
  return (await page.getByTestId('confirmed-code').innerText()).trim();
}

/** /manage/find lookup by code + email; returns the /r/:token URL path. */
export async function lookup(page: Page, code: string, email: string) {
  await page.goto('/manage/find?lang=en');
  await page.getByLabel(/Reservation Code/i).fill(code);
  await page.getByLabel(/Email Address/i).fill(email);
  await page.getByRole('button', { name: 'Find Reservation' }).click();
  await expect(page).toHaveURL(/\/r\/[^/?]+/);
  await expect(page.getByTestId('manage-code')).toHaveText(code);
  return new URL(page.url()).pathname;
}
