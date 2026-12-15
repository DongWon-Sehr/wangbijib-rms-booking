import { addDaysYmd } from './kst';

export interface IcsReservationInput {
  reservationCode: string;
  branchName: string;
  address: string;
  reservedDate: string; // YYYY-MM-DD
  slotTime: string; // HH:mm
  pax: number;
}

function escapeIcs(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

export function buildReservationIcs(input: IcsReservationInput): string {
  const ymd = input.reservedDate.replaceAll('-', '');
  const [hh, mm] = input.slotTime.split(':').map(Number);
  const start = `${ymd}T${String(hh).padStart(2, '0')}${String(mm).padStart(2, '0')}00`;
  const endMinutes = (hh ?? 0) * 60 + (mm ?? 0) + 90;
  const endHh = String(Math.floor(endMinutes / 60) % 24).padStart(2, '0');
  const endMm = String(endMinutes % 60).padStart(2, '0');
  // Past midnight the end falls on the next day (Seoul time, no DST).
  const endYmd = addDaysYmd(input.reservedDate, Math.floor(endMinutes / 1440)).replaceAll('-', '');
  const end = `${endYmd}T${endHh}${endMm}00`;
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Wangbijib//RMS Booking//EN',
    // TZID needs its definition (RFC 5545); Korea has no DST, so one STANDARD block is the whole zone.
    'BEGIN:VTIMEZONE',
    'TZID:Asia/Seoul',
    'BEGIN:STANDARD',
    'DTSTART:19700101T000000',
    'TZOFFSETFROM:+0900',
    'TZOFFSETTO:+0900',
    'TZNAME:KST',
    'END:STANDARD',
    'END:VTIMEZONE',
    'BEGIN:VEVENT',
    `UID:${input.reservationCode}@wangbijib-restaurant.com`,
    `DTSTAMP:${stamp}`,
    `DTSTART;TZID=Asia/Seoul:${start}`,
    `DTEND;TZID=Asia/Seoul:${end}`,
    `SUMMARY:${escapeIcs(`Wangbijib Reservation (${input.branchName})`)}`,
    `LOCATION:${escapeIcs(input.address)}`,
    `DESCRIPTION:${escapeIcs(`Reservation Code: ${input.reservationCode} | Guests: ${input.pax}`)}`,
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}

export function downloadReservationIcs(input: IcsReservationInput): void {
  const blob = new Blob([buildReservationIcs(input)], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `wangbijib-${input.reservationCode}.ics`;
  a.click();
  // Safari / in-app browsers read the blob after click() returns: revoking at once cancels the download.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
