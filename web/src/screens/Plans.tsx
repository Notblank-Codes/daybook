import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { useQuery } from '@powersync/react';
import { planQueries } from '../data/queries';
import type { PlanRow } from '../data/schema';
import { ItemRow, type Row } from '../ui/ItemRow';
import { addPlanStep, setNextStep, softDelete, reorderSteps, updatePlan, updateItem } from '../data/actions';
import { withUndo } from '../data/undo';
import { ItemSheet } from '../ui/ItemSheet';
import { PlanCard, ProgressBar } from '../ds/components';
import { Icon } from '../ds/icons';
import { friendlyDate, today } from '../core/dates';
import { dropIndex, moveItem, progress } from '../core/order';
import { onOpen, takeOpen } from '../ui/nav';
import { usePersistent } from '../ui/usePersistent';
import { haptic } from '../ui/feedback';

type Plan = PlanRow & { id: string };

export function Plans() {
  const q = planQueries();
  const plans = useQuery<Plan>(q.plans.sql, q.plans.params).data;
  const archived = useQuery<Plan>(q.archived.sql, q.archived.params).data;
  const steps = useQuery<Row>(q.steps.sql, q.steps.params).data;
  const [openId, setOpenId] = useState<string | null>(() => takeOpen('plan'));
  const [showArchived, setShowArchived] = usePersistent('fold.plansArchived', false);
  useEffect(() => onOpen('plan', setOpenId), []);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [openId]);

  const open = [...plans, ...archived].find((p) => p.id === openId);
  if (open) return <PlanDetail plan={open} steps={steps.filter((s) => s.plan_id === open.id)} onBack={() => setOpenId(null)} />;

  const card = (p: Plan) => {
    const mine = steps.filter((s) => s.plan_id === p.id);
    const done = mine.filter((s) => s.status === 'done').length;
    const next = mine.find((s) => s.id === p.next_step_item_id && s.status !== 'done');
    return (
      <li key={p.id} data-plan={p.id}>
        <PlanCard
          title={p.title ?? ''}
          date={p.target_date ? friendlyDate(p.target_date) : undefined}
          done={done}
          total={mine.length}
          next={next?.title ?? undefined}
          onOpen={() => setOpenId(p.id)}
        />
      </li>
    );
  };

  return (
    <div className="screen">
      <header className="day-head">
        <h1>Plans</h1>
        <p className="sub">Goals, trips and projects. Each can have one next step.</p>
      </header>
      {plans.length === 0 && (
        <div className="empty">
          <p>
            Type a plan above, like <i>trip to Abuja in March</i>.
          </p>
        </div>
      )}
      <ul className="plans">{plans.map(card)}</ul>
      {archived.length > 0 && (
        <>
          <button className="fold" aria-expanded={showArchived} onClick={() => setShowArchived(!showArchived)}>
            Archived ({archived.length}) <Icon name={showArchived ? 'chevronDown' : 'chevronRight'} size={18} />
          </button>
          {showArchived && <ul className="plans plans-archived">{archived.map(card)}</ul>}
        </>
      )}
    </div>
  );
}

function PlanDetail({ plan, steps, onBack }: { plan: Plan; steps: Row[]; onBack: () => void }) {
  const t = today();
  const [title, setTitle] = useState(plan.title ?? '');
  const [notes, setNotes] = useState(plan.notes ?? '');
  const [text, setText] = useState('');
  const [editing, setEditing] = useState<Row | null>(null);
  const [showDone, setShowDone] = usePersistent('fold.planDone', false);
  const notesRef = useRef<HTMLTextAreaElement>(null);

  const openSteps = steps.filter((s) => s.status !== 'done');
  const doneSteps = steps.filter((s) => s.status === 'done');
  const next = openSteps.find((s) => s.id === plan.next_step_item_id);
  const pct = progress(steps);
  const isArchived = !!plan.archived_at;

  useEffect(() => {
    const n = notesRef.current;
    if (n) {
      n.style.height = 'auto';
      n.style.height = n.scrollHeight + 'px';
    }
  }, [notes]);
  useEffect(() => {
    // Escape goes back to the list unless something else (a sheet, a field) has it.
    const k = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.querySelector('[role="dialog"]')) return;
      const a = document.activeElement;
      if (a instanceof HTMLInputElement || a instanceof HTMLTextAreaElement) return (a as HTMLElement).blur();
      onBack();
    };
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, [onBack]);

  const saveTitle = () => {
    const v = title.trim();
    if (v && v !== plan.title) updatePlan(plan.id, { title: v });
    else setTitle(plan.title ?? '');
  };
  const saveNotes = () => {
    const v = notes.trim() || null;
    if (v !== (plan.notes || null)) updatePlan(plan.id, { notes: v });
  };
  const sendToToday = (s: Row) =>
    withUndo('items', s.id, `On Today: ${s.title}`, () => updateItem(s.id, { due_on: t })).then(() => haptic());

  return (
    <div className="screen plan-detail">
      <button className="back-link plan-back" onClick={onBack}>
        <Icon name="chevronRight" size={18} className="flip" /> Plans
      </button>
      <input
        className="plan-title-input"
        aria-label="Plan name"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onBlur={saveTitle}
        onKeyDown={(e) => e.key === 'Enter' && (e.currentTarget as HTMLInputElement).blur()}
      />
      <div className="plan-meta">
        <label className="plan-date">
          <Icon name="calendar" size={18} />
          <span className="sr-only">Target date</span>
          <input type="date" value={plan.target_date ?? ''} onChange={(e) => updatePlan(plan.id, { target_date: e.target.value || null })} />
        </label>
        {isArchived && <span className="plan-badge">Archived</span>}
      </div>

      <div className="plan-progress">
        <ProgressBar value={pct} label={`${plan.title} progress`} />
        <span>{steps.length ? `${doneSteps.length} of ${steps.length} steps done` : 'No steps yet'}</span>
      </div>

      {next ? (
        <section className="next-card" aria-label="Next step">
          <span className="next-label">Next step</span>
          <button className="next-title" onClick={() => setEditing(next)}>
            {next.title}
          </button>
          {next.due_on === t ? (
            <span className="next-status">
              <Icon name="check" size={16} /> On Today
            </span>
          ) : (
            <button className="btn next-send" onClick={() => sendToToday(next)}>
              <Icon name="send" size={18} /> Send to Today
            </button>
          )}
        </section>
      ) : (
        openSteps.length > 0 && (
          <section className="next-card next-empty" aria-label="Next step">
            <span className="next-label">No next step yet</span>
            <button className="btn btn-quiet" onClick={() => setNextStep(plan.id, openSteps[0].id)}>
              Make “{openSteps[0].title}” next
            </button>
          </section>
        )
      )}

      <h2>Steps</h2>
      <StepList plan={plan} steps={openSteps} onOpen={setEditing} />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) addPlanStep(plan.id, text.trim());
          setText('');
        }}
      >
        <input className="step-input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Add a step…" aria-label={`Add a step to ${plan.title}`} />
      </form>

      {doneSteps.length > 0 && (
        <>
          <button className="fold" aria-expanded={showDone} onClick={() => setShowDone(!showDone)}>
            Done ({doneSteps.length}) <Icon name={showDone ? 'chevronDown' : 'chevronRight'} size={18} />
          </button>
          {showDone && (
            <ul className="list">
              {doneSteps.map((s) => (
                <ItemRow key={s.id} item={s} onOpen={setEditing} showFocus={false} />
              ))}
            </ul>
          )}
        </>
      )}

      <h2>Notes</h2>
      <textarea
        ref={notesRef}
        className="plan-notes"
        aria-label="Plan notes"
        placeholder="Anything worth keeping: links, budgets, who to call."
        rows={3}
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        onBlur={saveNotes}
      />

      <div className="plan-actions">
        <button
          className="btn btn-quiet"
          onClick={async () => {
            saveNotes();
            await withUndo('plans', plan.id, isArchived ? `Back in Plans: ${plan.title}` : `Archived: ${plan.title}`, () =>
              updatePlan(plan.id, { archived_at: isArchived ? null : new Date().toISOString() }),
            );
            if (!isArchived) onBack();
          }}
        >
          <Icon name="archive" size={18} /> {isArchived ? 'Unarchive' : 'Archive plan'}
        </button>
        <button
          className="link-danger"
          onClick={async () => {
            await withUndo('plans', plan.id, `Deleted plan: ${plan.title}`, () => softDelete('plans', plan.id));
            onBack();
          }}
        >
          Delete plan
        </button>
      </div>

      {editing && <ItemSheet item={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

/** Open steps, reorderable by dragging the grip (mouse or touch) or with Alt+Arrow keys on the grip. */
function StepList({ plan, steps, onOpen }: { plan: Plan; steps: Row[]; onOpen: (r: Row) => void }) {
  const list = useRef<HTMLUListElement>(null);
  const [drag, setDrag] = useState<{ id: string; from: number; to: number; dy: number; y0: number; middles: number[]; h: number } | null>(null);
  const [said, setSaid] = useState('');

  const commit = (from: number, to: number) => {
    if (from === to) return;
    reorderSteps(moveItem(steps, from, to));
    haptic();
    setSaid(`Moved to position ${to + 1} of ${steps.length}`);
  };

  const down = (e: RPointerEvent, i: number) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const rows = [...(list.current?.children ?? [])] as HTMLElement[];
    const rects = rows.map((r) => r.getBoundingClientRect());
    setDrag({ id: steps[i].id, from: i, to: i, dy: 0, y0: e.clientY, middles: rects.map((r) => r.top + r.height / 2), h: rects[i].height });
  };
  const move = (e: RPointerEvent) => {
    if (!drag) return;
    const dy = e.clientY - drag.y0;
    const others = drag.middles.filter((_, j) => j !== drag.from);
    const to = dropIndex(drag.middles[drag.from] + dy, others);
    setDrag({ ...drag, dy, to });
  };
  const up = () => {
    if (!drag) return;
    commit(drag.from, drag.to);
    setDrag(null);
  };

  const shift = (i: number) => {
    if (!drag) return 0;
    if (i === drag.from) return drag.dy;
    if (drag.from < drag.to && i > drag.from && i <= drag.to) return -drag.h;
    if (drag.from > drag.to && i < drag.from && i >= drag.to) return drag.h;
    return 0;
  };

  if (!steps.length) return <p className="sub steps-empty">Break it into small steps. The first one is often the hardest.</p>;
  return (
    <>
      <ul className={'list steps' + (drag ? ' steps-dragging' : '')} ref={list}>
        {steps.map((s, i) => {
          const isNext = plan.next_step_item_id === s.id;
          return (
            <li
              key={s.id}
              className={'step' + (drag?.id === s.id ? ' step-lifted' : '')}
              style={drag ? { transform: `translateY(${shift(i)}px)` } : undefined}
            >
              <button
                className="grip"
                aria-label={`Reorder ${s.title}. Use Alt and the arrow keys.`}
                onPointerDown={(e) => down(e, i)}
                onPointerMove={move}
                onPointerUp={up}
                onPointerCancel={() => setDrag(null)}
                onKeyDown={(e) => {
                  if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
                  e.preventDefault();
                  const to = Math.max(0, Math.min(steps.length - 1, i + (e.key === 'ArrowUp' ? -1 : 1)));
                  commit(i, to);
                  requestAnimationFrame(() => (list.current?.children[to]?.querySelector('.grip') as HTMLElement | null)?.focus());
                }}
              >
                <Icon name="grip" size={18} />
              </button>
              <ul className="step-row">
                <ItemRow item={s} onOpen={onOpen} showFocus={false} />
              </ul>
              <button
                className={'next-pick' + (isNext ? ' on' : '')}
                aria-pressed={isNext}
                onClick={() => setNextStep(plan.id, isNext ? null : s.id)}
              >
                {isNext ? 'Next' : 'Make next'}
              </button>
            </li>
          );
        })}
      </ul>
      <span className="sr-only" aria-live="polite">
        {said}
      </span>
    </>
  );
}
