export interface CountryDialCode {
  iso: string;
  name: string;
  dial: string;
}

export const COUNTRY_DIAL_CODES: CountryDialCode[] = [
  { iso: 'US', name: 'United States', dial: '+1' },
  { iso: 'CA', name: 'Canada', dial: '+1' },
  { iso: 'JP', name: 'Japan', dial: '+81' },
  { iso: 'TW', name: 'Taiwan', dial: '+886' },
  { iso: 'HK', name: 'Hong Kong', dial: '+852' },
  { iso: 'SG', name: 'Singapore', dial: '+65' },
  { iso: 'CN', name: 'China', dial: '+86' },
  { iso: 'KR', name: 'South Korea', dial: '+82' },
  { iso: 'GB', name: 'United Kingdom', dial: '+44' },
  { iso: 'AU', name: 'Australia', dial: '+61' },
  { iso: 'MY', name: 'Malaysia', dial: '+60' },
  { iso: 'TH', name: 'Thailand', dial: '+66' },
  { iso: 'VN', name: 'Vietnam', dial: '+84' },
  { iso: 'PH', name: 'Philippines', dial: '+63' },
  { iso: 'ID', name: 'Indonesia', dial: '+62' },
  { iso: 'FR', name: 'France', dial: '+33' },
  { iso: 'DE', name: 'Germany', dial: '+49' },
  { iso: 'IT', name: 'Italy', dial: '+39' },
  { iso: 'ES', name: 'Spain', dial: '+34' },
  { iso: 'NL', name: 'Netherlands', dial: '+31' },
  { iso: 'CH', name: 'Switzerland', dial: '+41' },
  { iso: 'SE', name: 'Sweden', dial: '+46' },
  { iso: 'NZ', name: 'New Zealand', dial: '+64' },
  { iso: 'IN', name: 'India', dial: '+91' },
  { iso: 'MX', name: 'Mexico', dial: '+52' },
  { iso: 'BR', name: 'Brazil', dial: '+55' },
  { iso: 'AE', name: 'United Arab Emirates', dial: '+971' },
];

const E164_RE = /^\+[1-9]\d{6,14}$/;

export function toE164(dialCode: string, localNumber: string): string {
  const dialDigits = dialCode.replace(/[^\d]/g, '');
  const localDigits = localNumber.replace(/[^\d]/g, '').replace(/^0+/, '');
  return `+${dialDigits}${localDigits}`;
}

export function isValidE164(phone: string): boolean {
  return E164_RE.test(phone.trim());
}
