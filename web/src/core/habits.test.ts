import { describe, expect, it } from 'vitest';
import { activeDaysPerWeek, observe, recapDue, ritualDue, streak, weeklyRecap, type Recap } from './habits';
import { addDays } from './dates';

const set = (...d: string[]) => new Set(d);
const run = (end: string, n: number, skip: string[] = []) => {
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    const d = addDays(end, -i);
    if (!skip.includes(d)) out.push(d);
  }
  return new Set(out);
};

describe('show-up streak', () => {
  // 2026-12-01 is a Tuesday; that week starts Mon 30 Nov.
  it('counts consecutive active days', () => {
    expect(streak(run('2026-12-01', 10), '2026-12-01')).toMatchObject({ days: 10, activeToday: true });
  });
  it('today not done yet does not break it', () => {
    expect(streak(run('2026-11-30', 5), '2026-12-01')).toMatchObject({ days: 5, activeToday: false });
  });
  it('one missed day is forgiven', () => {
    expect(streak(run('2026-12-01', 10, ['2026-11-26']), '2026-12-01').days).toBe(9);
  });
  it('two misses in one week are forgiven, a third breaks it', () => {
    // week of 23–29 Nov: miss 24 and 26 -> still going
    expect(streak(run('2026-12-01', 14, ['2026-11-24', '2026-11-26']), '2026-12-01').days).toBe(12);
    // miss 24, 26 and 28 -> breaks at the 28th's... third miss is the earliest walked back: 24th
    expect(streak(run('2026-12-01', 14, ['2026-11-24', '2026-11-26', '2026-11-28']), '2026-12-01').days).toBe(5);
  });
  it('grace resets each week', () => {
    // two misses in each of two weeks
    const s = run('2026-12-01', 20, ['2026-11-17', '2026-11-19', '2026-11-24', '2026-11-26']);
    expect(streak(s, '2026-12-01').days).toBe(16);
  });
  it('no activity means zero', () => {
    expect(streak(set(), '2026-12-01')).toEqual({ days: 0, graceLeft: 1, activeToday: false });
  });
  it('grace left this week', () => {
    expect(streak(run('2026-12-01', 3), '2026-12-01').graceLeft).toBe(2);
    expect(streak(set('2026-12-01', '2026-11-29'), '2026-12-01').graceLeft).toBe(1); // Mon missed
    expect(streak(set('2026-12-03'), '2026-12-03').graceLeft).toBe(0); // Mon, Tue missed
  });
});

describe('rituals', () => {
  const prefs = { morning: '08:00', evening: '20:00' };
  const at = (h: number, m = 0) => new Date(2026, 11, 1, h, m);
  const t = '2026-12-01';
  it('offers morning from its time until noon', () => {
    expect(ritualDue(at(7, 59), prefs, {}, t)).toBeNull();
    expect(ritualDue(at(8), prefs, {}, t)).toBe('morning');
    expect(ritualDue(at(11, 59), prefs, {}, t)).toBe('morning');
    expect(ritualDue(at(12), prefs, {}, t)).toBeNull();
  });
  it('offers evening from its time', () => {
    expect(ritualDue(at(20, 30), prefs, {}, t)).toBe('evening');
    expect(ritualDue(at(23, 59), prefs, { morning: t }, t)).toBe('evening');
  });
  it('done or skipped today, or switched off, hides it', () => {
    expect(ritualDue(at(9), prefs, { morning: t }, t)).toBeNull();
    expect(ritualDue(at(9), prefs, { morning: '2026-11-30' }, t)).toBe('morning');
    expect(ritualDue(at(21), { morning: '08:00', evening: null }, {}, t)).toBeNull();
  });
});

describe('weekly recap', () => {
  const localDay = (iso: string) => iso.slice(0, 10);
  const input = {
    done: [
      { title: 'pay NEPA bill', completed_at: '2026-11-24T10:00:00Z' },
      { title: 'book flight', completed_at: '2026-11-24T12:00:00Z', type: 'plan_step' },
      { title: 'finish budget', completed_at: '2026-11-25T09:00:00Z', focused: true },
      { title: 'old thing', completed_at: '2026-11-10T09:00:00Z' },
    ],
    journal: [
      { entry_date: '2026-11-23', mood: 4 },
      { entry_date: '2026-11-23', mood: 5 },
      { entry_date: '2026-11-27', mood: 4 },
    ],
    prevJournal: [{ mood: 2 }, { mood: 3 }],
    prevDoneCount: 1,
    active: set('2026-11-23', '2026-11-24', '2026-11-25', '2026-11-27'),
  };
  it('sums the week ending Sunday', () => {
    const r = weeklyRecap(input, '2026-11-29', localDay);
    expect(r).toMatchObject({ from: '2026-11-23', to: '2026-11-29', done: 3, journalDays: 2, activeDays: 4, mood: 4.3, moodTrend: 'up', topWin: 'finish budget', busiestDay: 'Tuesday' });
    expect(r.observation).toMatch(/mood lifted/);
  });
  it('observations stay gentle', () => {
    const base: Recap = { from: '', to: '', done: 0, journalDays: 0, activeDays: 0, mood: null, moodTrend: null, topWin: null, busiestDay: null, observation: '' };
    expect(observe(base, 0)).toMatch(/quiet week/);
    expect(observe({ ...base, activeDays: 3, done: 5 }, 2)).toMatch(/more than last week \(5 vs 2\)/);
    expect(observe({ ...base, activeDays: 7 }, 0)).toMatch(/7 of 7/);
    expect(observe({ ...base, activeDays: 1 }, 0)).toBe('You showed up 1 day this week.');
  });
  it('shows on Sunday, and Monday if missed', () => {
    expect(recapDue('2026-11-29', null)).toBe('2026-11-29');
    expect(recapDue('2026-11-30', null)).toBe('2026-11-29');
    expect(recapDue('2026-11-30', '2026-11-29')).toBeNull();
    expect(recapDue('2026-12-01', null)).toBeNull();
  });
  it('active days per week', () => {
    const w = activeDaysPerWeek(set('2026-11-23', '2026-11-24', '2026-12-01'), '2026-12-01', 2);
    expect(w).toEqual([
      { monday: '2026-11-23', days: 2 },
      { monday: '2026-11-30', days: 1 },
    ]);
  });
});
