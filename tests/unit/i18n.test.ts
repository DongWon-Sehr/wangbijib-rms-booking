import { describe, expect, it } from 'vitest';
import { en } from '../../src/i18n/locales/en';
import { ko } from '../../src/i18n/locales/ko';
import { ja } from '../../src/i18n/locales/ja';
import { zhHans } from '../../src/i18n/locales/zh-Hans';
import { zhHant } from '../../src/i18n/locales/zh-Hant';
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

// Leaf strings by path, arrays included (policySections.0.title ...).
function leaves(obj: unknown, prefix = ''): [string, string][] {
  if (typeof obj === 'string') return [[prefix.slice(0, -1), obj]];
  return Object.entries(obj as Record<string, unknown>).flatMap(([k, v]) => leaves(v, `${prefix}${k}.`));
}

// Interpolation tokens and Trans tags must survive translation.
const placeholders = (s: string) => [...s.matchAll(/\{\{\w+\}\}|<\/?\w+>/g)].map((m) => m[0]).sort();

const LOCALES = { ko, ja, 'zh-Hans': zhHans, 'zh-Hant': zhHant } as const;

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

  it.each(Object.entries(LOCALES))('%s matches en key-for-key (arrays, plural suffixes aside) with the same placeholders', (_, res) => {
    const norm = (k: string) => k.replace(/_(one|other)$/, '');
    const enMap = new Map(leaves(en).map(([k, v]) => [norm(k), v]));
    const resMap = new Map(leaves(res).map(([k, v]) => [norm(k), v]));
    expect([...resMap.keys()].sort()).toEqual([...enMap.keys()].sort());
    for (const [k, v] of resMap) {
      expect(v.trim(), k).not.toBe('');
      expect(placeholders(v), k).toEqual(placeholders(enMap.get(k)!));
    }
  });

  it('maps browser tags to ja / zh-Hans / zh-Hant', () => {
    expect(matchBrowserLocale(['ja-JP'])).toBe('ja');
    expect(matchBrowserLocale(['ja'])).toBe('ja');
    for (const tag of ['zh', 'zh-CN', 'zh-SG', 'zh-Hans', 'zh-Hans-CN']) expect(matchBrowserLocale([tag])).toBe('zh-Hans');
    for (const tag of ['zh-TW', 'zh-HK', 'zh-MO', 'zh-Hant', 'zh-Hant-HK', 'zh_TW']) expect(matchBrowserLocale([tag])).toBe('zh-Hant');
    expect(matchBrowserLocale(['fr-FR', 'zh-TW', 'en'])).toBe('zh-Hant');
    expect(SUPPORTED_LOCALES).toEqual(['en', 'ko', 'ja', 'zh-Hans', 'zh-Hant']);
  });

  it('matches the browser language list to a supported locale (list-driven)', () => {
    expect(matchBrowserLocale(['ko-KR', 'en-US'])).toBe('ko');
    expect(matchBrowserLocale(['fr-FR', 'en-GB'])).toBe('en');
    expect(matchBrowserLocale(['fr-FR', undefined])).toBeNull();
    expect(Object.keys(LOCALE_LABELS).sort()).toEqual([...SUPPORTED_LOCALES].sort());
  });
});
