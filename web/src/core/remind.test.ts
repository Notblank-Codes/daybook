import { describe, expect, it } from 'vitest';
import { fireAt, firedReminders, nextReminder, pruneDismissed } from './remind';

const at = '2026-12-01T15:00:00.000Z';
const T = Date.parse(at);
describe('reminders', () => {
  it('alert time honours the offset', () => {
    expect(fireAt({ id: 'a', remind_at: at })).toBe(T);
    expect(fireAt({ id: 'a', remind_at: at, remind_before: 60 })).toBe(T - 3_600_000);
    expect(fireAt({ id: 'a', remind_at: at, remind_before: -1 })).toBeNull();
    expect(fireAt({ id: 'a', remind_at: null })).toBeNull();
  });
  it('finds fired, open, undismissed reminders', () => {
    const items = [
      { id: 'a', remind_at: at, status: 'open' },
      { id: 'b', remind_at: at, remind_before: 30, status: 'open' },
      { id: 'c', remind_at: at, status: 'done' },
      { id: 'd', remind_at: '2026-12-01T18:00:00.000Z', status: 'open' },
      { id: 'e', remind_at: '2026-11-20T18:00:00.000Z', status: 'open' }, // too old
    ];
    expect(firedReminders(items, T + 60_000, {}).map((i) => i.id)).toEqual(['b', 'a']);
    expect(firedReminders(items, T + 60_000, { a: T + 1 }).map((i) => i.id)).toEqual(['b']);
    // dismissed before it fired (e.g. an earlier time) does not hide the new alert
    expect(firedReminders(items, T + 60_000, { a: T - 999_999 }).map((i) => i.id)).toEqual(['b', 'a']);
  });
  it('next reminder', () => {
    const items = [
      { id: 'a', remind_at: at, status: 'open' },
      { id: 'd', remind_at: '2026-12-01T18:00:00.000Z', status: 'open' },
    ];
    expect(nextReminder(items, T - 1)?.item.id).toBe('a');
    expect(nextReminder(items, T + 1)?.item.id).toBe('d');
    expect(nextReminder(items, T + 1e9)).toBeNull();
  });
  it('prunes old dismissals', () => {
    expect(pruneDismissed({ a: 0, b: 10 * 86_400_000 }, 11 * 86_400_000)).toEqual({ b: 10 * 86_400_000 });
  });
});
