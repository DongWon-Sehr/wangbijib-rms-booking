const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export function getTodayKst(now = new Date()): string {
  return new Date(now.getTime() + KST_OFFSET_MS).toISOString().slice(0, 10);
}

export function addDaysYmd(ymd: string, days: number): string {
  const base = new Date(`${ymd}T00:00:00Z`).getTime();
  return new Date(base + days * DAY_MS).toISOString().slice(0, 10);
}

export function getKstWeekdayIndex(ymd: string): number {
  return new Date(`${ymd}T12:00:00Z`).getUTCDay();
}

/** "18:30" → "6:30 PM". Every customer-facing time uses this, whatever the UI language. */
export function formatTime12(hhmm: string): string {
  const [h = 0, m = 0] = hhmm.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

/** "11:30 AM – 9:00 PM": spaced en dash; the no-break space keeps the dash on the first line when it wraps. */
export function formatTimeRange(start: string, end: string): string {
  return `${formatTime12(start)}\u00a0– ${formatTime12(end)}`;
}

function kstHhmm(d: Date): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
}

/** Current Seoul date (UI language) + 12-hour time, e.g. "Mon, Dec 7, 2:37 AM" / "12월 7일 (월) 2:37 AM". */
export function formatKstClock(now = new Date(), locale = 'en'): string {
  const date = new Intl.DateTimeFormat(locale === 'en' ? 'en-US' : locale, {
    timeZone: 'Asia/Seoul',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(now);
  return `${date}${locale === 'en' ? ',' : ''} ${formatTime12(kstHhmm(now))}`;
}

export function formatKstDateTime(isoUtc: string, locale = 'en'): string {
  const d = new Date(isoUtc);
  const date = new Intl.DateTimeFormat(locale === 'en' ? 'en-US' : locale, {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(d);
  return `${date} ${formatTime12(kstHhmm(d))}`;
}

/** "2026-12-09" → "Wed, Dec 9" (en) / "12월 9일 (수)" (ko): month as a word, never 12/9 vs 9/12. */
export function formatDateLabel(ymd: string, locale = 'en'): string {
  return new Intl.DateTimeFormat(locale === 'en' ? 'en-US' : locale, {
    timeZone: 'UTC', // ymd is already a KST calendar date
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(new Date(`${ymd}T12:00:00Z`));
}

export function calcDaysUntilVisit(reservedDate: string, now = new Date()): number {
  const today = getTodayKst(now);
  const a = new Date(`${reservedDate}T00:00:00Z`).getTime();
  const b = new Date(`${today}T00:00:00Z`).getTime();
  return Math.round((a - b) / DAY_MS);
}

export function groupSlotsLunchDinner<T extends { slotTime: string }>(slots: T[]) {
  const lunch: T[] = [];
  const dinner: T[] = [];
  for (const s of slots) {
    if (s.slotTime < '17:00') lunch.push(s);
    else dinner.push(s);
  }
  return { lunch, dinner };
}
