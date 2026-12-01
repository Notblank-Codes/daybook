import { describe, expect, it } from 'vitest';
import { groupByWeek, moodStrip, onThisDayDates, weekLabel, weekStart, agoLabel } from './journal';

describe('journal history', () => {
  it('finds the Monday', () => {
    expect(weekStart('2026-12-01')).toBe('2026-11-30'); // Tue
    expect(weekStart('2026-11-30')).toBe('2026-11-30'); // Mon
    expect(weekStart('2026-12-06')).toBe('2026-11-30'); // Sun
  });
  it('labels weeks', () => {
    const t = '2026-12-01';
    expect(weekLabel('2026-11-30', t)).toBe('This week');
    expect(weekLabel('2026-11-23', t)).toBe('Last week');
    expect(weekLabel('2026-11-16', t)).toBe('16 – 22 Nov');
    expect(weekLabel('2026-10-26', t)).toBe('26 Oct – 1 Nov');
    expect(weekLabel('2027-12-27', '2028-02-01')).toBe('27 Dec – 2 Jan');
    expect(weekLabel('2025-12-29', t)).toBe('29 Dec – 4 Jan 2026');
  });
  it('groups days into weeks', () => {
    const g = groupByWeek([['2026-12-01', 1], ['2026-11-30', 2], ['2026-11-29', 3], ['2026-11-20', 4]]);
    expect(g.map((w) => w.monday)).toEqual(['2026-11-30', '2026-11-23', '2026-11-16']);
    expect(g[0].days.map((d) => d[1])).toEqual([1, 2]);
  });
  it('builds the mood strip', () => {
    const s = moodStrip(
      [
        { entry_date: '2026-12-01', mood: 4 },
        { entry_date: '2026-12-01', mood: 5 },
        { entry_date: '2026-11-29', mood: 2 },
        { entry_date: '2026-11-29', mood: null },
        { entry_date: '2026-11-01', mood: 1 },
      ],
      '2026-12-01',
      4,
    );
    expect(s).toEqual([
      { date: '2026-11-28', mood: null },
      { date: '2026-11-29', mood: 2 },
      { date: '2026-11-30', mood: null },
      { date: '2026-12-01', mood: 5 },
    ]);
  });
  it('On this day: earlier years, leap day safe', () => {
    expect(onThisDayDates('2026-12-01', 2)).toEqual(['2026-11-24', '2026-11-01', '2025-12-01', '2024-12-01']);
    expect(onThisDayDates('2028-02-29', 1)).toEqual(['2028-02-22', '2028-01-29', '2027-02-28']);
    expect(onThisDayDates('2027-03-31', 0)).toEqual(['2027-03-24', '2027-02-28']);
    expect(agoLabel('2026-11-24', '2026-12-01')).toBe('A week ago');
    expect(agoLabel('2026-11-01', '2026-12-01')).toBe('A month ago');
    expect(agoLabel('2024-12-01', '2026-12-01')).toBe('2 years ago');
    expect(agoLabel('2025-12-01', '2026-12-01')).toBe('1 year ago');
  });
});
