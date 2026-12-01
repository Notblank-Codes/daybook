// Journal history helpers: weeks, the mood strip and "On this day". Dates are local 'YYYY-MM-DD'.
import { addDays, daysBetween, fromLocalDate, toLocalDate } from './dates';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Monday of the week the date falls in. */
export function weekStart(date: string): string {
  const d = fromLocalDate(date);
  const back = (d.getDay() + 6) % 7; // Mon=0 … Sun=6
  return addDays(date, -back);
}

/** "This week", "Last week", or a range like "17 – 23 Nov" / "29 Dec – 4 Jan 2027". */
export function weekLabel(monday: string, today: string): string {
  const diff = daysBetween(monday, weekStart(today)) / 7;
  if (diff === 0) return 'This week';
  if (diff === 1) return 'Last week';
  const a = fromLocalDate(monday);
  const b = fromLocalDate(addDays(monday, 6));
  // Weeks from more than about half a year ago carry their year, so "Jan" is never ambiguous.
  const year = daysBetween(addDays(monday, 6), today) > 180 ? ` ${b.getFullYear()}` : '';
  if (a.getMonth() === b.getMonth()) return `${a.getDate()} – ${b.getDate()} ${MONTHS[b.getMonth()]}${year}`;
  return `${a.getDate()} ${MONTHS[a.getMonth()]} – ${b.getDate()} ${MONTHS[b.getMonth()]}${year}`;
}

/** Group day keys (newest first) into weeks, newest first. */
export function groupByWeek<T>(days: [string, T][]): { monday: string; days: [string, T][] }[] {
  const out: { monday: string; days: [string, T][] }[] = [];
  for (const d of days) {
    const m = weekStart(d[0]);
    const last = out[out.length - 1];
    if (last && last.monday === m) last.days.push(d);
    else out.push({ monday: m, days: [d] });
  }
  return out;
}

/** The last n days ending today, oldest first, each with the day's average mood (1..5, rounded) or null. */
export function moodStrip(entries: { entry_date?: string | null; mood?: number | null }[], today: string, n = 14): { date: string; mood: number | null }[] {
  const by = new Map<string, number[]>();
  for (const e of entries) if (e.entry_date && e.mood) by.set(e.entry_date, [...(by.get(e.entry_date) ?? []), e.mood]);
  return Array.from({ length: n }, (_, i) => {
    const date = addDays(today, i - n + 1);
    const m = by.get(date);
    return { date, mood: m ? Math.round(m.reduce((a, b) => a + b, 0) / m.length) : null };
  });
}

function sameDay(today: string, monthsBack: number): string {
  const d = fromLocalDate(today);
  const first = new Date(d.getFullYear(), d.getMonth() - monthsBack, 1);
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  return toLocalDate(new Date(first.getFullYear(), first.getMonth(), Math.min(d.getDate(), last)));
}

/** "On this day": a week ago, a month ago, and the same day in earlier years (29 Feb -> 28 Feb). */
export function onThisDayDates(today: string, years = 5): string[] {
  return [addDays(today, -7), sameDay(today, 1), ...Array.from({ length: years }, (_, i) => sameDay(today, 12 * (i + 1)))];
}

/** "A week ago", "A month ago", "1 year ago", "3 years ago". */
export function agoLabel(date: string, today: string): string {
  if (date === addDays(today, -7)) return 'A week ago';
  if (date === sameDay(today, 1)) return 'A month ago';
  const n = fromLocalDate(today).getFullYear() - fromLocalDate(date).getFullYear();
  return n === 1 ? '1 year ago' : `${n} years ago`;
}
