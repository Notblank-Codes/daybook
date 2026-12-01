// Local SQLite schema (PowerSync). Every table gets an implicit text `id` (UUID made on
// the device). All rows carry timestamps and a soft-delete `deleted_at`; sync never
// hard-deletes. `user_id` is filled in when sync arrives in M2.
//
// Note vs BRIEF.md data model: `due_at` is split into `due_on` (a local calendar date,
// 'YYYY-MM-DD') and `remind_at` (an ISO timestamp, only when a time was given), so
// "today" never shifts with time zones. `focused_on` marks an item as one of the day's
// focus picks (soft cap 5).

import { column, Schema, Table } from '@powersync/web';

const timestamps = {
  user_id: column.text,
  created_at: column.text,
  updated_at: column.text,
  deleted_at: column.text,
};

const items = new Table(
  {
    type: column.text, // do | buy | plan_step
    title: column.text,
    notes: column.text,
    status: column.text, // open | done | someday | let_go
    due_on: column.text,
    remind_at: column.text,
    remind_before: column.integer, // v3: minutes before remind_at; NULL = at the time, -1 = off
    completed_at: column.text,
    focused_on: column.text,
    plan_id: column.text,
    list_group: column.text,
    price_minor: column.integer,
    currency: column.text,
    quantity: column.text, // "2 bags"; v2 editor writes the number here and the unit in `unit`
    unit: column.text, // v2
    price_basis: column.text, // v2: 'unit' | 'total' (NULL = total, as M1 showed it)
    recurrence_rule: column.text,
    position: column.real, // v4: manual order of plan steps (1..n); NULL = not reordered
    ...timestamps,
  },
  {
    indexes: {
      by_type_status: ['type', 'status'],
      by_due: ['due_on'],
      by_completed: ['completed_at'],
      by_plan: ['plan_id'],
    },
  },
);

const plans = new Table({
  title: column.text,
  target_date: column.text,
  notes: column.text,
  next_step_item_id: column.text,
  archived_at: column.text,
  ...timestamps,
});

const journal_entries = new Table(
  {
    entry_date: column.text,
    text: column.text,
    mood: column.integer,
    photo_refs: column.text,
    prompt_id: column.text,
    ...timestamps,
  },
  { indexes: { by_date: ['entry_date'] } },
);

export const AppSchema = new Schema({ items, plans, journal_entries });

export type Database = (typeof AppSchema)['types'];
export type ItemRow = Database['items'];
export type PlanRow = Database['plans'];
export type JournalRow = Database['journal_entries'];
