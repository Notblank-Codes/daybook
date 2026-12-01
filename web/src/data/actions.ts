// Every write in the app goes through here. All writes are local and instant.
import { db } from './db';
import type { Parsed, ItemKind } from '../core/parse';
import { today } from '../core/dates';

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
  await db.execute(
    `INSERT INTO items (id, type, title, status, due_on, remind_at, quantity, price_minor, currency, created_at, updated_at)
     VALUES (?, ?, ?, 'open', ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      parsed.kind,
      parsed.title,
      parsed.dueOn ?? null,
      parsed.remindAt ?? null,
      parsed.quantity ?? null,
      price,
      price != null ? 'NGN' : null,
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

/** Save the Buy editor. The category/store is remembered for this item name (see groupFor). */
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
