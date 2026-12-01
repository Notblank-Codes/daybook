// Morning and evening rituals: a small card on Today at the chosen time, opening a 60-second,
// three-step sheet. Skipping is always one tap and costs nothing.
import { useEffect, useState } from 'react';
import { useQuery } from '@powersync/react';
import { todayQueries } from '../data/queries';
import { addJournal, setFocus, setStatus, updateItem } from '../data/actions';
import { withUndo } from '../data/undo';
import { addDays, atTime, friendlyDate, timeOf, today } from '../core/dates';
import { Icon } from '../ds/icons';
import { MoodPicker } from '../ds/components';
import { haptic } from './feedback';
import type { Row } from './ItemRow';

export type Ritual = 'morning' | 'evening';
const FOCUS_CAP = 5;

export function RitualCard({ kind, onStart, onSkip }: { kind: Ritual; onStart: () => void; onSkip: () => void }) {
  const morning = kind === 'morning';
  return (
    <section className={'ritual-card ritual-' + kind} aria-label={morning ? 'Morning plan' : 'Evening wrap-up'}>
      <Icon name={morning ? 'sunrise' : 'moon'} size={24} />
      <div className="ritual-text">
        <p className="ritual-title">{morning ? 'Plan your day' : 'Wrap up the day'}</p>
        <p className="ritual-sub">{morning ? 'One minute: clear the Waiting room and pick your focus.' : "One minute: see what you did, write a line, move what's left."}</p>
      </div>
      <div className="ritual-actions">
        <button className="btn" onClick={onStart}>
          Start
        </button>
        <button className="link-quiet" onClick={onSkip}>
          Skip today
        </button>
      </div>
    </section>
  );
}

/** Move a row's date while keeping its time of day. */
const moveTo = (i: Row, d: string) => updateItem(i.id, { due_on: d, remind_at: i.remind_at ? atTime(d, timeOf(i.remind_at)) : null });

export function RitualSheet({ kind, onDone, onClose }: { kind: Ritual; onDone: () => void; onClose: () => void }) {
  const t = today();
  const q = todayQueries(t);
  const waiting = useQuery<Row>(q.waiting.sql, q.waiting.params).data;
  const focus = useQuery<Row>(q.focus.sql, q.focus.params).data;
  const due = useQuery<Row>(q.due.sql, q.due.params).data;
  const anytime = useQuery<Row>(q.anytime.sql, q.anytime.params).data;
  const done = useQuery<Row>(q.doneToday.sql, q.doneToday.params).data;
  const buyCount = useQuery<{ n: number }>(q.buyCount.sql, q.buyCount.params).data[0]?.n ?? 0;
  const [step, setStep] = useState(0);
  const [line, setLine] = useState('');
  const [mood, setMood] = useState<number | null>(null);
  const [wrote, setWrote] = useState(false);

  // Steps that have nothing to show are skipped, so a calm day is a 10-second ritual.
  const morningSteps = ['waiting', 'focus', 'start'].filter((s) => s !== 'waiting' || waiting.length > 0 || step > 0);
  const leftover = [...focus, ...due.filter((d) => d.due_on === t)];
  const eveningSteps = ['done', 'line', 'leftover'].filter((s) => s !== 'leftover' || leftover.length > 0 || step > 1);
  const steps = kind === 'morning' ? morningSteps : eveningSteps;
  const current = steps[Math.min(step, steps.length - 1)];
  const last = step >= steps.length - 1;

  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, [onClose]);

  const next = async () => {
    if (current === 'line' && line.trim() && !wrote) {
      await addJournal(line.trim(), mood);
      setWrote(true);
    }
    if (last) {
      haptic('done');
      onDone();
    } else setStep(step + 1);
  };

  const candidates = [...focus, ...due, ...anytime.slice(0, 12)];
  const seen = new Set<string>();
  const pickable = candidates.filter((i) => !seen.has(i.id) && seen.add(i.id));

  return (
    <div className="sheet-backdrop ritual-backdrop">
      <div className="sheet ritual-sheet" role="dialog" aria-modal="true" aria-label={kind === 'morning' ? 'Morning plan' : 'Evening wrap-up'}>
        <div className="ritual-top">
          <ol className="ritual-dots" aria-label={`Step ${step + 1} of ${steps.length}`}>
            {steps.map((s, i) => (
              <li key={s} className={i <= step ? 'on' : ''} />
            ))}
          </ol>
          <button className="link-quiet" onClick={onClose}>
            Close
          </button>
        </div>

        {current === 'waiting' && (
          <>
            <h2 className="ritual-h">Waiting room</h2>
            <p className="ritual-p">These slipped past their day. Decide each one. Letting go is fine.</p>
            {waiting.length === 0 && <p className="ritual-empty">All clear.</p>}
            <ul className="rt-list">
              {waiting.map((i) => (
                <li key={i.id}>
                  <span className="rt-title">{i.title}</span>
                  <span className="rt-meta">was {friendlyDate(i.due_on!)}</span>
                  <div className="rt-btns">
                    <button onClick={() => withUndo('items', i.id, `On Today: ${i.title}`, () => moveTo(i, t))}>Today</button>
                    <label className="rt-date">
                      Pick a date
                      <input type="date" min={t} onChange={(e) => e.target.value && withUndo('items', i.id, `Moved: ${i.title}`, () => moveTo(i, e.target.value))} />
                    </label>
                    <button onClick={() => withUndo('items', i.id, `Someday: ${i.title}`, () => setStatus(i.id, 'someday'))}>Someday</button>
                    <button onClick={() => withUndo('items', i.id, `Let go: ${i.title}`, () => setStatus(i.id, 'let_go'))}>Let go</button>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}

        {current === 'focus' && (
          <>
            <h2 className="ritual-h">Today's focus</h2>
            <p className="ritual-p">
              Pick up to {FOCUS_CAP}. {focus.length > 0 && <b>{focus.length} picked.</b>}
            </p>
            {pickable.length === 0 && <p className="ritual-empty">Nothing on your list yet. Add things with the box at the top any time.</p>}
            <ul className="pick">
              {pickable.map((i) => {
                const on = i.focused_on === t;
                return (
                  <li key={i.id}>
                    <button className={'pick-btn' + (on ? ' on' : '')} aria-pressed={on} onClick={() => (haptic(), setFocus(i.id, !on))}>
                      <Icon name="star" size={20} fill={on ? 'currentColor' : 'none'} />
                      <span>{i.title}</span>
                      {i.due_on && i.due_on !== t && <span className="pick-meta">{friendlyDate(i.due_on)}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
            {focus.length > FOCUS_CAP && <p className="nudge">That's a lot for one day. Five is plenty.</p>}
          </>
        )}

        {current === 'start' && (
          <>
            <h2 className="ritual-h">You're set</h2>
            <ul className="ritual-summary">
              <li>
                <Icon name="star" size={18} /> {focus.length ? `${focus.length} focus ${focus.length === 1 ? 'item' : 'items'}` : 'No focus picked, and that is fine'}
              </li>
              <li>
                <Icon name="today" size={18} /> {due.length} due today
              </li>
              {buyCount > 0 && (
                <li>
                  <Icon name="buy" size={18} /> {buyCount} on your Buy list
                </li>
              )}
            </ul>
          </>
        )}

        {current === 'done' && (
          <>
            <h2 className="ritual-h">{done.length ? `You did ${done.length} ${done.length === 1 ? 'thing' : 'things'} today` : 'A quiet day'}</h2>
            {done.length > 0 ? (
              <ul className="ritual-done">
                {done.map((d) => (
                  <li key={d.id}>
                    <Icon name="check" size={18} /> {d.title}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="ritual-p">Rest counts too.</p>
            )}
          </>
        )}

        {current === 'line' && (
          <>
            <h2 className="ritual-h">One line about today</h2>
            {wrote ? (
              <p className="ritual-p">Saved to your journal.</p>
            ) : (
              <>
                <textarea className="ritual-line" value={line} onChange={(e) => setLine(e.target.value)} placeholder="One line is enough." aria-label="One line about today" rows={2} />
                <MoodPicker value={mood} onChange={setMood} />
              </>
            )}
          </>
        )}

        {current === 'leftover' && (
          <>
            <h2 className="ritual-h">Still open</h2>
            <p className="ritual-p">Move them on, or leave them where they are.</p>
            {leftover.length === 0 && <p className="ritual-empty">Nothing left. Nice.</p>}
            <ul className="rt-list">
              {leftover.map((i) => (
                <li key={i.id}>
                  <span className="rt-title">{i.title}</span>
                  <div className="rt-btns">
                    <button
                      onClick={() =>
                        withUndo('items', i.id, `Tomorrow: ${i.title}`, async () => {
                          await moveTo(i, addDays(t, 1));
                          if (i.focused_on) await setFocus(i.id, false);
                        })
                      }
                    >
                      Tomorrow
                    </button>
                    <button onClick={() => withUndo('items', i.id, `Someday: ${i.title}`, () => setStatus(i.id, 'someday'))}>Someday</button>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}

        <div className="ritual-foot">
          {step > 0 ? (
            <button className="link-quiet" onClick={() => setStep(step - 1)}>
              Back
            </button>
          ) : (
            <span />
          )}
          <button className="btn" onClick={next}>
            {last ? (kind === 'morning' ? 'Start the day' : 'Good night') : current === 'line' && line.trim() && !wrote ? 'Save and continue' : 'Next'}
          </button>
        </div>
      </div>
    </div>
  );
}
