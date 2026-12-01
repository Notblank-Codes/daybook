import { useEffect, useState } from 'react';
import { exportJson, exportMarkdown, importJson, saveFile } from '../data/export';
import { today } from '../core/dates';

export function Settings({ close }: { close: () => void }) {
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersisted).catch(() => setPersisted(null));
  }, []);

  return (
    <div className="screen settings">
      <header className="day-head">
        <button className="inline-link" onClick={close}>
          ← Back
        </button>
        <h1>Settings</h1>
      </header>

      <section>
        <h2>Your data</h2>
        <p className="sub">Everything lives on this device. Sync between your phones and Mac arrives in the next update.</p>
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
