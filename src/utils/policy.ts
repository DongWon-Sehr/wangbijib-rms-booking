export const POLICY_VERSION = '2026-12-v3';
export const CONTACT_EMAIL = 'wangbijib@gmail.com';
export const MAX_PUBLIC_PAX = 79;

export type PaxIssue = 'INVALID' | 'BRANCH_MAX' | 'GROUP_80_PLUS';

/** Step 2 inline pax error (booking-spec.md Step 2 "1) 인원"): null when bookable online. */
export function getPaxIssue(pax: number, branchMaxPax: number): PaxIssue | null {
  if (!Number.isInteger(pax) || pax < 1) return 'INVALID';
  if (pax > MAX_PUBLIC_PAX) return 'GROUP_80_PLUS';
  if (pax > branchMaxPax) return 'BRANCH_MAX';
  return null;
}

/**
 * Step 2 pax field: digits only (no minus, decimals, `e`), no leading zero, capped at the branch max.
 * Returns '' while the field is being cleared; the caller keeps the previous pax until a digit is typed.
 */
export function sanitizePaxInput(raw: string, max: number): string {
  const digits = raw.replace(/\D/g, '').replace(/^0+/, '');
  return digits ? String(Math.min(Number(digits), max)) : '';
}

/** Deposit tier from `GET /public/booking-policy` `depositTiers` (console ADMIN setting, booking-policy.md 4). */
export interface DepositTier {
  minPax: number;
  maxPax: number;
  amountUsd: number;
}
/** Fallback until the policy loads: 5–8 $50, 9–19 $100, then +$100 per 10 guests up to 70–79 $700. */
export const DEFAULT_DEPOSIT_TIERS: DepositTier[] = [
  { minPax: 5, maxPax: 8, amountUsd: 50 },
  { minPax: 9, maxPax: 19, amountUsd: 100 },
  ...[2, 3, 4, 5, 6, 7].map((n) => ({ minPax: n * 10, maxPax: n * 10 + 9, amountUsd: n * 100 })),
];

/**
 * Estimated deposit hold before the server's `depositAmountUsd` arrives (booking-spec.md Step 2):
 * the amount of the tier containing pax, 0 when no tier covers it.
 */
export function calcDepositUsd(pax: number, tiers: DepositTier[]): number {
  return tiers.find((t) => pax >= t.minPax && pax <= t.maxPax)?.amountUsd ?? 0;
}

/**
 * Deposit date move needs a new card hold when (new date + 2 days) 04:00 KST is past the active hold expiry
 * (booking-spec.md 4.2, reservation-api.md 4.6).
 */
export function needsDateReauth(newReservedDate: string, depositExpiresAt: string | null): boolean {
  if (!depositExpiresAt) return false;
  const [y, m, d] = newReservedDate.split('-').map(Number);
  const checkAt = Date.UTC(y!, m! - 1, d! + 2, 4 - 9);
  return checkAt > Date.parse(depositExpiresAt);
}

/** Cutoff durations for customer texts, from the server's global booking rules (same on every branch, booking-spec.md). */
export function cutoffTextVars(
  t: (key: string, options: { count: number }) => string,
  rules: { bookingCutoffHours: number; modifyCutoffMinutes: number; cancelCutoffMinutes: number },
) {
  return {
    bookingCutoff: t('common:hoursCount', { count: rules.bookingCutoffHours }),
    modifyCutoff: t('common:minutesCount', { count: rules.modifyCutoffMinutes }),
    cancelCutoff: t('common:minutesCount', { count: rules.cancelCutoffMinutes }),
  };
}
