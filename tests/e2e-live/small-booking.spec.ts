import { availableSlots, bookSmall, expect, freshPage, guest, lookup, pickSlot, test } from './fixtures';

test('branch list: online cards selectable, walk-in-only card disabled', async ({ page }) => {
  await page.goto('/?lang=en');
  await expect(page.getByTestId('branch-card-myeongdong-main').getByRole('button', { name: 'Not Available' })).toBeDisabled();
  for (const slug of ['myeongdong-central', 'hansik-central', 'myeongdong-yukho']) {
    await expect(page.getByTestId(`branch-card-${slug}`).getByRole('button', { name: 'Select Branch' })).toBeEnabled();
  }
  await page.getByTestId('branch-card-hansik-central').getByRole('button', { name: 'Select Branch' }).click();
  await expect(page.locator('#pax-input')).toBeVisible();
  await expect(page.getByRole('tab')).toHaveCount(2);
});

test('<=8: book -> confirmation -> find -> /r/:token fresh context -> modify -> email change -> cancel', async ({
  page,
  browser,
}) => {
  const slug = 'myeongdong-central';
  const g = guest('small');
  const first = await pickSlot(slug, 2, [3, 4, 5, 6, 7, 8]);
  const code = await bookSmall(page, slug, g, 2, first.date, first.slot);

  await page.getByRole('link', { name: 'View My Reservation' }).click();
  const path = await lookup(page, code, g.email);
  await expect(page.getByTestId('manage-datetime')).toContainText(first.date);
  await expect(page.getByTestId('manage-datetime')).toContainText(first.slot);

  // Same link opened on another device: fresh context, no stored session.
  const { ctx, page: other } = await freshPage(browser);
  await other.goto(`${path}?lang=en`);
  await expect(other.getByTestId('manage-code')).toHaveText(code);

  // Modify date + slot + pax + notes.
  const next = await pickSlot(slug, 4, [9, 10, 11, 12, 13]);
  await other.getByRole('button', { name: 'Modify Reservation' }).click();
  await other.locator('#mod-date').fill(next.date);
  await other.locator('#mod-pax').fill('4');
  await expect(other.locator(`#mod-slot option[value="${next.slot}"]`)).toBeEnabled();
  await other.locator('#mod-slot').selectOption(next.slot);
  await other.locator('#mod-notes').fill('QA live: high chair please');
  await other.getByRole('button', { name: 'Save' }).click();
  await other.getByTestId('change-confirm-modal').getByRole('button', { name: 'Change' }).click();
  await expect(other.getByRole('status').first()).toContainText('Your reservation has been updated');
  await expect(other.getByTestId('manage-datetime')).toContainText(next.date);
  await expect(other.getByTestId('manage-datetime')).toContainText(next.slot);
  await expect(other.getByTestId('manage-pax')).toHaveText('4');

  // The original slot was released and is bookable again.
  expect(await availableSlots(slug, first.date, 2)).toContain(first.slot);

  // Email change rotates the token: the old link stops working.
  const newEmail = guest('small2').email;
  await other.getByRole('button', { name: 'Edit Email Address' }).click();
  await other.locator('#edit-email-input').fill(newEmail);
  await other.getByRole('button', { name: 'Save' }).click();
  await expect(other.getByTestId('manage-email')).toHaveText(newEmail);
  await expect(other).not.toHaveURL(new RegExp(path.replace(/[.]/g, '\\.') + '(\\?|$)'));
  await page.reload();
  await expect(page.getByTestId('manage-invalid-link')).toBeVisible();

  // Cancel (no deposit).
  await other.getByRole('button', { name: 'Cancel Reservation' }).click();
  await other.getByRole('dialog').getByRole('button', { name: 'Confirm Cancellation' }).click();
  await expect(other.getByTestId('manage-status')).toHaveText('Cancelled');
  await expect(other.getByTestId('cancel-deposit-summary')).toHaveCount(0);
  await expect(other.getByRole('button', { name: 'Modify Reservation' })).toHaveCount(0);
  await ctx.close();
});
