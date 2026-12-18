// Repeat rules for items. Stored in items.recurrence_rule as a small RRULE subset, so it stays
// readable and could be handed to a calendar later:
//   FREQ=DAILY;INTERVAL=n                every day / every n days
//   FREQ=WEEKLY;INTERVAL=n               every week / every n weeks
//   FREQ=MONTHLY;BYMONTHDAY=d            every month on day d (clamped to the month's last day)
//   FREQ=YEARLY;BYMONTH=m;BYMONTHDAY=d   every year on that day (29 Feb falls back to 28 Feb)
// Optional parts, after the rule:
//   START=YYYYMMDD  first day of a set period (for "Day 5 of 30" and the check-off grid)
//   UNTIL=YYYYMMDD  last day; no copies are made after it
//   SERIES=<id>     ties every copy of one repeating to-do together, so its history can be shown
// Completing a repeating item marks it done and creates the next one (see completeItem). The done
// row keeps only `SERIES=<id>` (no FREQ), so it no longer counts as repeating anywhere.
import { addDays, daysBetween, fromLocalDate, toLocalDate } from './dates';

type Period = { start?: string; until?: string; series?: string };
export type Repeat = (
  | { freq: 'daily'; every: number }
  | { freq: 'weekly'; every: number }
  | { freq: 'monthly'; day: number }
  | { freq: 'yearly'; month: number; day: number }
) &
  Period;

const toCompact = (d: string) => d.replace(/-/g, '');
function fromCompact(s: string | undefined): string | undefined {
  const m = /^(\d{4})-?(\d{2})-?(\d{2})/.exec(s ?? '');
  return m ? `${m[1]}-${m[2]}-${m[3]}` : undefined;
}

function parts(rule: string): Record<string, string> {
  return Object.fromEntries(
    rule
      .split(';')
      .map((p) => p.split('='))
      .filter((p) => p.length === 2)
      .map(([k, v]) => [k.trim().toUpperCase(), v.trim()]),
  );
}

function withPeriod<T extends object>(r: T, p: Record<string, string>): T & Period {
  const out: T & Period = { ...r };
  const start = fromCompact(p.START);
  const until = fromCompact(p.UNTIL);
  if (start) out.start = start;
  if (until) out.until = until;
  if (p.SERIES) out.series = p.SERIES;
  return out;
}

export function parseRule(rule: string | null | undefined): Repeat | null {
  if (!rule) return null;
  const p = parts(rule);
  const freq = p.FREQ?.toUpperCase();
  const n = Math.max(1, Math.floor(Number(p.INTERVAL ?? 1)) || 1);
  const d = Math.floor(Number(p.BYMONTHDAY));
  const day = d >= 1 && d <= 31 ? d : 1;
  if (freq === 'DAILY') return withPeriod({ freq: 'daily', every: n } as const, p);
  if (freq === 'WEEKLY') return withPeriod({ freq: 'weekly', every: n } as const, p);
  if (freq === 'MONTHLY') return withPeriod({ freq: 'monthly', day } as const, p);
  if (freq === 'YEARLY') {
    const m = Math.floor(Number(p.BYMONTH));
    return withPeriod({ freq: 'yearly', month: m >= 1 && m <= 12 ? m : 1, day } as const, p);
  }
  return null;
}

export function formatRule(r: Repeat | null): string | null {
  if (!r) return null;
  let s =
    r.freq === 'monthly'
      ? `FREQ=MONTHLY;BYMONTHDAY=${r.day}`
      : r.freq === 'yearly'
      ? `FREQ=YEARLY;BYMONTH=${r.month};BYMONTHDAY=${r.day}`
      : `FREQ=${r.freq.toUpperCase()};INTERVAL=${Math.max(1, Math.floor(r.every))}`;
  if (r.start) s += `;START=${toCompact(r.start)}`;
  if (r.until) s += `;UNTIL=${toCompact(r.until)}`;
  if (r.series) s += `;SERIES=${r.series}`;
  return s;
}

/** The series id of any row of a repeating to-do: open copies carry the full rule, done ones just `SERIES=`. */
export function seriesOf(rule: string | null | undefined): string | null {
  return (rule && parts(rule).SERIES) || null;
}
/** What a done copy keeps, so it stays in the series' history without repeating itself. */
export const doneMarker = (series: string) => `SERIES=${series}`;

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function ordinal(n: number) {
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th';
  return `${n}${s}`;
}
const shortDay = (s: string) => {
  const d = fromLocalDate(s);
  return `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`;
};

/** Plain words for a row or the editor: "Every day", "Every 3 days", "Every Monday", "Monthly on the 31st", "Every year on 26 November". */
export function describeRule(r: Repeat | null, anchor?: string | null): string {
  if (!r) return 'Never';
  let s: string;
  if (r.freq === 'daily') s = r.every === 1 ? 'Every day' : `Every ${r.every} days`;
  else if (r.freq === 'weekly') {
    const day = anchor ? DAYS[fromLocalDate(anchor).getDay()] : null;
    if (r.every === 1) s = day ? `Every ${day}` : 'Every week';
    else s = day ? `Every ${r.every} weeks on ${day}` : `Every ${r.every} weeks`;
  } else if (r.freq === 'monthly') s = `Monthly on the ${ordinal(r.day)}`;
  else s = `Every year on ${r.day} ${MONTHS[r.month - 1]}`;
  if (r.until) s += ` until ${shortDay(r.until)}`;
  return s;
}

/** "Day 5 of 30" while a set period runs (null without one, or outside it). */
export function periodProgress(r: Repeat | null, day: string): string | null {
  if (!r?.start || !r.until || day < r.start || day > r.until) return null;
  return `Day ${daysBetween(r.start, day) + 1} of ${daysBetween(r.start, r.until) + 1}`;
}

function addMonthsOnDay(s: string, months: number, day: number): string {
  const d = fromLocalDate(s);
  const first = new Date(d.getFullYear(), d.getMonth() + months, 1);
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  first.setDate(Math.min(day, last));
  return toLocalDate(first);
}
function onYearDay(year: number, month: number, day: number): string {
  const last = new Date(year, month, 0).getDate();
  return toLocalDate(new Date(year, month - 1, Math.min(day, last)));
}

/** The single next date after `from`. */
export function nextAfter(r: Repeat, from: string): string {
  if (r.freq === 'daily') return addDays(from, r.every);
  if (r.freq === 'weekly') return addDays(from, 7 * r.every);
  if (r.freq === 'yearly') {
    const y = fromLocalDate(from).getFullYear();
    const same = onYearDay(y, r.month, r.day);
    return same > from ? same : onYearDay(y + 1, r.month, r.day);
  }
  // Same month if the anchor day is still ahead (e.g. due 28 Feb for "the 31st"), else next month.
  const sameMonth = addMonthsOnDay(from, 0, r.day);
  return sameMonth > from ? sameMonth : addMonthsOnDay(from, 1, r.day);
}

/**
 * When a repeating item is completed: the next date after its due date that is also after today,
 * so finishing something late never creates a backlog of already-overdue copies.
 * Null once that date would fall after the rule's end date: the series is finished.
 */
export function nextDue(r: Repeat, dueOn: string | null | undefined, today: string): string | null {
  let next = nextAfter(r, dueOn ?? today);
  for (let i = 0; next <= today && i < 1000; i++) next = nextAfter(r, next);
  return r.until && next > r.until ? null : next;
}

/** Is `day` one of the rule's dates, counting from `anchor` (a known date of the series)? */
export function isScheduled(r: Repeat, anchor: string, day: string): boolean {
  if (r.start && day < r.start) return false;
  if (r.until && day > r.until) return false;
  if (r.freq === 'daily' || r.freq === 'weekly') {
    const step = r.freq === 'daily' ? r.every : 7 * r.every;
    return (((daysBetween(anchor, day) % step) + step) % step) === 0;
  }
  const d = fromLocalDate(day);
  if (r.freq === 'monthly') return day === addMonthsOnDay(day, 0, r.day);
  return d.getMonth() + 1 === r.month && day === onYearDay(d.getFullYear(), r.month, r.day);
}

/**
 * The days shown in a repeating to-do's check-off grid: its whole set period when it has one
 * (up to a year), otherwise the last four weeks up to today.
 */
export function gridDays(r: Repeat, today: string): string[] {
  let from = addDays(today, -27);
  let to = today;
  if (r.start && r.until && daysBetween(r.start, r.until) <= 366) {
    from = r.start;
    to = r.until;
  } else if (r.start && r.start > from) from = r.start;
  const out: string[] = [];
  for (let d = from; d <= to && out.length < 367; d = addDays(d, 1)) out.push(d);
  return out;
}

/** A sensible default rule when the user turns repeat on in the editor. */
export function defaultRepeat(freq: Repeat['freq'], anchor: string): Repeat {
  const d = fromLocalDate(anchor);
  if (freq === 'monthly') return { freq, day: d.getDate() };
  if (freq === 'yearly') return { freq, month: d.getMonth() + 1, day: d.getDate() };
  return { freq, every: 1 };
}
