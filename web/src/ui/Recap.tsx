// Sunday recap: a card on Today (Sunday, or Monday if missed) that opens the week in review.
// Can be shared as an image, drawn locally on a canvas; nothing is uploaded anywhere.
import { useEffect, useState } from 'react';
import { db } from '../data/db';
import { addDays, fromLocalDate, toLocalDate } from '../core/dates';
import { weeklyRecap, type Recap } from '../core/habits';
import { MOODS } from '../ds/components';
import { Icon } from '../ds/icons';
import { useActivity } from './useHabits';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const range = (a: string, b: string) => {
  const x = fromLocalDate(a);
  const y = fromLocalDate(b);
  return x.getMonth() === y.getMonth() ? `${x.getDate()} – ${y.getDate()} ${MONTHS[y.getMonth()]}` : `${x.getDate()} ${MONTHS[x.getMonth()]} – ${y.getDate()} ${MONTHS[y.getMonth()]}`;
};
const localDay = (iso: string) => toLocalDate(new Date(iso));

async function loadRecap(sunday: string, active: Set<string>): Promise<Recap> {
  const from = addDays(sunday, -6);
  // A day either side of the window in UTC, then filtered by local day in weeklyRecap.
  const lo = fromLocalDate(addDays(from, -1)).toISOString();
  const hi = fromLocalDate(addDays(sunday, 2)).toISOString();
  const done = await db.getAll<{ title: string; completed_at: string; focused_on: string | null; type: string }>(
    `SELECT title, completed_at, focused_on, type FROM items WHERE deleted_at IS NULL AND status = 'done' AND type IN ('do', 'plan_step')
     AND completed_at >= ? AND completed_at < ? ORDER BY completed_at`,
    [lo, hi],
  );
  const journal = await db.getAll<{ entry_date: string; mood: number | null }>(
    `SELECT entry_date, mood FROM journal_entries WHERE deleted_at IS NULL AND entry_date >= ? AND entry_date <= ?`,
    [from, sunday],
  );
  const prevJournal = await db.getAll<{ mood: number | null }>(
    `SELECT mood FROM journal_entries WHERE deleted_at IS NULL AND entry_date >= ? AND entry_date < ?`,
    [addDays(from, -7), from],
  );
  const prev = await db.getAll<{ completed_at: string }>(
    `SELECT completed_at FROM items WHERE deleted_at IS NULL AND status = 'done' AND type IN ('do', 'plan_step') AND completed_at >= ? AND completed_at < ?`,
    [fromLocalDate(addDays(from, -8)).toISOString(), fromLocalDate(addDays(from, 1)).toISOString()],
  );
  const prevFrom = addDays(from, -7);
  const prevDoneCount = prev.filter((p) => {
    const d = localDay(p.completed_at);
    return d >= prevFrom && d < from;
  }).length;
  return weeklyRecap(
    { done: done.map((d) => ({ title: d.title, completed_at: d.completed_at, focused: !!d.focused_on, type: d.type })), journal, prevJournal, prevDoneCount, active },
    sunday,
    localDay,
  );
}

export function RecapCard({ sunday, onOpen, onDismiss }: { sunday: string; onOpen: () => void; onDismiss: () => void }) {
  return (
    <section className="recap-card" aria-label="Your week">
      <Icon name="sparkles" size={22} />
      <div className="ritual-text">
        <p className="ritual-title">Your week, {range(addDays(sunday, -6), sunday)}</p>
        <p className="ritual-sub">A short look back.</p>
      </div>
      <div className="ritual-actions">
        <button className="btn" onClick={onOpen}>
          Open
        </button>
        <button className="link-quiet" onClick={onDismiss}>
          Not now
        </button>
      </div>
    </section>
  );
}

export function RecapSheet({ sunday, onClose }: { sunday: string; onClose: () => void }) {
  const active = useActivity();
  const [r, setR] = useState<Recap | null>(null);
  const [shared, setShared] = useState('');
  useEffect(() => {
    let live = true;
    loadRecap(sunday, active).then((x) => live && setR(x));
    return () => {
      live = false;
    };
  }, [sunday, active]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, [onClose]);

  async function share() {
    if (!r) return;
    const blob = await drawRecap(r);
    const file = new File([blob], `daybook-week-${r.to}.png`, { type: 'image/png' });
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: 'My week' });
        return;
      }
    } catch (e) {
      if ((e as Error).name === 'AbortError') return; // share sheet dismissed
      // Sharing files not allowed here: fall back to saving the image.
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    setShared('Saved the image to your downloads.');
  }

  const trend = r?.moodTrend === 'up' ? 'up from last week' : r?.moodTrend === 'down' ? 'down from last week' : r?.moodTrend === 'same' ? 'about the same' : '';
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet recap-sheet" role="dialog" aria-modal="true" aria-label="Your week" onClick={(e) => e.stopPropagation()}>
        <p className="recap-range">{range(addDays(sunday, -6), sunday)}</p>
        <h2 className="ritual-h">Your week</h2>
        {!r ? (
          <p className="ritual-p">Adding it up…</p>
        ) : (
          <>
            <dl className="recap-stats">
              <div>
                <dt>Done</dt>
                <dd>{r.done}</dd>
              </div>
              <div>
                <dt>Showed up</dt>
                <dd>
                  {r.activeDays}
                  <small> of 7 days</small>
                </dd>
              </div>
              <div>
                <dt>Journal</dt>
                <dd>
                  {r.journalDays}
                  <small> {r.journalDays === 1 ? 'day' : 'days'}</small>
                </dd>
              </div>
              <div>
                <dt>Mood</dt>
                <dd>
                  {r.mood ? MOODS[Math.round(r.mood) - 1] : '–'}
                  {trend && <small> {trend}</small>}
                </dd>
              </div>
            </dl>
            {r.topWin && (
              <p className="recap-win">
                <span>Top win</span>
                {r.topWin}
              </p>
            )}
            <p className="recap-obs">{r.observation}</p>
          </>
        )}
        {shared && (
          <p className="ritual-p" role="status">
            {shared}
          </p>
        )}
        <div className="sheet-foot">
          <button className="btn btn-quiet" onClick={share} disabled={!r}>
            <Icon name="send" size={18} /> Share as image
          </button>
          <button className="btn" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

/** Draw the recap as a 1080×1350 image with the app's fonts and Paper colours. */
async function drawRecap(r: Recap): Promise<Blob> {
  await document.fonts.ready;
  const c = document.createElement('canvas');
  c.width = 1080;
  c.height = 1350;
  const g = c.getContext('2d')!;
  const css = getComputedStyle(document.documentElement);
  const v = (n: string, f: string) => css.getPropertyValue(n).trim() || f;
  const bg = v('--ds-bg', '#f6f2ea');
  const ink = v('--ds-text-primary', '#24201b');
  const soft = v('--ds-text-secondary', '#5f574c');
  const accent = v('--ds-accent', '#2c7464');
  const serif = '"Newsreader Variable", Georgia, serif';
  const sans = '"Inter Variable", system-ui, sans-serif';
  g.fillStyle = bg;
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = accent;
  g.fillRect(0, 0, 18, c.height);
  g.fillStyle = soft;
  g.font = `600 34px ${sans}`;
  g.fillText(range(r.from, r.to).toUpperCase(), 96, 150);
  g.fillStyle = ink;
  g.font = `500 108px ${serif}`;
  g.fillText('My week', 96, 270);
  const stats: [string, string][] = [
    ['Done', String(r.done)],
    ['Showed up', `${r.activeDays}/7`],
    ['Journal days', String(r.journalDays)],
    ['Mood', r.mood ? MOODS[Math.round(r.mood) - 1] : '–'],
  ];
  stats.forEach(([label, value], i) => {
    const x = 96 + (i % 2) * 460;
    const y = 420 + Math.floor(i / 2) * 230;
    g.fillStyle = soft;
    g.font = `600 30px ${sans}`;
    g.fillText(label.toUpperCase(), x, y);
    g.fillStyle = ink;
    g.font = `600 110px ${sans}`;
    g.fillText(value, x, y + 120);
  });
  let y = 920;
  const wrap = (text: string, font: string, color: string, lh: number) => {
    g.font = font;
    g.fillStyle = color;
    let line = '';
    for (const w of text.split(' ')) {
      const test = line ? line + ' ' + w : w;
      if (g.measureText(test).width > 880 && line) {
        g.fillText(line, 96, y);
        y += lh;
        line = w;
      } else line = test;
    }
    if (line) g.fillText(line, 96, y);
    y += lh;
  };
  if (r.topWin) {
    wrap('TOP WIN', `600 30px ${sans}`, soft, 60);
    wrap(r.topWin, `500 56px ${serif}`, ink, 70);
    y += 30;
  }
  wrap(r.observation, `italic 400 46px ${serif}`, soft, 62);
  g.fillStyle = soft;
  g.font = `600 30px ${serif}`;
  g.fillText('Daybook', 96, 1270);
  return new Promise((res) => c.toBlob((b) => res(b!), 'image/png'));
}
