import { describe, expect, it } from 'vitest';
import { en } from '../../src/i18n/locales/en';
import { ko } from '../../src/i18n/locales/ko';
import { LOCALE_LABELS, matchBrowserLocale, SUPPORTED_LOCALES } from '../../src/i18n';
import spec from '../../docs/booking-spec.md?raw';

// Error codes from the booking-spec.md 6.4 table rows: | `409` | `SLOT_FULL` | ...
function specErrorCodes(): string[] {
  return [...spec.matchAll(/^\| `\d{3}` \| `([A-Z_]+)` \|/gm)].map((m) => m[1]!);
}

function keyPaths(obj: Record<string, unknown>, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([k, v]) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? keyPaths(v as Record<string, unknown>, `${prefix}${k}.`)
      : [`${prefix}${k}`],
  );
}

describe('i18n resources', () => {
  const codes = specErrorCodes();

  it('parses the spec error table', () => {
    expect(codes.length).toBeGreaterThanOrEqual(25);
    expect(codes).toContain('PAYMENT_TTL_EXPIRED');
  });

  it.each(codes)('has an en and ko message for %s', (code) => {
    expect((en.errors as Record<string, string>)[code]).toBeTruthy();
    expect((ko.errors as Record<string, string>)[code]).toBeTruthy();
  });

  it('en and ko define the same keys (plural suffixes aside)', () => {
    const normalize = (keys: string[]) => [...new Set(keys.map((k) => k.replace(/_(one|other)$/, '')))].sort();
    expect(normalize(keyPaths(ko))).toEqual(normalize(keyPaths(en)));
  });

  it('matches the browser language list to a supported locale (list-driven)', () => {
    expect(matchBrowserLocale(['ko-KR', 'en-US'])).toBe('ko');
    expect(matchBrowserLocale(['fr-FR', 'en-GB'])).toBe('en');
    expect(matchBrowserLocale(['fr-FR', undefined])).toBeNull();
    expect(Object.keys(LOCALE_LABELS).sort()).toEqual([...SUPPORTED_LOCALES].sort());
  });
});
