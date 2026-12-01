// The habit loop: show-up streak (2 grace days a week), when to offer the morning and evening
// rituals, and the Sunday recap. All pure, all local; activity is read from the data itself.
import { addDays, daysBetween, fromLocalDate } from './dates';
import { weekStart } from './journal';

export const GRACE_PER_WEEK = 2;

export interface Streak {
  days: number; // active days in the current unbroken run
  graceLeft: number; // misses still allowed this week without breaking it
  activeToday: boolean;
}

/**
 * Walk back from today. A missed day is forgiven while its week (Mon–Sun) has missed no more than
 * GRACE_PER_WEEK days; the third miss in a week ends the run. Today never counts as a miss.
 */
export function streak(active: Set<string>, today: string, maxDays = 730): Streak {
  const activeToday = active.has(today);
  const missesByWeek = new Map<string, number>();
  let days = activeToday ? 1 : 0;
  const first = [...active].sort()[0];
  let d = addDays(today, -1);
  for (let i = 0; i < maxDays; i++, d = addDays(d, -1)) {
    if (!first || d < first) break; // before the very first activity: the run started after it
    if (active.has(d)) {
      days++;
      continue;
    }
    const w = weekStart(d);
    const m = (missesByWeek.get(w) ?? 0) + 1;
    if (m > GRACE_PER_WEEK) break;
    missesByWeek.set(w, m);
  }
  // Grace left this week: misses so far this week (before today) vs the allowance.
  const mon = weekStart(today);
  let missedThisWeek = 0;
  for (let x = mon; x < today; x = addDays(x, 1)) if (!active.has(x)) missedThisWeek++;
  return { days, graceLeft: Math.max(0, GRACE_PER_WEEK - missedThisWeek), activeToday };
}

export interface RitualPrefs {
  morning: string | null; // 'HH:MM' or null = off
  evening: string | null;
}
export const DEFAULT_RITUALS: RitualPrefs = { morning: '08:00', evening: '20:00' };

const minutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

/** Which ritual card to offer now, if any: morning from its time until noon, evening from its time until midnight. */
export function ritualDue(now: Date, prefs: RitualPrefs, handled: { morning?: string; evening?: string }, today: string): 'morning' | 'evening' | null {
  const t = now.getHours() * 60 + now.getMinutes();
  if (prefs.evening && t >= minutes(prefs.evening) && handled.evening !== today) return 'evening';
  if (prefs.morning && t >= minutes(prefs.morning) && t < 12 * 60 && handled.morning !== today) return 'morning';
  return null;
}

export interface RecapInput {
  done: { title: string; completed_at: string; focused?: boolean; type?: string }[]; // completed in the window
  journal: { entry_date: string; mood: number | null }[]; // window entries
  prevJournal: { mood: number | null }[]; // the week before, for the mood trend
  prevDoneCount: number;
  active: Set<string>;
}
export interface Recap {
  from: string;
  to: string;
  done: number;
  journalDays: number;
  activeDays: number;
  mood: number | null; // average 1..5, one decimal
  moodTrend: 'up' | 'down' | 'same' | null;
  topWin: string | null;
  busiestDay: string | null; // weekday name
  observation: string;
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null);

/** The recap for the 7 days ending `to` (a Sunday when shown on Sundays). `localDay` turns an ISO time into a local date. */
export function weeklyRecap(input: RecapInput, to: string, localDay: (iso: string) => string): Recap {
  const from = addDays(to, -6);
  const inWeek = (d: string) => d >= from && d <= to;
  const done = input.done.filter((d) => inWeek(localDay(d.completed_at)));
  const journal = input.journal.filter((j) => inWeek(j.entry_date));
  const moods = journal.map((j) => j.mood).filter((m): m is number => !!m);
  const prevMoods = input.prevJournal.map((j) => j.mood).filter((m): m is number => !!m);
  const mood = avg(moods);
  const prev = avg(prevMoods);
  const moodTrend = mood == null || prev == null ? null : mood - prev >= 0.5 ? 'up' : prev - mood >= 0.5 ? 'down' : 'same';
  let activeDays = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) if (input.active.has(d)) activeDays++;
  const counts = new Map<number, number>();
  for (const d of done) {
    const wd = fromLocalDate(localDay(d.completed_at)).getDay();
    counts.set(wd, (counts.get(wd) ?? 0) + 1);
  }
  const busiest = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
  const win = done.find((d) => d.focused) ?? done.find((d) => d.type === 'plan_step') ?? done[0];
  const r: Recap = {
    from,
    to,
    done: done.length,
    journalDays: new Set(journal.map((j) => j.entry_date)).size,
    activeDays,
    mood,
    moodTrend,
    topWin: win?.title ?? null,
    busiestDay: busiest && busiest[1] >= 2 ? DAYS[busiest[0]] : null,
    observation: '',
  };
  r.observation = observe(r, input.prevDoneCount);
  return r;
}

/** One gentle sentence. Never a scold. */
export function observe(r: Recap, prevDone: number): string {
  if (r.activeDays === 0) return 'A quiet week. That happens. Daybook is here when you want it.';
  if (r.moodTrend === 'up') return 'Your mood lifted this week. Worth noticing what helped.';
  if (r.done > prevDone && prevDone > 0) return `You finished more than last week (${r.done} vs ${prevDone}).`;
  if (r.busiestDay) return `${r.busiestDay} was your most productive day.`;
  if (r.activeDays >= 6) return `You showed up ${r.activeDays} of 7 days. That's a habit.`;
  if (r.journalDays >= 3) return `You wrote on ${r.journalDays} days. Future you will like that.`;
  if (r.moodTrend === 'down') return 'A heavier week. Go easy on yourself next week.';
  return `You showed up ${r.activeDays} ${r.activeDays === 1 ? 'day' : 'days'} this week.`;
}

/** Offer the recap on Sunday, and on Monday if it wasn't seen. Returns the Sunday it covers. */
export function recapDue(today: string, seen: string | null): string | null {
  const wd = fromLocalDate(today).getDay();
  const sunday = wd === 0 ? today : wd === 1 ? addDays(today, -1) : null;
  if (!sunday || seen === sunday) return null;
  return sunday;
}

/** Days with any activity in each of the last n weeks (Mon–Sun), oldest first. For personal stats. */
export function activeDaysPerWeek(active: Set<string>, today: string, n = 8): { monday: string; days: number }[] {
  const thisMon = weekStart(today);
  return Array.from({ length: n }, (_, i) => {
    const monday = addDays(thisMon, -7 * (n - 1 - i));
    let days = 0;
    for (let k = 0; k < 7; k++) {
      const d = addDays(monday, k);
      if (daysBetween(d, today) >= 0 && active.has(d)) days++;
    }
    return { monday, days };
  });
}
