// Read queries. Each screen uses these with useQuery(), which re-runs on any local change.
import { addDays } from '../core/dates';

const LIVE = `deleted_at IS NULL`;

export function startOfTodayIso(now = new Date()): string {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

export const todayQueries = (today: string) => {
  const waitingCutoff = addDays(today, -2); // overdue more than 2 days -> Waiting room
  const notFocused = `(focused_on IS NULL OR focused_on != '${today}')`;
  // Plan steps join Today once they have a date (e.g. "Send to Today") or are focused.
  const DATED = `SELECT items.*, (SELECT title FROM plans WHERE plans.id = items.plan_id) AS plan_title FROM items WHERE ${LIVE} AND type IN ('do', 'plan_step')`;
  return {
    focus: {
      sql: `${DATED} AND status = 'open' AND focused_on = ? ORDER BY created_at`,
      params: [today],
    },
    due: {
      sql: `${DATED} AND status = 'open' AND ${notFocused}
            AND due_on <= ? AND due_on >= ? ORDER BY due_on, remind_at, created_at`,
      params: [today, waitingCutoff],
    },
    waiting: {
      sql: `${DATED} AND status = 'open' AND ${notFocused}
            AND due_on < ? ORDER BY due_on`,
      params: [waitingCutoff],
    },
    anytime: {
      sql: `SELECT * FROM items WHERE ${LIVE} AND type = 'do' AND status = 'open' AND ${notFocused}
            AND due_on IS NULL ORDER BY created_at DESC`,
      params: [],
    },
    upcoming: {
      sql: `${DATED} AND status = 'open' AND ${notFocused}
            AND due_on > ? ORDER BY due_on, remind_at LIMIT 50`,
      params: [today],
    },
    someday: {
      sql: `SELECT * FROM items WHERE ${LIVE} AND type = 'do' AND status = 'someday' ORDER BY updated_at DESC`,
      params: [],
    },
    doneToday: {
      sql: `SELECT items.*, (SELECT title FROM plans WHERE plans.id = items.plan_id) AS plan_title FROM items
            WHERE ${LIVE} AND type IN ('do', 'plan_step') AND status = 'done'
            AND completed_at >= ? ORDER BY completed_at DESC`,
      params: [startOfTodayIso()],
    },
    buyCount: {
      sql: `SELECT count(*) AS n FROM items WHERE ${LIVE} AND type = 'buy' AND status = 'open' AND (due_on IS NULL OR due_on <= ?)`,
      params: [today],
    },
  };
};

/** `clearedAt`: "Clear checked" hides cart items checked before this moment (ISO), on this device. */
export const buyQueries = (today: string, clearedAt: string | null = null) => ({
  // Repeating Buy items wait off the list until their date comes round.
  open: {
    sql: `SELECT * FROM items WHERE ${LIVE} AND type = 'buy' AND status = 'open' AND (due_on IS NULL OR due_on <= ?) ORDER BY created_at`,
    params: [today],
  },
  comingBack: {
    sql: `SELECT * FROM items WHERE ${LIVE} AND type = 'buy' AND status = 'open' AND due_on > ? ORDER BY due_on`,
    params: [today],
  },
  inCart: {
    sql: `SELECT * FROM items WHERE ${LIVE} AND type = 'buy' AND status = 'done' AND completed_at >= ?
          ORDER BY completed_at DESC`,
    params: [clearedAt && clearedAt > startOfTodayIso() ? clearedAt : startOfTodayIso()],
  },
  groups: {
    sql: `SELECT list_group AS g, count(*) AS n FROM items WHERE ${LIVE} AND type = 'buy' AND trim(coalesce(list_group, '')) != ''
          GROUP BY lower(list_group) ORDER BY n DESC LIMIT 30`,
    params: [],
  },
  // Things bought often that aren't on the list right now.
  frequent: {
    sql: `SELECT title, count(*) AS n FROM items i WHERE ${LIVE} AND type = 'buy' AND status = 'done'
          AND NOT EXISTS (SELECT 1 FROM items o WHERE o.type = 'buy' AND o.status = 'open' AND o.deleted_at IS NULL
                          AND lower(o.title) = lower(i.title))
          GROUP BY lower(title) HAVING n >= 2 ORDER BY n DESC, max(completed_at) DESC LIMIT 8`,
    params: [],
  },
});

export const journalQueries = (sinceDate: string, onThisDay: string[] = []) => ({
  onThisDay: {
    sql: `SELECT * FROM journal_entries WHERE ${LIVE} AND entry_date IN (${onThisDay.map(() => '?').join(', ') || "''"}) ORDER BY entry_date DESC, created_at`,
    params: onThisDay,
  },
  entries: {
    sql: `SELECT * FROM journal_entries WHERE ${LIVE} AND entry_date >= ? ORDER BY entry_date DESC, created_at`,
    params: [sinceDate],
  },
  // Completed items by day, so every journal day shows its wins even with no writing.
  done: {
    sql: `SELECT id, title, completed_at FROM items WHERE ${LIVE} AND status = 'done' AND type IN ('do', 'plan_step')
          AND completed_at >= ? ORDER BY completed_at`,
    params: [sinceDate],
  },
});

export const planQueries = () => ({
  plans: {
    sql: `SELECT * FROM plans WHERE ${LIVE} AND archived_at IS NULL ORDER BY COALESCE(target_date, '9999'), created_at`,
    params: [],
  },
  archived: {
    sql: `SELECT * FROM plans WHERE ${LIVE} AND archived_at IS NOT NULL ORDER BY archived_at DESC`,
    params: [],
  },
  // Manual order first (position 1..n), then steps never reordered, oldest first.
  steps: {
    sql: `SELECT * FROM items WHERE ${LIVE} AND type = 'plan_step' AND status != 'let_go'
          ORDER BY position IS NULL, position, created_at`,
    params: [],
  },
});
