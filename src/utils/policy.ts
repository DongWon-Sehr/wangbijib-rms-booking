export const POLICY_VERSION = '2026-12-v1';
export const CONTACT_EMAIL = 'wangbijib@gmail.com';
export const MAX_PUBLIC_PAX = 79;
export const DEPOSIT_MIN_PAX = 9;

export type PaxIssue = 'INVALID' | 'BRANCH_MAX' | 'GROUP_80_PLUS';

/** Step 2 inline pax error (booking-spec.md Step 2 "1) 인원"): null when bookable online. */
export function getPaxIssue(pax: number, branchMaxPax: number): PaxIssue | null {
  if (!Number.isInteger(pax) || pax < 1) return 'INVALID';
  if (pax > MAX_PUBLIC_PAX) return 'GROUP_80_PLUS';
  if (pax > branchMaxPax) return 'BRANCH_MAX';
  return null;
}
