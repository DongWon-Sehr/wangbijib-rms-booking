import { describe, expect, it } from 'vitest';
import i18n from '../../src/i18n';
import { holidayLabel } from '../../src/utils/holiday';

describe('holidayLabel', () => {
  const label = (name: string | null, lang: string) => holidayLabel(name, i18n.getFixedT(lang, ['booking']), lang);

  it('shows the official Korean feed names in the screen language', () => {
    expect(label('기독탄신일', 'en')).toBe('Public holiday · Christmas');
    expect(label('기독탄신일', 'ko')).toBe('공휴일 · 크리스마스');
    expect(label('1월1일', 'en')).toBe("Public holiday · New Year's Day");
    expect(label('전국동시지방선거', 'en')).toBe('Public holiday · Local Election Day');
    expect(label('대통령선거일', 'ja')).toBe('祝日 · 大統領選挙日');
    expect(label('임시공휴일', 'zh-Hans')).toBe('临时公休日');
    expect(label('추석', 'zh-Hant')).toBe('國定假日 · 中秋節');
  });

  it('knows every name the public feed returned for 2020-2027', () => {
    const feed = [
      '1월1일', '개천절', '광복절', '국회의원선거', '기독탄신일', '노동절', '대체공휴일', '대체공휴일(개천절)', '대체공휴일(광복절)',
      '대체공휴일(기독탄신일)', '대체공휴일(노동절)', '대체공휴일(부처님오신날)', '대체공휴일(삼일절)', '대체공휴일(설날)',
      '대체공휴일(어린이날)', '대체공휴일(제헌절)', '대체공휴일(한글날)', '대통령선거일', '부처님오신날', '삼일절', '설날', '어린이날',
      '임시공휴일', '임시공휴일(제21대 대통령 선거)', '전국동시지방선거', '제21대 국회의원선거', '제헌절', '추석', '한글날', '현충일',
    ];
    for (const name of feed) {
      const en = label(name, 'en');
      expect(en, name).not.toBe('Public holiday');
      expect(en, name).not.toMatch(/[가-힣]/);
    }
    expect(label('임시공휴일(제21대 대통령 선거)', 'en')).toBe('Public holiday · Presidential Election Day');
    expect(label('제21대 국회의원선거', 'en')).toBe('Public holiday · General Election Day');
    expect(label('임시공휴일', 'en')).toBe('Temporary holiday');
    expect(label('대체공휴일(기독탄신일)', 'ko')).toBe('대체공휴일 · 크리스마스');
  });

  it('combines a substitute holiday with the day it replaces', () => {
    expect(label('대체공휴일(설날)', 'en')).toBe('Substitute holiday · Lunar New Year (Seollal)');
    expect(label('대체공휴일', 'en')).toBe('Substitute holiday');
  });

  it('never shows an unknown Korean name outside the Korean screen', () => {
    expect(label('창립기념일', 'en')).toBe('Public holiday');
    expect(label('창립기념일', 'ko')).toBe('공휴일 · 창립기념일');
    expect(label(null, 'en')).toBe('Public holiday');
  });
});
