import { useEffect, useMemo, useRef, useState } from 'react';
import { onOpen, takeOpen } from '../ui/nav';
import { useQuery } from '@powersync/react';
import { journalQueries } from '../data/queries';
import type { JournalRow } from '../data/schema';
import { addDays, daysBetween, longDate, toLocalDate, today, fromLocalDate } from '../core/dates';
import { groupByWeek, moodStrip, onThisDayDates, weekLabel, agoLabel } from '../core/journal';
import { MoodPicker, MOOD_NAMES } from '../ds/components';
import { withUndo } from '../data/undo';
import { addJournal, softDelete, updateJournal } from '../data/actions';
import { haptic } from '../ui/feedback';

type Entry = JournalRow & { id: string };
import { MOODS } from '../ds/components';
import { Icon } from '../ds/icons';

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

/** Entries longer than the list's few-line preview get a "Read all" hint; tapping opens the whole text. */
export function isLong(text: string | null | undefined): boolean {
  const t = text ?? '';
  return t.length > 220 || t.split('\n').length > 4;
}

/** Grow a textarea with its text, up to `max` px, then scroll inside it. */
export function useAutoGrow(ref: React.RefObject<HTMLTextAreaElement | null>, value: string, max?: () => number) {
  useEffect(() => {
    const a = ref.current;
    if (!a) return;
    a.style.height = 'auto';
    const limit = max?.() ?? Infinity;
    const h = a.scrollHeight + (a.offsetHeight - a.clientHeight); // include borders
    a.style.height = Math.min(h, limit) + 'px';
    a.style.overflowY = h > limit ? 'auto' : 'hidden';
  }, [ref, value, max]);
}
const editorMax = () => Math.max(160, Math.round((window.visualViewport?.height ?? innerHeight) * 0.6));
// On phones Return makes a new line (long entries need paragraphs); on a Mac keyboard Return saves.
const returnSaves = () => matchMedia('(pointer: fine)').matches;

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
  const past = useMemo(() => onThisDayDates(t), [t]);
  const q = journalQueries(since, past);
  const entries = useQuery<Entry>(q.entries.sql, q.entries.params).data;
  const done = useQuery<{ id: string; title: string; completed_at: string }>(q.done.sql, q.done.params).data;
  const memories = useQuery<Entry>(q.onThisDay.sql, q.onThisDay.params).data;
  const [text, setText] = useState('');
  const [mood, setMood] = useState<number | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  useAutoGrow(box, text, editorMax);
  const [editing, setEditing] = useState<Entry | null>(null);

  // Group by local day: written entries + what got done that day; then by week.
  const weeks = useMemo(() => {
    const map = new Map<string, { entries: Entry[]; done: string[] }>();
    const get = (d: string) => map.get(d) ?? (map.set(d, { entries: [], done: [] }), map.get(d)!);
    for (const e of entries) get(e.entry_date!).entries.push(e);
    for (const d of done) get(toLocalDate(new Date(d.completed_at))).done.push(d.title);
    return groupByWeek([...map.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)));
  }, [entries, done]);
  const strip = useMemo(() => moodStrip(entries, t, 14), [entries, t]);
  const hasMood = strip.some((d) => d.mood);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    await addJournal(text.trim(), mood);
    haptic();
    setText('');
    setMood(null);
  }

  return (
    <div className="screen journal">
      <header className="day-head">
        <h1>Journal</h1>
        <p className="sub prompt">{promptFor(t)}</p>
      </header>
      <form onSubmit={save} className="journal-form">
        <textarea
          ref={box}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="One line is enough."
          aria-label="Today's line"
          rows={2}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && returnSaves()) save(e);
          }}
        />
        <div className="mood-row">
          <MoodPicker value={mood} onChange={setMood} />
          <button className="btn" type="submit" disabled={!text.trim()}>
            Save
          </button>
        </div>
      </form>

      {hasMood && (
        <section className="mood-strip" aria-label="Mood, last two weeks">
          <h2>Last two weeks</h2>
          <ol>
            {strip.map((d) => (
              <li key={d.date} className={d.mood ? `ms-${d.mood}` : 'ms-none'} title={`${longDate(d.date)}${d.mood ? ': ' + MOOD_NAMES[d.mood - 1] : ''}`}>
                <button
                  disabled={!d.mood}
                  aria-label={`${longDate(d.date)}: ${d.mood ? MOOD_NAMES[d.mood - 1] : 'no mood'}`}
                  onClick={() => setJump(d.date)}
                >
                  <span className="ms-emoji" aria-hidden="true">
                    {d.mood ? MOODS[d.mood - 1] : ''}
                  </span>
                </button>
                <span className="ms-day" aria-hidden="true">
                  {'SMTWTFS'[fromLocalDate(d.date).getDay()]}
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {memories.length > 0 && (
        <section className="on-this-day" aria-label="On this day">
          <h2>
            <Icon name="sparkles" size={16} /> On this day
          </h2>
          {memories.map((m) => (
            <button key={m.id} className="memory" onClick={() => setEditing(m)} aria-label={`Open: ${m.text}`}>
              <span className="memory-when">{agoLabel(m.entry_date!, t)}</span>
              <span className="memory-text">
                {m.mood ? MOODS[m.mood - 1] + ' ' : ''}
                {m.text}
              </span>
            </button>
          ))}
        </section>
      )}

      {weeks.map((w) => (
        <section key={w.monday} className="jweek" aria-label={weekLabel(w.monday, t)}>
          <h2>{weekLabel(w.monday, t)}</h2>
          {w.days.map(([day, v]) => (
            <article
              key={day}
              className={'jday' + (day === jump ? ' jday-flash' : '')}
              id={`j-${day}`}
              ref={day === jump ? (el) => el?.scrollIntoView({ block: 'center' }) : undefined}
            >
              <h3>{day === t ? 'Today' : day === addDays(t, -1) ? 'Yesterday' : longDate(day)}</h3>
              {v.entries.map((e) => (
                <button key={e.id} className="jentry" onClick={() => setEditing(e)} aria-label={`Edit: ${e.text}`}>
                  <span className="jmood" aria-hidden="true">
                    {e.mood ? MOODS[e.mood - 1] : ''}
                  </span>
                  <span className="jbody">
                    <span className="jtext">{e.text}</span>
                    {isLong(e.text) && <span className="jmore">Read all</span>}
                  </span>
                </button>
              ))}
              {v.done.length > 0 && (
                <p className="jwins">
                  <span>Done:</span> {v.done.join(' · ')}
                </p>
              )}
            </article>
          ))}
        </section>
      ))}
      {weeks.length > 0 && (
        <button className="fold" onClick={() => setDays(days + 60)}>
          Show older
        </button>
      )}
      {editing && <EntrySheet entry={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function EntrySheet({ entry, onClose }: { entry: Entry; onClose: () => void }) {
  const [text, setText] = useState(entry.text ?? '');
  const [mood, setMood] = useState<number | null>(entry.mood ?? null);
  const [date, setDate] = useState(entry.entry_date ?? today());
  const area = useRef<HTMLTextAreaElement>(null);

  async function saveAndClose() {
    const f: { text?: string; mood?: number | null; entry_date?: string } = {};
    if (text.trim() && text.trim() !== entry.text) f.text = text.trim();
    if (mood !== (entry.mood ?? null)) f.mood = mood;
    if (date && date !== entry.entry_date) f.entry_date = date;
    if (Object.keys(f).length) await withUndo('journal_entries', entry.id, 'Entry updated', () => updateJournal(entry.id, f));
    onClose();
  }
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && saveAndClose();
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  });
  useAutoGrow(area, text);
  useEffect(() => {
    if (matchMedia('(pointer: fine)').matches) area.current?.focus();
  }, []);

  return (
    <div className="sheet-backdrop" onClick={saveAndClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label="Edit journal entry" onClick={(e) => e.stopPropagation()}>
        <textarea ref={area} className="entry-text" aria-label="Entry" value={text} onChange={(e) => setText(e.target.value)} rows={2} />
        <div className="sheet-rows">
          <div className="frow">
            <Icon name="sparkles" size={20} />
            <span className="frow-label">Mood</span>
            <div className="frow-ctl">
              <MoodPicker value={mood} onChange={setMood} />
            </div>
          </div>
          <div className="frow">
            <Icon name="calendar" size={20} />
            <span className="frow-label">Day</span>
            <div className="frow-ctl">
              <input type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} aria-label="Day" />
            </div>
          </div>
        </div>
        <div className="sheet-foot">
          <button
            className="link-danger"
            onClick={async () => {
              await withUndo('journal_entries', entry.id, 'Entry deleted', () => softDelete('journal_entries', entry.id));
              onClose();
            }}
          >
            Delete
          </button>
          <button className="btn" onClick={saveAndClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
