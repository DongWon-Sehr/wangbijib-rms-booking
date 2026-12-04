import { getCountries, getCountryCallingCode, type CountryCode } from 'libphonenumber-js';

export interface CountryDialCode {
  iso: CountryCode;
  flag: string;
  nameEn: string;
  nameKo: string;
  dial: string;
}

const PRIORITY_ISOS: CountryCode[] = ['US', 'JP', 'TW', 'HK', 'SG', 'CN', 'KR', 'CA', 'GB', 'AU'];

function isoToFlag(iso: string): string {
  return iso
    .toUpperCase()
    .replace(/./g, (ch) => String.fromCodePoint(127397 + ch.charCodeAt(0)));
}

function buildAllCountries(): CountryDialCode[] {
  const enNames =
    typeof Intl !== 'undefined' && typeof Intl.DisplayNames !== 'undefined'
      ? new Intl.DisplayNames(['en'], { type: 'region' })
      : null;
  const koNames =
    typeof Intl !== 'undefined' && typeof Intl.DisplayNames !== 'undefined'
      ? new Intl.DisplayNames(['ko'], { type: 'region' })
      : null;

  const list = getCountries().map((iso) => ({
    iso,
    flag: isoToFlag(iso),
    nameEn: enNames?.of(iso) ?? iso,
    nameKo: koNames?.of(iso) ?? enNames?.of(iso) ?? iso,
    dial: `+${getCountryCallingCode(iso)}`,
  }));

  const priorityRank = new Map(PRIORITY_ISOS.map((iso, idx) => [iso, idx]));
  return list.sort((a, b) => {
    const ra = priorityRank.get(a.iso);
    const rb = priorityRank.get(b.iso);
    if (ra !== undefined && rb !== undefined) return ra - rb;
    if (ra !== undefined) return -1;
    if (rb !== undefined) return 1;
    return a.nameEn.localeCompare(b.nameEn);
  });
}

export const COUNTRY_DIAL_CODES: CountryDialCode[] = buildAllCountries();

const E164_RE = /^\+[1-9]\d{6,14}$/;

export function toE164(dialCode: string, localNumber: string): string {
  const dialDigits = dialCode.replace(/[^\d]/g, '');
  const localDigits = localNumber.replace(/[^\d]/g, '').replace(/^0+/, '');
  return `+${dialDigits}${localDigits}`;
}

export function isValidE164(phone: string): boolean {
  return E164_RE.test(phone.trim());
}
