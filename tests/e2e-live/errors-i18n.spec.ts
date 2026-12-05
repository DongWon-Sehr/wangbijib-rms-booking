import {
  api,
  apiReserve,
  bookSmall,
  chooseStep2,
  expect,
  fillGuest,
  guest,
  kstNowHm,
  kstYmd,
  lookup,
  pickSlot,
  session,
  test,
} from './fixtures';

const slug = 'myeongdong-yukho';

test('slot taken while the guest fills Step 3 -> back to Step 2 with SLOT_FULL; slot now disabled', async ({ page }) => {
  const g = guest('race');
  const { date, slot } = await pickSlot(slug, 2, [14, 15, 16, 17]);
  await page.goto(`/?store=${slug}&lang=en`);
  await chooseStep2(page, 2, date, slot);
  await page.getByRole('button', { name: 'Continue' }).click();
  await fillGuest(page, g);
  await page.getByRole('checkbox').check();

  const other = await apiReserve(slug, date, slot, 2);
  expect(other.status, JSON.stringify(other.json)).toBe(201);

  await page.getByRole('button', { name: 'Confirm Reservation' }).click();
  await expect(page.getByText('That time slot is no longer available')).toBeVisible();
  await expect(page.locator('#pax-input')).toBeVisible();
  await page.getByRole('tab').nth(slot < '17:00' ? 0 : 1).click();
  await expect(page.getByTestId(`slot-${slot}`)).toBeDisabled();
});

test('active reservation exists (ko): conflict dialog, ESC closes it, find-reservation link', async ({ page }) => {
  const g = guest('dup');
  const a = await pickSlot(slug, 2, [18, 19, 20]);
  expect((await apiReserve(slug, a.date, a.slot, 2, g)).status).toBe(201);

  const b = await pickSlot(slug, 2, [10, 11, 12, 13], [a.slot]);
  await page.goto(`/?store=${slug}&lang=ko`);
  await chooseStep2(page, 2, b.date, b.slot);
  await page.getByRole('button', { name: '다음' }).click();
  await fillGuest(page, g, 'ko');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: '예약 확정하기' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('방문 예정인 예약이 이미 있습니다');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);

  await page.getByRole('button', { name: '예약 확정하기' }).click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole('link').first().click();
  await expect(page).toHaveURL(/\/manage\/find/);
});

test('booking cutoff: slots within 6h today are closed in the UI and rejected by the API', async ({ page }) => {
  const today = kstYmd(0);
  const s = await session();
  const avail = await api('GET', `/public/branches/${slug}/availability?date=${today}&pax=2`, undefined, {
    'X-Booking-Session': s,
  });
  const now = kstNowHm();
  const inside = (avail.json.data.slots as { slotTime: string; status: string }[]).find(
    (x) => x.slotTime > now && x.slotTime < `${String(Number(now.slice(0, 2)) + 6).padStart(2, '0')}${now.slice(2)}`,
  );
  test.skip(!inside, `no slot between now (${now} KST) and +6h today`);
  expect(inside!.status).toBe('CLOSED');

  const r = await apiReserve(slug, today, inside!.slotTime, 2);
  expect(r.status).toBe(409);
  expect(r.json.error.code).toBe('CUTOFF_EXCEEDED');

  await page.goto(`/?store=${slug}&lang=en`);
  await page.getByTestId(`date-opt-${today}`).click();
  await page.getByRole('tab').nth(inside!.slotTime < '17:00' ? 0 : 1).click();
  await expect(page.getByTestId(`slot-${inside!.slotTime}`)).toBeDisabled();
});

test('invalid manage token shows the invalid-link screen with Find My Reservation', async ({ page }) => {
  await page.goto('/r/00000000-0000-4000-8000-000000000000.1.invalidsignature?lang=en');
  await expect(page.getByTestId('manage-invalid-link')).toBeVisible();
  await page.getByRole('link', { name: 'Find My Reservation' }).last().click();
  await expect(page).toHaveURL(/\/manage\/find/);
});

test('lookup: wrong details give a neutral error; the 6th attempt for one code is rate limited (429)', async ({
  page,
}) => {
  const { date, slot } = await pickSlot(slug, 2, [6, 7, 8, 9]);
  const g = guest('rl');
  const created = await apiReserve(slug, date, slot, 2, g);
  const code = created.json.data.reservationCode as string;

  await page.goto('/manage/find?lang=en');
  await page.getByLabel(/Reservation Code/i).fill(code);
  for (let i = 1; i <= 5; i++) {
    await page.getByLabel(/Email Address/i).fill(`wrong${i}@example.com`);
    await page.getByRole('button', { name: 'Find Reservation' }).click();
    await expect(page.getByRole('alert')).toContainText('No reservation matched');
  }
  await page.getByLabel(/Email Address/i).fill(g.email);
  await page.getByRole('button', { name: 'Find Reservation' }).click();
  await expect(page.getByRole('alert')).toContainText('Too many requests');
  await expect(page).toHaveURL(/\/manage\/find/);
});

test('ko/en switch and ESC on manage modals (email edit, cancel)', async ({ page }) => {
  await page.goto('/?lang=en');
  await expect(page.getByText('Select a Branch').first()).toBeVisible();
  await page.getByRole('combobox', { name: 'Language' }).click();
  await page.getByRole('option', { name: '한국어' }).click();
  await expect(page.getByText('지점 선택').first()).toBeVisible();
  await expect(page.getByText('Select a Branch')).toHaveCount(0);
  await page.getByRole('combobox', { name: '언어' }).click();
  await page.getByRole('option', { name: 'English' }).click();
  await expect(page.getByText('Select a Branch').first()).toBeVisible();

  const g = guest('esc');
  const { date, slot } = await pickSlot(slug, 3, [3, 4, 5]);
  const code = await bookSmall(page, slug, g, 3, date, slot);
  await lookup(page, code, g.email);

  const opener = page.getByRole('button', { name: 'Edit Email Address' });
  await opener.click();
  await expect(page.getByRole('dialog', { name: 'Edit Email Address' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(opener).toBeFocused();

  await page.getByRole('button', { name: 'Cancel Reservation' }).click();
  await expect(page.getByRole('dialog', { name: 'Cancel Reservation?' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByTestId('manage-status')).toHaveText('Confirmed');

  // Manage page in Korean.
  await page.goto(`${new URL(page.url()).pathname}?lang=ko`);
  await expect(page.getByRole('button', { name: '예약 변경' })).toBeEnabled();
  await expect(page.getByRole('button', { name: '예약 취소' })).toBeEnabled();
});
