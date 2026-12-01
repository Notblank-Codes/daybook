// Live habit data for the UI: which days had any activity (from the data itself, so it syncs and
// needs no extra storage), the streak, and the ritual settings (on this device).
import { useMemo } from 'react';
import { useQuery } from '@powersync/react';
import { addDays, toLocalDate, today } from '../core/dates';
import { DEFAULT_RITUALS, streak, type RitualPrefs } from '../core/habits';
import { usePersistent } from './usePersistent';

// Hour buckets keep this small even with 10k+ items; the local day is worked out in JS.
const ACTIVITY_SQL = `
  SELECT DISTINCT substr(t, 1, 13) AS h FROM (
    SELECT created_at AS t FROM items WHERE created_at >= ?1
    UNION ALL SELECT completed_at FROM items WHERE completed_at >= ?1
    UNION ALL SELECT created_at FROM journal_entries WHERE created_at >= ?1
    UNION ALL SELECT created_at FROM plans WHERE created_at >= ?1
  ) WHERE t IS NOT NULL`;

export function useActivity(days = 400): Set<string> {
  const since = useMemo(() => new Date(Date.now() - days * 86_400_000).toISOString(), [days]);
  const rows = useQuery<{ h: string }>(ACTIVITY_SQL, [since]).data;
  const entryDays = useQuery<{ d: string }>(`SELECT DISTINCT entry_date AS d FROM journal_entries WHERE deleted_at IS NULL AND entry_date >= ?`, [
    addDays(today(), -days),
  ]).data;
  return useMemo(() => {
    const s = new Set<string>();
    for (const r of rows) s.add(toLocalDate(new Date(r.h.length === 13 ? r.h + ':00:00Z' : r.h)));
    for (const r of entryDays) s.add(r.d);
    return s;
  }, [rows, entryDays]);
}

export function useStreak() {
  const active = useActivity();
  return useMemo(() => streak(active, today()), [active]);
}

export function useRitualPrefs() {
  return usePersistent<RitualPrefs>('ritual.prefs', DEFAULT_RITUALS);
}

export function useRitualHandled() {
  return usePersistent<{ morning?: string; evening?: string }>('ritual.handled', {});
}
