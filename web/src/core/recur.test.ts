import { describe, expect, it } from 'vitest';
import { defaultRepeat, describeRule, formatRule, nextAfter, nextDue, parseRule } from './recur';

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
