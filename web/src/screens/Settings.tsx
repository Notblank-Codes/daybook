import { useEffect, useState } from 'react';
import { exportJson, exportMarkdown, importJson, saveFile } from '../data/export';
import { today } from '../core/dates';
import { SyncPanel } from '../ui/SyncPanel';
import { ClaudeConnector } from '../ui/ClaudeConnector';
import { SYNC_CONFIGURED } from '../data/config';
import { Segmented } from '../ds/components';
import { getThemePref, setThemePref, type ThemePref } from '../ds/theme';
import { listBackups } from '../data/migrations';
import { HabitSettings } from '../ui/HabitSettings';
import { AlertPermission } from '../ui/Reminders';

export function Settings({ close }: { close: () => void }) {
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [msg, setMsg] = useState('');
  const [theme, setTheme] = useState<ThemePref>(getThemePref());
  const [backups, setBackups] = useState<{ key: string; json: string }[]>([]);
  useEffect(() => {
    listBackups().then(setBackups).catch(() => setBackups([]));
  }, []);

  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersisted).catch(() => setPersisted(null));
  }, []);

  return (
    <div className="screen settings">
      <header className="day-head">
        <button className="inline-link back-link" onClick={close}>
          ← Back
        </button>
        <h1>Settings</h1>
      </header>

      <section>
        <h2>Appearance</h2>
        <Segmented
          label="Theme"
          value={theme}
          onChange={(v) => {
            setThemePref(v);
            setTheme(v);
          }}
          options={[
            { value: 'system', label: 'System' },
            { value: 'paper', label: 'Paper' },
            { value: 'night', label: 'Night' },
          ]}
        />
      </section>

      <section>
        <h2>Daily rituals</h2>
        <HabitSettings />
      </section>

      <section>
        <h2>Reminders</h2>
        <AlertPermission />
      </section>

      <section>
        <h2>Sync</h2>
        <SyncPanel />
      </section>

      {SYNC_CONFIGURED && (
        <section>
          <h2>Use with Claude</h2>
          <ClaudeConnector />
        </section>
      )}

      <section>
        <h2>Your data</h2>
        <div className="btn-col">
          <button className="btn" onClick={async () => saveFile(`daybook-${today()}.json`, await exportJson(), 'application/json')}>
            Export everything (JSON backup)
          </button>
          <button className="btn btn-quiet" onClick={async () => saveFile(`daybook-${today()}.md`, await exportMarkdown(), 'text/markdown')}>
            Export as Markdown
          </button>
          <label className="btn btn-quiet file-btn">
            Restore from a JSON backup
            <input
              type="file"
              accept="application/json,.json"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                try {
                  const n = await importJson(await f.text());
                  setMsg(`Restored ${n} records.`);
                } catch (err) {
                  setMsg(`Couldn't restore: ${(err as Error).message}`);
                }
              }}
            />
          </label>
        </div>
        {msg && <p className="sub">{msg}</p>}
        {backups.length > 0 && (
          <div className="backups">
            <p className="hint">Automatic backups taken on this device before an app update changed how data is stored:</p>
            {backups.map((b) => (
              <button key={b.key} className="btn btn-quiet" onClick={() => saveFile(`daybook-backup-${b.key.slice(0, 10)}.json`, b.json, 'application/json')}>
                Download backup from {new Date(b.key.split(' ')[0]).toLocaleString()}
              </button>
            ))}
          </div>
        )}
        <p className="hint">
          Storage protection: {persisted === null ? 'unknown' : persisted ? 'on (the phone will not clear it)' : 'standard. Add Daybook to your home screen for the safest storage.'}
        </p>
      </section>

      <section>
        <h2>Quick capture cheat sheet</h2>
        <ul className="cheats">
          <li><b>b</b> rice 2 bags ₦45k → Buy, with quantity and price</li>
          <li><b>j</b> long day but good 🙂 → Journal, with mood</li>
          <li><b>p</b> trip to Abuja in March → Plan</li>
          <li>call mum tomorrow 9am → Do, due tomorrow at 9am</li>
          <li>On the Buy and Plans tabs, plain text goes to that list.</li>
          <li>Tap the microphone on your keyboard to speak instead of typing.</li>
        </ul>
      </section>
      <p className="hint">Daybook M1 · {__BUILD_DATE__}</p>
    </div>
  );
}
