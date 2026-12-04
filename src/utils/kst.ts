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

export function formatKstClock(now = new Date()): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Seoul',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(now);
}

export function formatKstDateTime(isoUtc: string, locale = 'en'): string {
  return new Intl.DateTimeFormat(locale === 'ko' ? 'ko-KR' : 'en-US', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(isoUtc));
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
