import type { TFunction } from 'i18next';

// The API stores the official Korean name from the public holiday feed (e.g. 기독탄신일). First match wins.
// Checked against every name the feed returned for 2020-2027 (tests/unit/holiday.test.ts).
const HOLIDAYS: Array<[string, RegExp]> = [
  ['presidentialElection', /대통령/],
  ['generalElection', /국회의원/],
  ['localElection', /지방선거/],
  ['election', /선거/],
  ['newYear', /1월\s*1일|신정/],
  ['seollal', /설날/],
  ['samiljeol', /삼일절|3\s*[·.]\s*1절/],
  ['labor', /노동절|근로자의\s*날/],
  ['children', /어린이날/],
  ['buddha', /부처님|석가탄신/],
  ['memorial', /현충일/],
  ['constitution', /제헌절/],
  ['liberation', /광복절/],
  ['chuseok', /추석/],
  ['foundation', /개천절/],
  ['hangeul', /한글날/],
  ['christmas', /기독탄신|성탄|크리스마스/],
  // Last: 임시공휴일(제21대 대통령 선거) is an election day first.
  ['temporary', /임시/],
];

/**
 * The date pill's text in the screen language: "Public holiday · Christmas". A name this list does not know
 * is shown as stored on the Korean screen only; other languages get just "Public holiday" so Korean never leaks in.
 */
export function holidayLabel(name: string | null | undefined, t: TFunction, lang: string): string {
  const tr = (key: string) => t(`booking:holidayNames.${key}`);
  const generic = t('booking:publicHoliday');
  if (!name) return generic;
  const key = HOLIDAYS.find(([, re]) => re.test(name))?.[0];
  // 대체공휴일(설날) -> "Substitute holiday · Lunar New Year (Seollal)"
  if (/대체/.test(name)) return key ? `${tr('substitute')} · ${tr(key)}` : tr('substitute');
  if (key === 'temporary') return tr(key);
  if (key) return `${generic} · ${tr(key)}`;
  return lang.startsWith('ko') ? `${generic} · ${name}` : generic;
}
