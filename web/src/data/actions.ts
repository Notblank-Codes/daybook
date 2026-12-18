// Every write in the app goes through here. All writes are local and instant.
import { db } from './db';
import type { Parsed, ItemKind } from '../core/parse';
import { atTime, timeOf, today } from '../core/dates';
import { doneMarker, formatRule, nextDue, parseRule } from '../core/recur';
import { positionWrites } from '../core/order';
import type { ItemRow as ItemRowFull } from './schema';

const now = () => new Date().toISOString();
export const newId = () => crypto.randomUUID();

export interface Captured {
  table: 'items' | 'plans' | 'journal_entries';
  id: string;
  parsed: Parsed;
  raw: string;
}

/** Save a parsed capture. Returns where it landed so the UI can offer "change type". */
export async function saveCapture(parsed: Parsed, raw: string): Promise<Captured> {
  const id = newId();
  const ts = now();
  if (parsed.kind === 'journal') {
    await db.execute(
      `INSERT INTO journal_entries (id, entry_date, text, mood, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`,
      [id, today(), parsed.title, parsed.mood ?? null, ts, ts],
    );
    return { table: 'journal_entries', id, parsed, raw };
  }
  if (parsed.kind === 'plan') {
    await db.execute(
      `INSERT INTO plans (id, title, target_date, created_at, updated_at) VALUES (?, ?, ?, ?, ?)`,
      [id, parsed.title, parsed.dueOn ?? null, ts, ts],
    );
    return { table: 'plans', id, parsed, raw };
  }
  let price = parsed.priceMinor ?? null;
  if (parsed.kind === 'buy' && price == null) price = await lastPrice(parsed.title);
  const group = parsed.kind === 'buy' ? await lastGroup(parsed.title) : null;
  await db.execute(
    `INSERT INTO items (id, type, title, status, due_on, remind_at, quantity, price_minor, currency, list_group, created_at, updated_at)
     VALUES (?, ?, ?, 'open', ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      parsed.kind,
      parsed.title,
      parsed.dueOn ?? null,
      parsed.remindAt ?? null,
      parsed.quantity ?? null,
      price,
      price != null ? 'NGN' : null,
      group,
      ts,
      ts,
    ],
  );
  return { table: 'items', id, parsed, raw };
}

/** Undo a capture completely (used by "change type" and Undo, seconds after capture). */
export async function discardCapture(c: Captured) {
  await softDelete(c.table, c.id);
}

export async function softDelete(table: Captured['table'], id: string) {
  const ts = now();
  await db.execute(`UPDATE ${table} SET deleted_at = ?, updated_at = ? WHERE id = ?`, [ts, ts, id]);
}

export async function setDone(id: string, done: boolean) {
  const ts = now();
  await db.execute(
    `UPDATE items SET status = ?, completed_at = ?, updated_at = ? WHERE id = ?`,
    [done ? 'done' : 'open', done ? ts : null, ts, id],
  );
}

export async function setFocus(id: string, on: boolean) {
  await db.execute(`UPDATE items SET focused_on = ?, status = CASE WHEN ? THEN 'open' ELSE status END, updated_at = ? WHERE id = ?`, [on ? today() : null, on ? 1 : 0, now(), id]);
}

export async function setStatus(id: string, status: 'open' | 'someday' | 'let_go') {
  await db.execute(`UPDATE items SET status = ?, updated_at = ? WHERE id = ?`, [status, now(), id]);
}

export async function setDue(id: string, dueOn: string | null) {
  // Moving the date clears an old reminder time; a new one comes from re-capture in M1.
  await db.execute(`UPDATE items SET due_on = ?, remind_at = NULL, status = 'open', updated_at = ? WHERE id = ?`, [dueOn, now(), id]);
}

export async function updateItemText(id: string, title: string) {
  await db.execute(`UPDATE items SET title = ?, updated_at = ? WHERE id = ?`, [title, now(), id]);
}

export async function setPrice(id: string, priceMinor: number | null) {
  await db.execute(`UPDATE items SET price_minor = ?, currency = ?, updated_at = ? WHERE id = ?`, [
    priceMinor,
    priceMinor != null ? 'NGN' : null,
    now(),
    id,
  ]);
}

/** Last price paid for an item with the same name, so prices are remembered. */
export async function lastPrice(title: string): Promise<number | null> {
  const row = await db.getOptional<{ price_minor: number }>(
    `SELECT price_minor FROM items WHERE type = 'buy' AND lower(title) = lower(?) AND price_minor IS NOT NULL
     AND deleted_at IS NULL ORDER BY updated_at DESC LIMIT 1`,
    [title.trim()],
  );
  return row?.price_minor ?? null;
}

/** Category or store last used for an item with this name, so Buy learns where things live. */
export async function lastGroup(title: string): Promise<string | null> {
  const row = await db.getOptional<{ list_group: string }>(
    `SELECT list_group FROM items WHERE type = 'buy' AND lower(title) = lower(?) AND trim(coalesce(list_group, '')) != ''
     AND deleted_at IS NULL ORDER BY updated_at DESC LIMIT 1`,
    [title.trim()],
  );
  return row?.list_group ?? null;
}

/** Re-add a frequent item to the Buy list (with its remembered price). */
export async function quickAddBuy(title: string) {
  return saveCapture({ kind: 'buy', title }, `b ${title}`);
}

export async function addPlanStep(planId: string, title: string) {
  const ts = now();
  await db.execute(
    `INSERT INTO items (id, type, title, status, plan_id, created_at, updated_at) VALUES (?, 'plan_step', ?, 'open', ?, ?, ?)`,
    [newId(), title, planId, ts, ts],
  );
}

export async function setNextStep(planId: string, itemId: string | null) {
  await db.execute(`UPDATE plans SET next_step_item_id = ?, updated_at = ? WHERE id = ?`, [itemId, now(), planId]);
}

export async function addJournal(text: string, mood: number | null, date = today()) {
  const ts = now();
  await db.execute(
    `INSERT INTO journal_entries (id, entry_date, text, mood, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`,
    [newId(), date, text, mood, ts, ts],
  );
}

export async function setJournalMood(id: string, mood: number | null) {
  await db.execute(`UPDATE journal_entries SET mood = ?, updated_at = ? WHERE id = ?`, [mood, now(), id]);
}

export type { ItemKind };

export interface BuyFields {
  title: string;
  quantity: string | null;
  unit: string | null;
  priceMinor: number | null;
  priceBasis: 'unit' | 'total';
  group: string | null;
}

/** Save the Buy editor. The category/store is remembered for this item name (see lastGroup). */
export async function updateBuy(id: string, f: BuyFields) {
  await db.execute(
    `UPDATE items SET title = ?, quantity = ?, unit = ?, price_minor = ?, currency = ?, price_basis = ?, list_group = ?, updated_at = ? WHERE id = ?`,
    [f.title, f.quantity, f.unit, f.priceMinor, f.priceMinor != null ? 'NGN' : null, f.priceBasis, f.group, now(), id],
  );
}

export async function renamePlan(id: string, title: string) {
  await db.execute(`UPDATE plans SET title = ?, updated_at = ? WHERE id = ?`, [title, now(), id]);
}

/** How many things have ever been captured (used to retire the syntax hint). */
export const CAPTURE_COUNT_SQL = `SELECT (SELECT count(*) FROM items WHERE type != 'plan_step') + (SELECT count(*) FROM plans) + (SELECT count(*) FROM journal_entries) AS n`;

/** Everything the full item editor can change. Only the fields passed are written. */
export interface ItemFields {
  title?: string;
  notes?: string | null;
  due_on?: string | null;
  remind_at?: string | null;
  remind_before?: number | null;
  recurrence_rule?: string | null;
  type?: 'do' | 'buy' | 'plan_step';
  plan_id?: string | null;
}
const ITEM_FIELDS = ['title', 'notes', 'due_on', 'remind_at', 'remind_before', 'recurrence_rule', 'type', 'plan_id'] as const;

export async function updateItem(id: string, f: ItemFields) {
  const cols = ITEM_FIELDS.filter((k) => k in f);
  if (!cols.length) return;
  await db.execute(`UPDATE items SET ${cols.map((c) => `${c} = ?`).join(', ')}, updated_at = ? WHERE id = ?`, [
    ...cols.map((c) => f[c] ?? null),
    now(),
    id,
  ]);
}

/**
 * Complete an item. A repeating one hands its rule to a fresh copy on the next date (so today's
 * done row stays in history, tagged with the series id). Once the rule's end date has passed no
 * copy is made. Returns the new copy, so undo can remove it.
 */
export async function completeItem(id: string): Promise<{ id: string; dueOn: string } | null> {
  const item = await db.getOptional<ItemRowFull>(`SELECT * FROM items WHERE id = ?`, [id]);
  const rule = parseRule(item?.recurrence_rule);
  if (!item || !rule) {
    await setDone(id, true);
    return null;
  }
  const ts = now();
  const series = rule.series ?? id;
  const nextOn = nextDue(rule, item.due_on, today());
  if (!nextOn) {
    await db.execute(`UPDATE items SET status = 'done', completed_at = ?, recurrence_rule = ?, updated_at = ? WHERE id = ?`, [ts, doneMarker(series), ts, id]);
    return null;
  }
  const nextRemind = item.remind_at ? atTime(nextOn, timeOf(item.remind_at)) : null;
  const copy = newId();
  await db.writeTransaction(async (tx) => {
    await tx.execute(`UPDATE items SET status = 'done', completed_at = ?, recurrence_rule = ?, updated_at = ? WHERE id = ?`, [ts, doneMarker(series), ts, id]);
    await tx.execute(
      `INSERT INTO items (id, type, title, notes, status, due_on, remind_at, remind_before, recurrence_rule, plan_id, list_group,
         price_minor, currency, quantity, unit, price_basis, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'open', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [copy, item.type, item.title, item.notes, nextOn, nextRemind, item.remind_before, formatRule({ ...rule, series }), item.plan_id,
        item.list_group, item.price_minor, item.currency, item.quantity, item.unit, item.price_basis, ts, ts],
    );
  });
  return { id: copy, dueOn: nextOn };
}

/** Done rows of a repeating to-do's series (older ones made before series ids: same title, no rule). */
export const seriesDoneSql = `SELECT id, completed_at FROM items WHERE deleted_at IS NULL AND status = 'done' AND type = ?
  AND (recurrence_rule = ? OR (recurrence_rule IS NULL AND title = ?)) ORDER BY completed_at`;

/**
 * Tick one day off a repeating to-do from its check-off grid. A past day just gets a done row in
 * the series. The day the open copy is due (or any day after it, up to today) also moves the open
 * copy on to its next date, as ticking it off in the list would; past the end date it is finished.
 * The open row keeps its id, so the editor stays open on it. Returns its new due date, or null.
 */
export async function markDay(id: string, day: string): Promise<{ dueOn: string | null; finished: boolean }> {
  const item = await db.getOptional<ItemRowFull>(`SELECT * FROM items WHERE id = ?`, [id]);
  const rule = parseRule(item?.recurrence_rule);
  if (!item || !rule) return { dueOn: item?.due_on ?? null, finished: false };
  const ts = now();
  const t = today();
  const series = rule.series ?? id;
  const doneAt = day === t ? ts : new Date(`${day}T12:00:00`).toISOString();
  const current = !item.due_on || item.due_on <= day;
  const nextOn = current ? nextDue(rule, item.due_on ?? day, t) : item.due_on;
  if (current && !nextOn) {
    await db.execute(`UPDATE items SET status = 'done', completed_at = ?, recurrence_rule = ?, updated_at = ? WHERE id = ?`, [doneAt, doneMarker(series), ts, id]);
    return { dueOn: null, finished: true };
  }
  await db.writeTransaction(async (tx) => {
    await tx.execute(
      `INSERT INTO items (id, type, title, status, due_on, completed_at, recurrence_rule, plan_id, created_at, updated_at)
       VALUES (?, ?, ?, 'done', ?, ?, ?, ?, ?, ?)`,
      [newId(), item.type, item.title, day, doneAt, doneMarker(series), item.plan_id, ts, ts],
    );
    const remind = current && item.remind_at && nextOn ? atTime(nextOn, timeOf(item.remind_at)) : item.remind_at;
    await tx.execute(
      `UPDATE items SET due_on = ?, remind_at = ?, focused_on = CASE WHEN ? THEN NULL ELSE focused_on END, recurrence_rule = ?, updated_at = ? WHERE id = ?`,
      [nextOn, remind, current ? 1 : 0, formatRule({ ...rule, series }), ts, id],
    );
  });
  return { dueOn: nextOn ?? null, finished: false };
}

export const activePlansSql = `SELECT id, title FROM plans WHERE deleted_at IS NULL AND archived_at IS NULL ORDER BY created_at`;

/** Save a new manual order for a plan's steps (only changed positions are written). */
export async function reorderSteps(ordered: { id: string; position?: number | null }[]) {
  const writes = positionWrites(ordered);
  if (!writes.length) return;
  const ts = now();
  await db.writeTransaction(async (tx) => {
    for (const w of writes) await tx.execute(`UPDATE items SET position = ?, updated_at = ? WHERE id = ?`, [w.position, ts, w.id]);
  });
}

export async function updatePlan(id: string, f: { title?: string; notes?: string | null; target_date?: string | null; archived_at?: string | null }) {
  const cols = (['title', 'notes', 'target_date', 'archived_at'] as const).filter((k) => k in f);
  if (!cols.length) return;
  await db.execute(`UPDATE plans SET ${cols.map((c) => `${c} = ?`).join(', ')}, updated_at = ? WHERE id = ?`, [...cols.map((c) => f[c] ?? null), now(), id]);
}

export async function updateJournal(id: string, f: { text?: string; mood?: number | null; entry_date?: string }) {
  const cols = (['text', 'mood', 'entry_date'] as const).filter((k) => k in f);
  if (!cols.length) return;
  await db.execute(`UPDATE journal_entries SET ${cols.map((c) => `${c} = ?`).join(', ')}, updated_at = ? WHERE id = ?`, [...cols.map((c) => f[c] ?? null), now(), id]);
}
