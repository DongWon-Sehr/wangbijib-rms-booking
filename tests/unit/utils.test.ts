import { describe, expect, it, vi } from 'vitest';
import { stripeLocale } from '../../src/features/booking/StripeCardForm';
import { suggestEmailCorrection } from '../../src/utils/emailTypo';
import { buildReservationIcs, downloadReservationIcs } from '../../src/utils/ics';
import {
  addDaysYmd,
  calcDaysUntilVisit,
  getTodayKst,
  groupSlotsLunchDinner,
} from '../../src/utils/kst';
import { isValidE164, toE164 } from '../../src/utils/phone';
import { getPaxIssue } from '../../src/utils/policy';

describe('kst utils', () => {
  it('computes KST date, advance range, days until visit, and Lunch/Dinner grouping', () => {
    // 2026-12-24 16:00 UTC === 2026-12-25 01:00 KST
    const now = new Date('2026-12-24T16:00:00.000Z');
    expect(getTodayKst(now)).toBe('2026-12-25');
    expect(addDaysYmd('2026-12-25', 21)).toBe('2027-01-15');
    expect(calcDaysUntilVisit('2026-12-28', now)).toBe(3);

    const grouped = groupSlotsLunchDinner([
      { slotTime: '11:30' },
      { slotTime: '16:50' },
      { slotTime: '17:00' },
      { slotTime: '20:30' },
    ]);
    expect(grouped.lunch.map((s) => s.slotTime)).toEqual(['11:30', '16:50']);
    expect(grouped.dinner.map((s) => s.slotTime)).toEqual(['17:00', '20:30']);
  });
});

describe('emailTypo', () => {
  it('suggests corrections for major global and Asian domains within distance <= 2', () => {
    expect(suggestEmailCorrection('jane@gmial.com')).toBe('jane@gmail.com');
    expect(suggestEmailCorrection('taro@yaho.co.jp')).toBe('taro@yahoo.co.jp');
    expect(suggestEmailCorrection('mei@yahoo.con.tw')).toBe('mei@yahoo.com.tw');
    expect(suggestEmailCorrection('alex@icloud.con')).toBe('alex@icloud.com');
    expect(suggestEmailCorrection('jane@gmail.com')).toBeNull();
    expect(suggestEmailCorrection('ceo@custom-company.org')).toBeNull();
  });

  it('does not flag the same domain under another real country code', () => {
    expect(suggestEmailCorrection('jimmy1m34@yahoo.com.hk')).toBeNull();
    expect(suggestEmailCorrection('lee@yahoo.com.sg')).toBeNull();
    expect(suggestEmailCorrection('tom@yahoo.co.uk')).toBeNull();
    expect(suggestEmailCorrection('mei@yahoo.com.tq')).toBe('mei@yahoo.com.tw');
  });
});

describe('phone utils', () => {
  it('normalizes dial code + local digits into strict E.164', () => {
    expect(toE164('+886', '0912-345-678')).toBe('+886912345678');
    expect(toE164('+82', '010 1234 5678')).toBe('+821012345678');
    expect(isValidE164('+886912345678')).toBe(true);
    expect(isValidE164('010-1234-5678')).toBe(false);
  });
});

describe('ics generator', () => {
  it('creates an Asia/Seoul VEVENT with reservation details', () => {
    const ics = buildReservationIcs({
      reservationCode: 'WBJ-A3F9KX',
      branchName: 'Wangbijib Myeongdong Central Branch',
      address: '45 Myeongdong 8na-gil',
      reservedDate: '2026-12-26',
      slotTime: '18:30',
      pax: 4,
    });
    expect(ics).toContain('DTSTART;TZID=Asia/Seoul:20261226T183000');
    expect(ics).toContain('DTEND;TZID=Asia/Seoul:20261226T200000');
    expect(ics).toContain('WBJ-A3F9KX');
    // The TZID is defined in the file (+09:00, no DST), before the event that uses it.
    expect(ics).toContain(
      ['BEGIN:VTIMEZONE', 'TZID:Asia/Seoul', 'BEGIN:STANDARD', 'DTSTART:19700101T000000', 'TZOFFSETFROM:+0900', 'TZOFFSETTO:+0900', 'TZNAME:KST', 'END:STANDARD', 'END:VTIMEZONE', 'BEGIN:VEVENT'].join('\r\n'),
    );
  });

  it('rolls the end over to the next day when the visit crosses midnight', () => {
    const ics = buildReservationIcs({ reservationCode: 'WBJ-1', branchName: 'B', address: 'A', reservedDate: '2026-12-31', slotTime: '23:30', pax: 2 });
    expect(ics).toContain('DTSTART;TZID=Asia/Seoul:20261231T233000');
    expect(ics).toContain('DTEND;TZID=Asia/Seoul:20270101T010000');
  });

  it('keeps the download URL alive after the click (Safari / in-app browsers read it later)', () => {
    vi.useFakeTimers();
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    URL.createObjectURL ??= () => '';
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x');
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    downloadReservationIcs({ reservationCode: 'WBJ-1', branchName: 'B', address: 'A', reservedDate: '2026-12-26', slotTime: '18:30', pax: 2 });
    expect(revoke).not.toHaveBeenCalled();
    vi.advanceTimersByTime(60_000);
    expect(revoke).toHaveBeenCalledWith('blob:x');
    vi.useRealTimers();
    vi.restoreAllMocks();
  });
});

describe('stripeLocale', () => {
  it('maps our Chinese tags to the ones Stripe Elements knows', () => {
    expect(stripeLocale('zh-Hans')).toBe('zh');
    expect(stripeLocale('zh-Hant')).toBe('zh-TW');
    for (const l of ['en', 'ko', 'ja']) expect(stripeLocale(l)).toBe(l);
  });
});

describe('getPaxIssue', () => {
  it('separates invalid, per-branch max and 80+ group cases', () => {
    expect(getPaxIssue(0, 38)).toBe('INVALID');
    expect(getPaxIssue(2.5, 38)).toBe('INVALID');
    expect(getPaxIssue(Number.NaN, 38)).toBe('INVALID');
    expect(getPaxIssue(1, 38)).toBeNull();
    expect(getPaxIssue(38, 38)).toBeNull();
    expect(getPaxIssue(39, 38)).toBe('BRANCH_MAX');
    expect(getPaxIssue(79, 80)).toBeNull();
    expect(getPaxIssue(80, 80)).toBe('GROUP_80_PLUS');
    expect(getPaxIssue(120, 38)).toBe('GROUP_80_PLUS');
  });
});
