import { useEffect, useMemo, useState } from 'react';
import { onOpen, takeOpen } from '../ui/nav';
import { useQuery } from '@powersync/react';
import { journalQueries } from '../data/queries';
import type { JournalRow } from '../data/schema';
import { addDays, daysBetween, longDate, toLocalDate, today, fromLocalDate } from '../core/dates';
import { addJournal, setJournalMood } from '../data/actions';
import { haptic } from '../ui/feedback';

type Entry = JournalRow & { id: string };
export const MOODS = ['😞', '😕', '😐', '🙂', '😄'];

const PROMPTS = [
  'What went well today?',
  'What drained you?',
  'One thing to remember about today.',
  'What made you smile?',
  'What are you grateful for?',
  'What would you do differently?',
  'Who did you enjoy talking to?',
];

export function promptFor(date: string): string {
  const d = fromLocalDate(date);
  const dayOfYear = Math.floor((d.getTime() - new Date(d.getFullYear(), 0, 0).getTime()) / 86_400_000);
  return PROMPTS[dayOfYear % PROMPTS.length];
}

export function Journal() {
  const t = today();
  const [days, setDays] = useState(30);
  // Opened from search: make sure that day is loaded, then scroll to it and flash it.
  const [jump, setJump] = useState<string | null>(() => takeOpen('journal'));
  useEffect(() => onOpen('journal', setJump), []);
  useEffect(() => {
    if (!jump) return;
    const need = daysBetween(jump, t) + 1;
    if (need > days) setDays(need);
    const done = setTimeout(() => setJump(null), 2000);
    return () => clearTimeout(done);
  }, [jump, days, t]);
  const since = addDays(t, -days);
  const q = journalQueries(since);
  const entries = useQuery<Entry>(q.entries.sql, q.entries.params).data;
  const done = useQuery<{ id: string; title: string; completed_at: string }>(q.done.sql, q.done.params).data;
  const [text, setText] = useState('');
  const [mood, setMood] = useState<number | null>(null);

  // Group by local day: written entries + what got done that day.
  const byDay = useMemo(() => {
    const map = new Map<string, { entries: Entry[]; done: string[] }>();
    const get = (d: string) => map.get(d) ?? (map.set(d, { entries: [], done: [] }), map.get(d)!);
    for (const e of entries) get(e.entry_date!).entries.push(e);
    for (const d of done) get(toLocalDate(new Date(d.completed_at))).done.push(d.title);
    return [...map.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1));
  }, [entries, done]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    await addJournal(text.trim(), mood);
    haptic();
    setText('');
    setMood(null);
  }

  return (
    <div className="screen">
      <header className="day-head">
        <h1>Journal</h1>
        <p className="sub prompt">{promptFor(t)}</p>
      </header>
      <form onSubmit={save} className="journal-form">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="One line is enough."
          rows={2}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) save(e);
          }}
        />
        <div className="mood-row">
          {MOODS.map((m, i) => (
            <button
              type="button"
              key={m}
              className={'mood' + (mood === i + 1 ? ' mood-on' : '')}
              onClick={() => setMood(mood === i + 1 ? null : i + 1)}
              aria-label={`Mood ${i + 1} of 5`}
            >
              {m}
            </button>
          ))}
          <button className="btn" type="submit" disabled={!text.trim()}>
            Save
          </button>
        </div>
      </form>

      {byDay.map(([day, v]) => (
        <article key={day} className={'jday' + (day === jump ? ' jday-flash' : '')} id={`j-${day}`} ref={day === jump ? (el) => el?.scrollIntoView({ block: 'center' }) : undefined}>
          <h2>{day === t ? 'Today' : longDate(day)}</h2>
          {v.entries.map((e) => (
            <p key={e.id} className="jentry">
              <button
                className="jmood"
                onClick={() => setJournalMood(e.id, e.mood ? (e.mood % 5) + 1 : 3)}
                aria-label="Change mood"
              >
                {e.mood ? MOODS[e.mood - 1] : '·'}
              </button>
              {e.text}
            </p>
          ))}
          {v.done.length > 0 && (
            <p className="jwins">
              <span>Done:</span> {v.done.join(' · ')}
            </p>
          )}
        </article>
      ))}
      {byDay.length > 0 && (
        <button className="fold" onClick={() => setDays(days + 60)}>
          Show older
        </button>
      )}
    </div>
  );
}
