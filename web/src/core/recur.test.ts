import { describe, expect, it } from 'vitest';
import { defaultRepeat, describeRule, doneMarker, formatRule, gridDays, isScheduled, nextAfter, nextDue, parseRule, periodProgress, seriesOf } from './recur';

describe('repeat rules', () => {
  it('round-trips every kind', () => {
    for (const r of [
      { freq: 'daily', every: 1 },
      { freq: 'daily', every: 3 },
      { freq: 'weekly', every: 2 },
      { freq: 'monthly', day: 31 },
    ] as const)
      expect(parseRule(formatRule(r))).toEqual(r);
  });
  it('reads nothing or junk as no repeat', () => {
    expect(parseRule(null)).toBeNull();
    expect(parseRule('')).toBeNull();
    expect(parseRule('FREQ=HOURLY')).toBeNull();
    expect(parseRule('FREQ=DAILY;INTERVAL=0')).toEqual({ freq: 'daily', every: 1 });
  });
  it('describes in plain words', () => {
    expect(describeRule(null)).toBe('Never');
    expect(describeRule({ freq: 'daily', every: 1 })).toBe('Every day');
    expect(describeRule({ freq: 'daily', every: 3 })).toBe('Every 3 days');
    expect(describeRule({ freq: 'weekly', every: 1 }, '2026-11-30')).toBe('Every Monday');
    expect(describeRule({ freq: 'weekly', every: 2 }, '2026-11-30')).toBe('Every 2 weeks on Monday');
    expect(describeRule({ freq: 'monthly', day: 1 })).toBe('Monthly on the 1st');
    expect(describeRule({ freq: 'monthly', day: 22 })).toBe('Monthly on the 22nd');
    expect(describeRule({ freq: 'monthly', day: 13 })).toBe('Monthly on the 13th');
  });
});

describe('next date', () => {
  it('daily, every n days, weekly', () => {
    expect(nextAfter({ freq: 'daily', every: 1 }, '2026-12-31')).toBe('2027-01-01');
    expect(nextAfter({ freq: 'daily', every: 3 }, '2026-12-01')).toBe('2026-12-04');
    expect(nextAfter({ freq: 'weekly', every: 1 }, '2026-12-01')).toBe('2026-12-08');
  });
  it('monthly keeps its day and clamps short months', () => {
    const r = { freq: 'monthly', day: 31 } as const;
    expect(nextAfter(r, '2027-01-31')).toBe('2027-02-28');
    expect(nextAfter(r, '2027-02-28')).toBe('2027-03-31'); // back to the 31st, no drift
    expect(nextAfter(r, '2028-01-31')).toBe('2028-02-29'); // leap year
    expect(nextAfter({ freq: 'monthly', day: 15 }, '2026-12-15')).toBe('2027-01-15');
    expect(nextAfter({ freq: 'monthly', day: 15 }, '2026-12-03')).toBe('2026-12-15');
  });
  it('finishing late skips to the next date after today', () => {
    expect(nextDue({ freq: 'daily', every: 1 }, '2026-11-20', '2026-12-01')).toBe('2026-12-02');
    expect(nextDue({ freq: 'weekly', every: 1 }, '2026-11-20', '2026-12-01')).toBe('2026-12-04');
    expect(nextDue({ freq: 'daily', every: 1 }, '2026-12-01', '2026-12-01')).toBe('2026-12-02');
  });
  it('finishing early still moves one step from the due date', () => {
    expect(nextDue({ freq: 'weekly', every: 1 }, '2026-12-05', '2026-12-01')).toBe('2026-12-12');
  });
  it('no due date counts from today', () => {
    expect(nextDue({ freq: 'daily', every: 2 }, null, '2026-12-01')).toBe('2026-12-03');
  });
  it('monthly default takes the anchor day', () => {
    expect(defaultRepeat('monthly', '2026-12-31')).toEqual({ freq: 'monthly', day: 31 });
    expect(defaultRepeat('weekly', '2026-12-31')).toEqual({ freq: 'weekly', every: 1 });
  });
});

describe('yearly, set periods and series', () => {
  it('round-trips yearly and period parts', () => {
    for (const r of [
      { freq: 'yearly', month: 11, day: 26 },
      { freq: 'daily', every: 1, start: '2026-12-18', until: '2027-01-16', series: 'abc-123' },
      { freq: 'weekly', every: 1, until: '2027-03-01' },
    ] as const)
      expect(parseRule(formatRule(r))).toEqual(r);
    expect(formatRule({ freq: 'daily', every: 1, start: '2026-12-18', until: '2027-01-16' })).toBe('FREQ=DAILY;INTERVAL=1;START=20261218;UNTIL=20270116');
  });
  it('yearly moves a year and handles 29 Feb', () => {
    expect(nextAfter({ freq: 'yearly', month: 11, day: 26 }, '2026-11-26')).toBe('2027-11-26');
    expect(nextAfter({ freq: 'yearly', month: 11, day: 26 }, '2026-03-01')).toBe('2026-11-26');
    expect(nextAfter({ freq: 'yearly', month: 2, day: 29 }, '2028-02-29')).toBe('2029-02-28');
    expect(nextAfter({ freq: 'yearly', month: 2, day: 29 }, '2029-02-28')).toBe('2030-02-28');
    expect(defaultRepeat('yearly', '2026-11-26')).toEqual({ freq: 'yearly', month: 11, day: 26 });
    expect(describeRule({ freq: 'yearly', month: 11, day: 26 })).toBe('Every year on 26 November');
  });
  it('stops after the end date', () => {
    const r = { freq: 'daily', every: 1, until: '2026-12-20' } as const;
    expect(nextDue(r, '2026-12-19', '2026-12-19')).toBe('2026-12-20');
    expect(nextDue(r, '2026-12-20', '2026-12-20')).toBeNull();
    expect(describeRule(r)).toBe('Every day until 20 Dec');
  });
  it('shows progress through a period', () => {
    const r = { freq: 'daily', every: 1, start: '2026-12-01', until: '2026-12-30' } as const;
    expect(periodProgress(r, '2026-12-05')).toBe('Day 5 of 30');
    expect(periodProgress(r, '2026-12-31')).toBeNull();
    expect(periodProgress({ freq: 'daily', every: 1 }, '2026-12-05')).toBeNull();
  });
  it('knows which days are scheduled', () => {
    expect(isScheduled({ freq: 'daily', every: 2 }, '2026-12-01', '2026-12-05')).toBe(true);
    expect(isScheduled({ freq: 'daily', every: 2 }, '2026-12-01', '2026-11-30')).toBe(false);
    expect(isScheduled({ freq: 'weekly', every: 1 }, '2026-12-01', '2026-11-24')).toBe(true);
    expect(isScheduled({ freq: 'monthly', day: 31 }, '2026-12-01', '2027-02-28')).toBe(true);
    expect(isScheduled({ freq: 'yearly', month: 11, day: 26 }, '2026-11-26', '2027-11-26')).toBe(true);
    expect(isScheduled({ freq: 'daily', every: 1, until: '2026-12-03' }, '2026-12-01', '2026-12-04')).toBe(false);
  });
  it('grid covers the period, or the last four weeks', () => {
    const g = gridDays({ freq: 'daily', every: 1, start: '2026-12-01', until: '2026-12-31' }, '2026-12-18');
    expect(g.length).toBe(31);
    expect(g[0]).toBe('2026-12-01');
    const h = gridDays({ freq: 'daily', every: 1 }, '2026-12-18');
    expect(h.length).toBe(28);
    expect(h[27]).toBe('2026-12-18');
  });
  it('done copies keep only the series id', () => {
    expect(seriesOf('FREQ=DAILY;INTERVAL=1;SERIES=a1')).toBe('a1');
    expect(seriesOf(doneMarker('a1'))).toBe('a1');
    expect(parseRule(doneMarker('a1'))).toBeNull();
    expect(seriesOf('FREQ=DAILY;INTERVAL=1')).toBeNull();
  });
});
