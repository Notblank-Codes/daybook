// Capture parsing: deterministic rules, runs on the device, never blocks capture.
//
//   "b rice 2 bags"            -> Buy  { title: "rice", quantity: "2 bags" }
//   "buy eggs ₦2,500"          -> Buy  { title: "eggs", priceMinor: 250000 }
//   "j today was long but good"-> Journal
//   "p trip to Abuja in March" -> Plan { title: "trip to Abuja", targetDate: "YYYY-03-01" }
//   "call mum tomorrow 9am"    -> Do   { title: "call mum", dueOn: tomorrow, remindAt: 9am }
//   anything else              -> Do

import * as chrono from 'chrono-node';
import { toLocalDate } from './dates';

export type ItemKind = 'do' | 'buy' | 'plan' | 'journal';

export interface Parsed {
  kind: ItemKind;
  title: string;
  /** Local date 'YYYY-MM-DD' (Do: due date, Plan: target date). */
  dueOn?: string;
  /** ISO timestamp, only when a time of day was given. */
  remindAt?: string;
  quantity?: string;
  /** Price in kobo (minor units). */
  priceMinor?: number;
  mood?: number;
}

const PREFIXES: [RegExp, ItemKind][] = [
  [/^(?:b|buy|to\s*buy)\s*[:\-]?\s+/i, 'buy'],
  [/^(?:j|journal)\s*[:\-]?\s+/i, 'journal'],
  [/^(?:p|plan)\s*[:\-]?\s+/i, 'plan'],
  [/^(?:d|todo)\s*[:\-]?\s+/i, 'do'],
];

const MOODS = ['😞', '😕', '😐', '🙂', '😄'];

export function detectKind(raw: string): { kind: ItemKind; rest: string; explicit: boolean } {
  const text = raw.trim();
  for (const [re, kind] of PREFIXES) {
    const m = text.match(re);
    if (m) return { kind, rest: text.slice(m[0].length).trim(), explicit: true };
  }
  return { kind: 'do', rest: text, explicit: false };
}

export function parseCapture(raw: string, now: Date = new Date()): Parsed {
  const { kind, rest } = detectKind(raw);
  switch (kind) {
    case 'buy':
      return { kind, ...parseBuy(rest) };
    case 'journal':
      return { kind, ...parseJournal(rest) };
    case 'plan': {
      const { title, dueOn } = extractDate(rest, now, false);
      return { kind, title, dueOn };
    }
    default: {
      const { title, dueOn, remindAt } = extractDate(rest, now, true);
      return { kind: 'do', title, dueOn, remindAt };
    }
  }
}

/** Re-parse an existing capture as a different kind (used by the "change type" chip). */
export function reparseAs(raw: string, kind: ItemKind, now: Date = new Date()): Parsed {
  const { rest } = detectKind(raw);
  const prefix = { do: 'd', buy: 'b', plan: 'p', journal: 'j' }[kind];
  return parseCapture(`${prefix} ${rest}`, now);
}

// ---------- Do / Plan: natural language dates ----------

const CONNECTOR = /\s+(?:on|at|by|for|due|in|this|next)$/i;

export function extractDate(
  text: string,
  now: Date,
  allowTime: boolean,
): { title: string; dueOn?: string; remindAt?: string } {
  const results = chrono.parse(text, now, { forwardDate: true });
  const r = results.find((res) => isMeaningful(res.text));
  if (!r) return { title: tidy(text) };

  let before = text.slice(0, r.index).trimEnd();
  const after = text.slice(r.index + r.text.length);
  // Drop a dangling connector like "call mum on" / "trip to Abuja in".
  while (CONNECTOR.test(before)) before = before.replace(CONNECTOR, '');
  const title = tidy(`${before} ${after}`);
  if (!title) return { title: tidy(text) };

  const date = r.start.date();
  const hasTime = allowTime && r.start.isCertain('hour');
  return {
    title,
    dueOn: toLocalDate(date),
    remindAt: hasTime ? date.toISOString() : undefined,
  };
}

function isMeaningful(t: string): boolean {
  // Ignore bare numbers ("read chapter 5") and very short matches.
  return !/^\d+$/.test(t.trim()) && t.trim().length >= 2;
}

// ---------- Buy: quantity and price ----------

const UNITS =
  '(?:bags?|kg|kgs|g|grams?|l|litres?|liters?|ml|packs?|pkts?|packets?|pcs?|pieces?|bottles?|cans?|tins?|cartons?|crates?|dozens?|tubers?|loaf|loaves|bunch(?:es)?|sachets?|rolls?|box(?:es)?|paint\\s*buckets?|buckets?|derica|mudu|congo)';

export function parsePrice(text: string): { rest: string; priceMinor?: number } {
  const re = /(?:₦|\bngn\s*|\bn(?=\d)|@\s*)(\d[\d,]*(?:\.\d{1,2})?)(\s*k\b)?/i;
  const m = text.match(re);
  if (!m) return { rest: text };
  let naira = parseFloat(m[1].replace(/,/g, ''));
  if (m[2]) naira *= 1000;
  return {
    rest: tidy(text.slice(0, m.index) + ' ' + text.slice((m.index ?? 0) + m[0].length)),
    priceMinor: Math.round(naira * 100),
  };
}

export function parseBuy(text: string): { title: string; quantity?: string; priceMinor?: number } {
  let { rest, priceMinor } = parsePrice(text);
  // On a Buy line a bare "15k" or "2.5k" can only be a price (no unit is written like that).
  if (priceMinor == null) {
    const k = rest.match(/(?:^|\s)(\d+(?:[.,]\d+)?)\s?k(?=\s|$)/i);
    if (k) {
      priceMinor = Math.round(parseFloat(k[1].replace(',', '.')) * 1000 * 100);
      rest = tidy(rest.slice(0, k.index) + ' ' + rest.slice((k.index ?? 0) + k[0].length));
    }
  }
  let title = rest;
  let quantity: string | undefined;

  const xForm = title.match(/(?:^|\s)(?:x\s?(\d+)|(\d+)\s?x)(?=\s|$)/i);
  const trailing = title.match(new RegExp(`\\s(\\d+(?:\\.\\d+)?\\s*${UNITS}?)$`, 'i'));
  const leading = title.match(new RegExp(`^(\\d+(?:\\.\\d+)?\\s*${UNITS}?)\\s+(?:of\\s+)?`, 'i'));

  if (xForm) {
    quantity = xForm[1] ?? xForm[2];
    title = title.replace(xForm[0], ' ');
  } else if (trailing) {
    quantity = trailing[1].trim();
    title = title.slice(0, trailing.index);
  } else if (leading) {
    quantity = leading[1].trim();
    title = title.slice(leading[0].length);
  }
  title = tidy(title);
  if (!title) return { title: tidy(rest), priceMinor };
  return { title, quantity, priceMinor };
}

// ---------- Journal ----------

export function parseJournal(text: string): { title: string; mood?: number } {
  let title = text.trim();
  let mood: number | undefined;
  for (let i = 0; i < MOODS.length; i++) {
    if (title.endsWith(MOODS[i])) {
      mood = i + 1;
      title = title.slice(0, -MOODS[i].length).trim();
      break;
    }
  }
  return { title: title || text.trim(), mood };
}

function tidy(s: string): string {
  return s.replace(/\s+/g, ' ').replace(/^[\s,.-]+|[\s,-]+$/g, '').trim();
}

export function formatNaira(minor: number): string {
  const naira = minor / 100;
  return '₦' + naira.toLocaleString('en-NG', { maximumFractionDigits: naira % 1 ? 2 : 0 });
}
