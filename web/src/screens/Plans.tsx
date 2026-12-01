import { useEffect, useState } from 'react';
import { useQuery } from '@powersync/react';
import { planQueries } from '../data/queries';
import type { PlanRow } from '../data/schema';
import { ItemRow, type Row } from '../ui/ItemRow';
import { addPlanStep, setNextStep, softDelete, renamePlan } from '../data/actions';
import { withUndo } from '../data/undo';
import { ItemSheet } from '../ui/ItemSheet';
import { IconButton } from '../ds/components';
import { friendlyDate } from '../core/dates';
import { onOpen, takeOpen } from '../ui/nav';

type Plan = PlanRow & { id: string };

export function Plans() {
  const q = planQueries();
  const plans = useQuery<Plan>(q.plans.sql, q.plans.params).data;
  const steps = useQuery<Row>(q.steps.sql, q.steps.params).data;
  const [openId, setOpenId] = useState<string | null>(() => takeOpen('plan'));
  useEffect(() => onOpen('plan', setOpenId), []);
  useEffect(() => {
    if (openId) document.querySelector(`[data-plan="${openId}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [openId, plans.length]);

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
      <ul className="plans">
        {plans.map((p) => {
          const mine = steps.filter((s) => s.plan_id === p.id);
          const left = mine.filter((s) => s.status !== 'done').length;
          const next = mine.find((s) => s.id === p.next_step_item_id && s.status !== 'done');
          const isOpen = openId === p.id;
          return (
            <li key={p.id} className="plan" data-plan={p.id}>
              <button className="plan-head" onClick={() => setOpenId(isOpen ? null : p.id)}>
                <span className="item-title">{p.title}</span>
                <span className="item-meta">
                  {[p.target_date && friendlyDate(p.target_date), mine.length ? `${mine.length - left}/${mine.length} steps` : null]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
                {next && !isOpen && <span className="next">Next: {next.title}</span>}
              </button>
              {isOpen && <PlanBody plan={p} steps={mine} />}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function PlanBody({ plan, steps }: { plan: Plan; steps: Row[] }) {
  const [text, setText] = useState('');
  const [editing, setEditing] = useState<Row | null>(null);
  const [menu, setMenu] = useState(false);
  return (
    <div className="plan-body">
      <ul className="list">
        {steps.map((s) => (
          <div key={s.id} className="step">
            <ItemRow item={s} showFocus={false} onOpen={setEditing} />
            {s.status !== 'done' && (
              <button
                className={'next-pick' + (plan.next_step_item_id === s.id ? ' on' : '')}
                onClick={() => setNextStep(plan.id, plan.next_step_item_id === s.id ? null : s.id)}
              >
                {plan.next_step_item_id === s.id ? 'Next step' : 'Make next'}
              </button>
            )}
          </div>
        ))}
      </ul>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) addPlanStep(plan.id, text.trim());
          setText('');
        }}
      >
        <input className="step-input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Add a step…" aria-label={`Add a step to ${plan.title}`} />
      </form>
      {/* Destructive actions live behind the plan's menu, away from the step input. */}
      <div className="plan-foot">
        <IconButton icon="more" label={`More options for ${plan.title}`} onClick={() => setMenu(true)} />
      </div>
      {editing && <ItemSheet item={editing} onClose={() => setEditing(null)} />}
      {menu && <PlanMenu plan={plan} onClose={() => setMenu(false)} />}
    </div>
  );
}

function PlanMenu({ plan, onClose }: { plan: Plan; onClose: () => void }) {
  const [title, setTitle] = useState(plan.title ?? '');
  async function close() {
    if (title.trim() && title.trim() !== plan.title) await renamePlan(plan.id, title.trim());
    onClose();
  }
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && close();
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  });
  return (
    <div className="sheet-backdrop" onClick={close}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={`Options for ${plan.title}`}>
        <input className="sheet-title" aria-label="Plan name" value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && close()} />
        <div className="sheet-foot">
          <button
            className="link-danger"
            onClick={async () => {
              await withUndo('plans', plan.id, `Deleted plan: ${plan.title}`, () => softDelete('plans', plan.id));
              onClose();
            }}
          >
            Delete plan
          </button>
          <button className="btn" onClick={close}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
