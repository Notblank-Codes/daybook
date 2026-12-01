// Local-date helpers. Dates without a time are stored as 'YYYY-MM-DD' strings in the
// device's local time zone, so "today" never shifts because of UTC.

export function toLocalDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function fromLocalDate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(s: string, n: number): string {
  const d = fromLocalDate(s);
  d.setDate(d.getDate() + n);
  return toLocalDate(d);
}

/** Whole days from a to b (b - a), using local calendar dates. */
export function daysBetween(a: string, b: string): number {
  const ms = fromLocalDate(b).getTime() - fromLocalDate(a).getTime();
  return Math.round(ms / 86_400_000);
}

export function today(now: Date = new Date()): string {
  return toLocalDate(now);
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Friendly label: Today, Tomorrow, Yesterday, Fri, or 12 Mar (2027 if not this year). */
export function friendlyDate(s: string, now: Date = new Date()): string {
  const t = today(now);
  const diff = daysBetween(t, s);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  const d = fromLocalDate(s);
  if (diff > 1 && diff < 7) return WEEKDAYS[d.getDay()];
  const base = `${d.getDate()} ${MONTHS[d.getMonth()]}`;
  return d.getFullYear() === now.getFullYear() ? base : `${base} ${d.getFullYear()}`;
}

export function friendlyTime(iso: string): string {
  const d = new Date(iso);
  let h = d.getHours();
  const m = d.getMinutes();
  const ampm = h >= 12 ? 'pm' : 'am';
  h = h % 12 || 12;
  return m === 0 ? `${h}${ampm}` : `${h}:${String(m).padStart(2, '0')}${ampm}`;
}

export function longDate(s: string): string {
  const d = fromLocalDate(s);
  const full = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  return `${full[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

/** 'HH:MM' (local) of an ISO timestamp, for <input type="time">. */
export function timeOf(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** A local date plus a local 'HH:MM' as an ISO timestamp (null without a time). */
export function atTime(date: string, time: string | null | undefined): string | null {
  if (!time) return null;
  const [h, m] = time.split(':').map(Number);
  if (isNaN(h) || isNaN(m)) return null;
  const d = fromLocalDate(date);
  d.setHours(h, m, 0, 0);
  return d.toISOString();
}
