// Repeat rules for items. Stored in items.recurrence_rule as a small RRULE subset, so it stays
// readable and could be handed to a calendar later:
//   FREQ=DAILY;INTERVAL=n     every day / every n days
//   FREQ=WEEKLY;INTERVAL=n    every week / every n weeks
//   FREQ=MONTHLY;BYMONTHDAY=d every month on day d (clamped to the month's last day)
// Completing a repeating item marks it done and creates the next one (see completeItem).
import { addDays, fromLocalDate, toLocalDate } from './dates';

export type Repeat =
  | { freq: 'daily'; every: number }
  | { freq: 'weekly'; every: number }
  | { freq: 'monthly'; day: number };

export function parseRule(rule: string | null | undefined): Repeat | null {
  if (!rule) return null;
  const parts = Object.fromEntries(
    rule
      .toUpperCase()
      .split(';')
      .map((p) => p.split('=') as [string, string]),
  );
  const n = Math.max(1, Math.floor(Number(parts.INTERVAL ?? 1)) || 1);
  if (parts.FREQ === 'DAILY') return { freq: 'daily', every: n };
  if (parts.FREQ === 'WEEKLY') return { freq: 'weekly', every: n };
  if (parts.FREQ === 'MONTHLY') {
    const d = Math.floor(Number(parts.BYMONTHDAY));
    return { freq: 'monthly', day: d >= 1 && d <= 31 ? d : 1 };
  }
  return null;
}

export function formatRule(r: Repeat | null): string | null {
  if (!r) return null;
  if (r.freq === 'monthly') return `FREQ=MONTHLY;BYMONTHDAY=${r.day}`;
  return `FREQ=${r.freq.toUpperCase()};INTERVAL=${Math.max(1, Math.floor(r.every))}`;
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
function ordinal(n: number) {
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th';
  return `${n}${s}`;
}

/** Plain words for a row or the editor: "Every day", "Every 3 days", "Every Monday", "Monthly on the 31st". */
export function describeRule(r: Repeat | null, anchor?: string | null): string {
  if (!r) return 'Never';
  if (r.freq === 'daily') return r.every === 1 ? 'Every day' : `Every ${r.every} days`;
  if (r.freq === 'weekly') {
    const day = anchor ? DAYS[fromLocalDate(anchor).getDay()] : null;
    if (r.every === 1) return day ? `Every ${day}` : 'Every week';
    return day ? `Every ${r.every} weeks on ${day}` : `Every ${r.every} weeks`;
  }
  return `Monthly on the ${ordinal(r.day)}`;
}

function addMonthsOnDay(s: string, months: number, day: number): string {
  const d = fromLocalDate(s);
  const first = new Date(d.getFullYear(), d.getMonth() + months, 1);
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  first.setDate(Math.min(day, last));
  return toLocalDate(first);
}

/** The single next date after `from`. */
export function nextAfter(r: Repeat, from: string): string {
  if (r.freq === 'daily') return addDays(from, r.every);
  if (r.freq === 'weekly') return addDays(from, 7 * r.every);
  // Same month if the anchor day is still ahead (e.g. due 28 Feb for "the 31st"), else next month.
  const sameMonth = addMonthsOnDay(from, 0, r.day);
  return sameMonth > from ? sameMonth : addMonthsOnDay(from, 1, r.day);
}

/**
 * When a repeating item is completed: the next date after its due date that is also after today,
 * so finishing something late never creates a backlog of already-overdue copies.
 */
export function nextDue(r: Repeat, dueOn: string | null | undefined, today: string): string {
  let next = nextAfter(r, dueOn ?? today);
  for (let i = 0; next <= today && i < 1000; i++) next = nextAfter(r, next);
  return next;
}

/** A sensible default rule when the user turns repeat on in the editor. */
export function defaultRepeat(freq: Repeat['freq'], anchor: string): Repeat {
  if (freq === 'monthly') return { freq, day: fromLocalDate(anchor).getDate() };
  return { freq, every: 1 };
}
