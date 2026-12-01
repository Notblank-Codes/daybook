// One-tap export of everything: JSON (complete, re-importable) and Markdown (readable).
import { db } from './db';
import { MOODS } from '../screens/Journal';
import { formatNaira } from '../core/parse';

const TABLES = ['items', 'plans', 'journal_entries'] as const;

export async function exportJson(): Promise<string> {
  const out: Record<string, unknown[]> = {};
  for (const t of TABLES) out[t] = await db.getAll(`SELECT * FROM ${t}`);
  return JSON.stringify({ app: 'daybook', version: 1, exported_at: new Date().toISOString(), ...out }, null, 2);
}

export async function exportMarkdown(): Promise<string> {
  type J = { entry_date: string; text: string; mood: number | null };
  type I = { type: string; title: string; status: string; due_on: string | null; completed_at: string | null; quantity: string | null; price_minor: number | null };
  const journal = await db.getAll<J>(
    `SELECT entry_date, text, mood FROM journal_entries WHERE deleted_at IS NULL ORDER BY entry_date DESC, created_at`,
  );
  const items = await db.getAll<I>(`SELECT * FROM items WHERE deleted_at IS NULL ORDER BY created_at`);
  const plans = await db.getAll<{ title: string; target_date: string | null }>(
    `SELECT title, target_date FROM plans WHERE deleted_at IS NULL`,
  );

  const lines: string[] = ['# Daybook export', '', `Exported ${new Date().toLocaleString()}`, '', '## Journal', ''];
  let day = '';
  for (const j of journal) {
    if (j.entry_date !== day) {
      day = j.entry_date;
      lines.push(`### ${day}`, '');
    }
    lines.push(`- ${j.mood ? MOODS[j.mood - 1] + ' ' : ''}${j.text}`);
  }
  const section = (title: string, rows: I[], fmt: (i: I) => string) => {
    if (!rows.length) return;
    lines.push('', `## ${title}`, '', ...rows.map(fmt));
  };
  section('Do (open)', items.filter((i) => i.type === 'do' && i.status === 'open'), (i) => `- [ ] ${i.title}${i.due_on ? ` (due ${i.due_on})` : ''}`);
  section('Buy (open)', items.filter((i) => i.type === 'buy' && i.status === 'open'), (i) =>
    `- [ ] ${i.title}${i.quantity ? ` ${i.quantity}` : ''}${i.price_minor != null ? ` ${formatNaira(i.price_minor)}` : ''}`,
  );
  section('Done', items.filter((i) => i.status === 'done' && i.type !== 'buy'), (i) => `- [x] ${i.title} (${i.completed_at?.slice(0, 10)})`);
  if (plans.length) lines.push('', '## Plans', '', ...plans.map((p) => `- ${p.title}${p.target_date ? ` (${p.target_date})` : ''}`));
  return lines.join('\n') + '\n';
}

/** Restore from a JSON export. Existing rows with the same id are replaced; nothing is deleted. */
export async function importJson(text: string): Promise<number> {
  const data = JSON.parse(text);
  if (data.app !== 'daybook') throw new Error('Not a Daybook export');
  let n = 0;
  await db.writeTransaction(async (tx) => {
    for (const t of TABLES) {
      for (const row of (data[t] ?? []) as Record<string, unknown>[]) {
        // PowerSync tables are views, so upsert by hand: update if present, else insert.
        const cols = Object.keys(row).filter((c) => c !== 'id' && /^[a-z_]+$/.test(c));
        const exists = await tx.getOptional(`SELECT id FROM ${t} WHERE id = ?`, [row.id]);
        if (exists) {
          await tx.execute(`UPDATE ${t} SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`, [
            ...cols.map((c) => row[c]),
            row.id,
          ]);
        } else {
          await tx.execute(`INSERT INTO ${t} (id, ${cols.join(', ')}) VALUES (?, ${cols.map(() => '?').join(', ')})`, [
            row.id,
            ...cols.map((c) => row[c]),
          ]);
        }
        n++;
      }
    }
  });
  return n;
}

export async function saveFile(name: string, content: string, type: string) {
  const file = new File([content], name, { type });
  // On phones, the share sheet lets you save to Files / Drive / Notes.
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name });
      return;
    } catch {
      /* cancelled or unsupported: fall back to download */
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
