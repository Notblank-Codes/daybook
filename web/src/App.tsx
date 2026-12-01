import { useEffect, useState } from 'react';
import { Capture } from './ui/Capture';
import { Today } from './screens/Today';
import { Buy } from './screens/Buy';
import { Plans } from './screens/Plans';
import { Journal } from './screens/Journal';
import { Settings } from './screens/Settings';
import type { ItemKind } from './core/parse';
import { SyncDot } from './ui/SyncDot';
import { UndoToast } from './ui/UndoToast';
import { IconButton } from './ds/components';

type Tab = 'today' | 'buy' | 'plans' | 'journal';
const TABS: { id: Tab; label: string; icon: string; kind: ItemKind }[] = [
  { id: 'today', label: 'Today', icon: 'M12 3v2M12 19v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M3 12h2M19 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4M8 12a4 4 0 1 0 8 0a4 4 0 1 0-8 0', kind: 'do' },
  { id: 'buy', label: 'Buy', icon: 'M5 8h14l-1.2 11.2a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8zM9 8V6a3 3 0 0 1 6 0v2', kind: 'buy' },
  { id: 'plans', label: 'Plans', icon: 'M4 20l5-14 4 8 3-5 4 11zM4 20h16', kind: 'plan' },
  { id: 'journal', label: 'Journal', icon: 'M6 3h10a2 2 0 0 1 2 2v16l-3-2-3 2-3-2-3 2V5a2 2 0 0 1 0-2zM9 8h6M9 12h6', kind: 'journal' },
];

/** Read launch parameters: home screen shortcuts (?tab=buy) and the Android share sheet (?text=…). */
function readLaunch(): { tab: Tab; text?: string; focus: boolean } {
  const p = new URLSearchParams(location.search);
  const tab = (TABS.find((t) => t.id === p.get('tab'))?.id ?? 'today') as Tab;
  const shared = [p.get('title'), p.get('text'), p.get('url')].filter(Boolean).join(' ').trim();
  const text = p.get('add') || shared || undefined;
  if (location.search) history.replaceState(null, '', location.pathname);
  return { tab, text, focus: p.has('add') || p.has('capture') || !!shared };
}

const launch = readLaunch();

export default function App() {
  const [tab, setTab] = useState<Tab>(launch.tab);
  const [settings, setSettings] = useState(false);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [tab]);

  const current = TABS.find((t) => t.id === tab)!;

  if (settings) {
    return (
      <div className="app">
        <Settings close={() => setSettings(false)} />
        <UndoToast />
      </div>
    );
  }

  return (
    <div className="app">
      <div className="top">
        {/* Same structure on every tab: capture, sync status, menu. */}
        <Capture defaultKind={current.kind} autoFocus={launch.focus} initialText={launch.text} />
        <SyncDot onClick={() => setSettings(true)} />
        <IconButton icon="more" label="Settings" onClick={() => setSettings(true)} />
      </div>
      <main>
        {tab === 'today' && <Today goBuy={() => setTab('buy')} />}
        {tab === 'buy' && <Buy />}
        {tab === 'plans' && <Plans />}
        {tab === 'journal' && <Journal />}
      </main>
      <nav className="tabs">
        {TABS.map((t) => (
          <button key={t.id} className={'tab' + (t.id === tab ? ' tab-on' : '')} aria-current={t.id === tab ? 'page' : undefined} onClick={() => setTab(t.id)}>
            <span className="tab-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path d={t.icon} />
              </svg>
            </span>
            {t.label}
          </button>
        ))}
      </nav>
      <UndoToast />
    </div>
  );
}
