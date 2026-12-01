import { useMemo } from 'react';
import { activeDaysPerWeek, DEFAULT_RITUALS, GRACE_PER_WEEK } from '../core/habits';
import { today } from '../core/dates';
import { useActivity, useRitualPrefs, useStreak } from './useHabits';

/** Settings: ritual times (on this device) and personal stats (local only). */
export function HabitSettings() {
  const [prefs, setPrefs] = useRitualPrefs();
  const active = useActivity();
  const st = useStreak();
  const weeks = useMemo(() => activeDaysPerWeek(active, today(), 8), [active]);
  const row = (k: 'morning' | 'evening', label: string, hint: string) => (
    <div className="frow">
      <input
        type="checkbox"
        className="frow-check"
        checked={!!prefs[k]}
        aria-label={`${label} on`}
        onChange={(e) => setPrefs({ ...prefs, [k]: e.target.checked ? DEFAULT_RITUALS[k] : null })}
      />
      <span className="frow-label">{label}</span>
      <div className="frow-ctl">
        <input type="time" value={prefs[k] ?? ''} disabled={!prefs[k]} aria-label={`${label} time`} onChange={(e) => e.target.value && setPrefs({ ...prefs, [k]: e.target.value })} />
      </div>
      <span className="frow-note">{hint}</span>
    </div>
  );
  return (
    <>
      <div className="sheet-rows">
        {row('morning', 'Morning plan', 'A card on Today from this time until noon.')}
        {row('evening', 'Evening wrap-up', 'A card on Today from this time until midnight.')}
      </div>
      <p className="sub">Both are always skippable. Notifications for them come with the Reminders update.</p>
      <h3 className="stats-h">Days you showed up, last 8 weeks</h3>
      <ol className="week-bars" aria-label="Active days per week">
        {weeks.map((w) => (
          <li key={w.monday} title={`Week of ${w.monday}: ${w.days} of 7 days`}>
            <span className="bar" style={{ height: `${(w.days / 7) * 100}%` }} />
            <span className="bar-n">{w.days}</span>
          </li>
        ))}
      </ol>
      <p className="sub">
        {st.days >= 1 ? `Current streak: ${st.days} ${st.days === 1 ? 'day' : 'days'}. ` : ''}
        {GRACE_PER_WEEK} missed days a week never break it{st.days >= 1 ? ` (${st.graceLeft} left this week)` : ''}. Counted on this device from your own data; nothing leaves it.
      </p>
    </>
  );
}
