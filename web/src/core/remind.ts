// Reminder timing. `remind_at` is the item's time; `remind_before` minutes earlier is when to alert
// (NULL = at the time, -1 = no reminder). Pure, so the in-app banner, local alerts and the push
// scheduler all agree.
export interface Remindable {
  id: string;
  title?: string | null;
  remind_at?: string | null;
  remind_before?: number | null;
  status?: string | null;
}

/** When to alert, in ms since epoch, or null for no reminder. */
export function fireAt(i: Remindable): number | null {
  if (!i.remind_at || i.remind_before === -1) return null;
  const t = Date.parse(i.remind_at);
  if (isNaN(t)) return null;
  return t - (i.remind_before ?? 0) * 60_000;
}

/** Open items whose alert time has passed within the last `windowH` hours and that weren't dismissed. */
export function firedReminders<T extends Remindable>(items: T[], now: number, dismissed: Record<string, number>, windowH = 36): T[] {
  return items
    .filter((i) => i.status === 'open')
    .filter((i) => {
      const f = fireAt(i);
      return f != null && f <= now && now - f <= windowH * 3_600_000 && !(dismissed[i.id] && dismissed[i.id] >= f);
    })
    .sort((a, b) => fireAt(a)! - fireAt(b)!);
}

/** The next alert still to come (for a timer while the app is open). */
export function nextReminder<T extends Remindable>(items: T[], now: number): { item: T; at: number } | null {
  let best: { item: T; at: number } | null = null;
  for (const i of items) {
    if (i.status !== 'open') continue;
    const f = fireAt(i);
    if (f != null && f > now && (!best || f < best.at)) best = { item: i, at: f };
  }
  return best;
}

/** Keep only dismissals from the last few days so local storage never grows. */
export function pruneDismissed(d: Record<string, number>, now: number, days = 3): Record<string, number> {
  return Object.fromEntries(Object.entries(d).filter(([, t]) => now - t < days * 86_400_000));
}
