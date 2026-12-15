import { bookGroup, expect, guest, lookup, pickSlot, test } from './fixtures';

const slug = 'hansik-central';

test('9+: stub hold -> manage deposit section -> pax increase re-authorization (stub) -> D+5 cancel voids (0%)', async ({
  page,
}) => {
  const g = guest('grp');
  const { date, slot } = await pickSlot(slug, 10, [5]);
  const code = await bookGroup(page, slug, g, 10, date, slot);
  await expect(page.getByTestId('confirmed-deposit-card')).toContainText('$100 USD');

  await lookup(page, code, g.email);
  await expect(page.getByTestId('deposit-section')).toBeVisible();
  await expect(page.getByTestId('deposit-status')).toHaveText('Hold Active');
  await expect(page.getByTestId('deposit-total')).toHaveText('$100 USD');

  // 10 -> 22 pax: tier $100 -> $200 needs a replacement hold.
  await page.getByRole('button', { name: 'Modify Reservation' }).click();
  await page.locator('#mod-pax').fill('22');
  await expect(page.getByTestId('pax-reauth-notice')).toContainText('$200 USD');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByTestId('change-confirm-modal').getByRole('button', { name: 'Change' }).click();
  const modal = page.getByTestId('additional-deposit-modal');
  await expect(modal.getByTestId('reauth-current')).toHaveText('$100 USD');
  await expect(modal.getByTestId('reauth-new')).toHaveText('$200 USD');
  await modal.getByTestId('deposit-consent').check();
  await modal.getByTestId('sandbox-paypal-authorize-btn').click();
  await expect(page.getByTestId('action-banner')).toContainText('new deposit hold');
  await expect(page.getByTestId('manage-pax')).toHaveText('22');
  await expect(page.getByTestId('deposit-total')).toHaveText('$200 USD');

  // D+5: free cancellation, whole hold released.
  await page.getByRole('button', { name: 'Cancel Reservation' }).click();
  const dialog = page.getByRole('dialog', { name: 'Cancel Reservation?' });
  await expect(dialog.getByTestId('cancel-free-notice')).toContainText('$200 USD');
  await expect(dialog.getByTestId('cancel-penalty-alert')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Confirm Cancellation' }).click();
  await expect(page.getByTestId('cancel-charged')).toHaveText('$0 USD');
  await expect(page.getByTestId('cancel-released')).toHaveText('$200 USD');
  await expect(page.getByTestId('manage-status')).toHaveText('Cancelled');
  await expect(page.getByTestId('deposit-status')).toHaveText(/Released|Voided/);
});

for (const [offset, charged, released] of [
  [2, '$50 USD', '$50 USD'],
  [1, '$100 USD', '$0 USD'],
] as const) {
  test(`9+: D+${offset} cancel charges ${charged} and releases ${released}`, async ({ page }) => {
    const g = guest(`d${offset}`);
    const { date, slot } = await pickSlot(slug, 9, [offset]);
    const code = await bookGroup(page, slug, g, 9, date, slot);
    await lookup(page, code, g.email);

    await page.getByRole('button', { name: 'Cancel Reservation' }).click();
    const dialog = page.getByRole('dialog', { name: 'Cancel Reservation?' });
    await expect(dialog.getByTestId('cancel-penalty-alert')).toBeVisible();
    await expect(dialog.getByTestId('cancel-penalty-amount')).toHaveText(charged);
    await expect(dialog.getByTestId('cancel-release-amount')).toHaveText(released);
    const confirm = dialog.getByRole('button', { name: 'Confirm Cancellation' });
    await expect(confirm).toBeDisabled();
    await dialog.getByTestId('cancel-penalty-ack').check();
    await confirm.click();
    await expect(page.getByTestId('cancel-charged')).toHaveText(charged);
    await expect(page.getByTestId('cancel-released')).toHaveText(released);
    await expect(page.getByTestId('cancel-retrying')).toHaveCount(0);
    await expect(page.getByTestId('manage-status')).toHaveText('Cancelled');
    await expect(page.getByTestId('deposit-status')).toHaveText('Charged');
  });
}
