// Local search across everything. Plain SQL LIKE on the device's SQLite: no server, works offline,
// and is fast enough for tens of thousands of rows (results are capped per kind).
export type SearchFilter = 'all' | 'do' | 'buy' | 'plan' | 'journal';
export const SEARCH_LIMIT = 40;

export interface SearchHit {
  kind: 'do' | 'buy' | 'plan_step' | 'plan' | 'journal';
  id: string;
  title: string;
  detail: string | null; // notes, or the plan a step belongs to
  status: string | null;
  date: string | null; // due date, plan target, or journal day
  plan_id: string | null;
  sort: string;
}

/** Trimmed, single-spaced words. Empty means "no search". */
export function searchWords(q: string): string[] {
  return q.trim().toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6);
}

/** Escape % _ and \ so the user's text is matched literally. */
export function likeEscape(w: string): string {
  return '%' + w.replace(/[\\%_]/g, (c) => '\\' + c) + '%';
}

/** Every word must appear in one of the columns (AND across words, OR across columns). */
function match(cols: string[], words: string[]): { sql: string; params: string[] } {
  const parts: string[] = [];
  const params: string[] = [];
  for (const w of words) {
    parts.push('(' + cols.map((c) => `lower(coalesce(${c}, '')) LIKE ? ESCAPE '\\'`).join(' OR ') + ')');
    for (let i = 0; i < cols.length; i++) params.push(likeEscape(w));
  }
  return { sql: parts.join(' AND '), params };
}

/** One UNION query for the chosen filter. Open things first, then most recent. */
export function searchQuery(q: string, filter: SearchFilter): { sql: string; params: string[] } | null {
  const words = searchWords(q);
  if (!words.length) return null;
  const parts: string[] = [];
  const params: string[] = [];
  const add = (sql: string, p: string[]) => {
    parts.push(`SELECT * FROM (${sql} LIMIT ${SEARCH_LIMIT})`);
    params.push(...p);
  };
  const itemTypes = filter === 'all' ? ['do', 'plan_step', 'buy'] : filter === 'do' ? ['do'] : filter === 'buy' ? ['buy'] : filter === 'plan' ? ['plan_step'] : [];
  if (itemTypes.length) {
    const m = match(['i.title', 'i.notes', 'i.list_group'], words);
    add(
      `SELECT i.type AS kind, i.id, i.title, COALESCE(p.title, i.notes) AS detail, i.status, i.due_on AS date, i.plan_id,
         (CASE WHEN i.status IN ('open', 'someday') THEN '1' ELSE '0' END) || COALESCE(i.updated_at, '') AS sort
       FROM items i LEFT JOIN plans p ON p.id = i.plan_id
       WHERE i.deleted_at IS NULL AND i.status != 'let_go' AND i.type IN (${itemTypes.map(() => '?').join(', ')}) AND ${m.sql}
       ORDER BY sort DESC`,
      [...itemTypes, ...m.params],
    );
  }
  if (filter === 'all' || filter === 'plan') {
    const m = match(['title', 'notes'], words);
    add(
      `SELECT 'plan' AS kind, id, title, notes AS detail, CASE WHEN archived_at IS NULL THEN 'open' ELSE 'archived' END AS status,
         target_date AS date, id AS plan_id, '1' || COALESCE(updated_at, '') AS sort
       FROM plans WHERE deleted_at IS NULL AND ${m.sql} ORDER BY sort DESC`,
      m.params,
    );
  }
  if (filter === 'all' || filter === 'journal') {
    const m = match(['text'], words);
    add(
      `SELECT 'journal' AS kind, id, text AS title, NULL AS detail, NULL AS status, entry_date AS date, NULL AS plan_id,
         '0' || COALESCE(entry_date, '') AS sort
       FROM journal_entries WHERE deleted_at IS NULL AND ${m.sql} ORDER BY entry_date DESC`,
      m.params,
    );
  }
  return { sql: parts.join(' UNION ALL '), params };
}

/** Split text into plain and matched pieces for highlighting. */
export function highlight(text: string, q: string): { text: string; hit: boolean }[] {
  const words = searchWords(q);
  if (!words.length || !text) return [{ text, hit: false }];
  const re = new RegExp('(' + words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')', 'gi');
  return text
    .split(re)
    .filter((s) => s !== '')
    .map((s) => ({ text: s, hit: words.includes(s.toLowerCase()) }));
}

/** A short window of a long text around the first match (journal entries, notes). */
export function snippet(text: string, q: string, max = 120): string {
  if (text.length <= max) return text;
  const w = searchWords(q)[0];
  const at = w ? text.toLowerCase().indexOf(w) : -1;
  if (at < 0) return text.slice(0, max - 1).trimEnd() + '…';
  const start = Math.max(0, at - Math.floor(max / 3));
  const end = Math.min(text.length, start + max);
  return (start > 0 ? '…' : '') + text.slice(start, end).trim() + (end < text.length ? '…' : '');
}
