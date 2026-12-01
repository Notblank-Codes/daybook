import { useState } from 'react';
import { useQuery } from '@powersync/react';
import { planQueries } from '../data/queries';
import type { PlanRow } from '../data/schema';
import { ItemRow, type Row } from '../ui/ItemRow';
import { addPlanStep, setNextStep, softDelete } from '../data/actions';
import { friendlyDate } from '../core/dates';

type Plan = PlanRow & { id: string };

export function Plans() {
  const q = planQueries();
  const plans = useQuery<Plan>(q.plans.sql, q.plans.params).data;
  const steps = useQuery<Row>(q.steps.sql, q.steps.params).data;
  const [openId, setOpenId] = useState<string | null>(null);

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
            <li key={p.id} className="plan">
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
  return (
    <div className="plan-body">
      <ul className="list">
        {steps.map((s) => (
          <div key={s.id} className="step">
            <ItemRow item={s} showFocus={false} />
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
        <input className="step-input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Add a step…" />
      </form>
      <button className="link-danger small" onClick={() => softDelete('plans', plan.id)}>
        Delete plan
      </button>
    </div>
  );
}
