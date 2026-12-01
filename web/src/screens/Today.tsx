import { useEffect, useRef, useState } from 'react';
import { ProgressRing } from '../ds/components';
import { Icon } from '../ds/icons';
import { useQuery } from '@powersync/react';
import { todayQueries } from '../data/queries';
import { ItemRow, type Row } from '../ui/ItemRow';
import { ItemSheet } from '../ui/ItemSheet';
import { longDate, today, addDays } from '../core/dates';
import { setDue, setStatus, CAPTURE_COUNT_SQL } from '../data/actions';
import { withUndo } from '../data/undo';
import { isTodayEmpty, showCaptureHint } from '../core/today';
import { usePersistent } from '../ui/usePersistent';
import { useRitualHandled, useRitualPrefs, useStreak } from '../ui/useHabits';
import { RitualCard, RitualSheet, type Ritual } from '../ui/Rituals';
import { RecapCard, RecapSheet } from '../ui/Recap';
import { recapDue, ritualDue } from '../core/habits';

const FOCUS_CAP = 5;

export function greeting(h = new Date().getHours()) {
  return h < 5 ? 'Still up' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : h < 22 ? 'Good evening' : 'Good night';
}

export function Today({ goBuy }: { goBuy: () => void }) {
  const t = today();
  const q = todayQueries(t);
  const focus = useQuery<Row>(q.focus.sql, q.focus.params).data;
  const due = useQuery<Row>(q.due.sql, q.due.params).data;
  const waiting = useQuery<Row>(q.waiting.sql, q.waiting.params).data;
  const anytime = useQuery<Row>(q.anytime.sql, q.anytime.params).data;
  const upcoming = useQuery<Row>(q.upcoming.sql, q.upcoming.params).data;
  const someday = useQuery<Row>(q.someday.sql, q.someday.params).data;
  const done = useQuery<Row>(q.doneToday.sql, q.doneToday.params).data;
  const buyCount = useQuery<{ n: number }>(q.buyCount.sql, q.buyCount.params).data[0]?.n ?? 0;
  const captured = useQuery<{ n: number }>(CAPTURE_COUNT_SQL).data[0]?.n;

  const [open, setOpen] = useState<Row | null>(null);

  // Habit loop: streak, the ritual card at the chosen times, and the Sunday recap.
  const st = useStreak();
  const [prefs] = useRitualPrefs();
  const [handled, setHandled] = useRitualHandled();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);
  const ritualNow = ritualDue(now, prefs, handled, t);
  const [ritual, setRitual] = useState<Ritual | null>(null);
  const finishRitual = (k: Ritual) => {
    setHandled({ ...handled, [k]: t });
    setRitual(null);
  };
  const [recapSeen, setRecapSeen] = usePersistent<string | null>('recap.seen', null);
  const recapSunday = recapDue(t, recapSeen);
  const [recapOpen, setRecapOpen] = useState(false);
  const [showUpcoming, setShowUpcoming] = usePersistent('today.upcoming', false);
  const [showSomeday, setShowSomeday] = usePersistent('today.someday', false);
  const [showDone, setShowDone] = usePersistent('today.done', true);

  // Focus progress counts today's focus picks that are already done.
  const focusDone = done.filter((i) => i.focused_on === t).length;
  const focusTotal = focus.length + focusDone;
  const [celebrate, setCelebrate] = useState(false);
  const prevOpen = useRef<number | null>(null);
  useEffect(() => {
    // The last focus item just got done: a brief, quiet moment.
    if (prevOpen.current != null && prevOpen.current > 0 && focus.length === 0 && focusDone > 0) setCelebrate(true);
    prevOpen.current = focus.length;
  }, [focus.length, focusDone]);
  useEffect(() => {
    if (!celebrate) return;
    const id = setTimeout(() => setCelebrate(false), 2600);
    return () => clearTimeout(id);
  }, [celebrate]);

  const summary: string[] = [];
  if (focusTotal) summary.push(`${focusDone} of ${focusTotal} focus done`);
  else if (done.length) summary.push(`${done.length} done today`);
  if (st.days >= 2) summary.push(`${st.days}-day streak`);

  const nothingYet = isTodayEmpty({
    focus: focus.length, due: due.length, waiting: waiting.length, anytime: anytime.length,
    upcoming: upcoming.length, someday: someday.length, done: done.length,
  });

  return (
    <div className="screen">
      <header className="day-head today-head">
        <div>
          <p className="eyebrow">{longDate(t)}</p>
          <h1 className="greeting">{greeting()}</h1>
          <p className="sub day-summary">
            {summary.join(' · ')}
            {summary.length > 0 && buyCount > 0 && ' · '}
            {buyCount > 0 && (
              <button className="inline-link" onClick={goBuy}>
                {buyCount} on Buy list
              </button>
            )}
          </p>
        </div>
        {focusTotal > 0 && <ProgressRing done={focusDone} total={focusTotal} size={52} />}
      </header>
      {ritualNow && !ritual && <RitualCard kind={ritualNow} onStart={() => setRitual(ritualNow)} onSkip={() => finishRitual(ritualNow)} />}
      {recapSunday && !ritualNow && (
        <RecapCard sunday={recapSunday} onOpen={() => setRecapOpen(true)} onDismiss={() => setRecapSeen(recapSunday)} />
      )}
      {celebrate && (
        <p className="celebrate" role="status">
          ✦ Focus done. That's the day's real work. ✦
        </p>
      )}

      {nothingYet && (
        <div className="empty">
          <p>A clear day.</p>
          {captured != null && showCaptureHint(captured) ? (
            <p className="hint">
              Type anything above and press Enter. <b>b</b> rice 2 bags → Buy · <b>j</b> good day → Journal · <b>p</b> trip in March → Plan · call mum
              tomorrow 9am → Do
            </p>
          ) : (
            <p className="hint">Add anything above when it comes to mind.</p>
          )}
        </div>
      )}

      {focus.length > 0 && (
        <section>
          <h2>Focus</h2>
          <ul className="list">
            {focus.map((i) => (
              <ItemRow key={i.id} item={i} onOpen={setOpen} />
            ))}
          </ul>
          {focus.length > FOCUS_CAP && (
            <p className="nudge">That's {focus.length}. Five is usually plenty; the rest can wait without guilt.</p>
          )}
        </section>
      )}

      {due.length > 0 && (
        <section>
          <h2>Due today</h2>
          <ul className="list">
            {due.map((i) => (
              <ItemRow key={i.id} item={i} onOpen={setOpen} showDate={i.due_on !== t || !!i.remind_at} />
            ))}
          </ul>
        </section>
      )}

      {waiting.length > 0 && (
        <section className="waiting">
          <h2>Waiting room</h2>
          <p className="sub">These slipped by a few days. Pick what happens, no pressure.</p>
          <ul className="list">
            {waiting.map((i) => (
              <li key={i.id} className="triage">
                <button className="triage-title" onClick={() => setOpen(i)}>
                  {i.title}
                </button>
                <div className="triage-actions">
                  <button onClick={() => setDue(i.id, t)}>Today</button>
                  <button onClick={() => setDue(i.id, addDays(t, 7))}>Next week</button>
                  <button onClick={() => withUndo('items', i.id, `Moved to Someday: ${i.title}`, () => setStatus(i.id, 'someday'))}>Someday</button>
                  <button onClick={() => withUndo('items', i.id, `Let go: ${i.title}`, () => setStatus(i.id, 'let_go'))}>Let go</button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {anytime.length > 0 && (
        <section>
          <h2>Anytime</h2>
          <ul className="list">
            {anytime.map((i) => (
              <ItemRow key={i.id} item={i} onOpen={setOpen} />
            ))}
          </ul>
        </section>
      )}

      {upcoming.length > 0 && (
        <section>
          <button className="fold" aria-expanded={showUpcoming} onClick={() => setShowUpcoming(!showUpcoming)}>
            Coming up ({upcoming.length}) <Icon name={showUpcoming ? 'chevronDown' : 'chevronRight'} size={18} />
          </button>
          {showUpcoming && (
            <ul className="list">
              {upcoming.map((i) => (
                <ItemRow key={i.id} item={i} onOpen={setOpen} />
              ))}
            </ul>
          )}
        </section>
      )}

      {someday.length > 0 && (
        <section>
          <button className="fold" aria-expanded={showSomeday} onClick={() => setShowSomeday(!showSomeday)}>
            Someday ({someday.length}) <Icon name={showSomeday ? 'chevronDown' : 'chevronRight'} size={18} />
          </button>
          {showSomeday && (
            <ul className="list">
              {someday.map((i) => (
                <ItemRow key={i.id} item={i} onOpen={setOpen} />
              ))}
            </ul>
          )}
        </section>
      )}

      {done.length > 0 && (
        <section className="done-today">
          <button className="fold" aria-expanded={showDone} onClick={() => setShowDone(!showDone)}>
            Done today ({done.length}) <Icon name={showDone ? 'chevronDown' : 'chevronRight'} size={18} />
          </button>
          {showDone && (
            <ul className="list">
              {done.map((i) => (
                <ItemRow key={i.id} item={i} onOpen={setOpen} showFocus={false} showDate={false} />
              ))}
            </ul>
          )}
        </section>
      )}

      {open && <ItemSheet item={open} onClose={() => setOpen(null)} />}
      {ritual && <RitualSheet kind={ritual} onDone={() => finishRitual(ritual)} onClose={() => setRitual(null)} />}
      {recapOpen && recapSunday && (
        <RecapSheet
          sunday={recapSunday}
          onClose={() => {
            setRecapOpen(false);
            setRecapSeen(recapSunday);
          }}
        />
      )}
    </div>
  );
}
