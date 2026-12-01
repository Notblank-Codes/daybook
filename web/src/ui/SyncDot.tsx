import { useEffect, useState } from 'react';
import { useStatus } from '@powersync/react';
import { SYNC_CONFIGURED } from '../data/config';
import { supabase } from '../data/supabase';

/** A small, quiet indicator. Never blocks anything. */
export function SyncDot({ onClick }: { onClick: () => void }) {
  const status = useStatus();
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [online, setOnline] = useState(navigator.onLine);

  useEffect(() => {
    supabase?.auth.getSession().then(({ data }) => setSignedIn(!!data.session));
    const sub = supabase?.auth.onAuthStateChange((_e, s) => setSignedIn(!!s));
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    addEventListener('online', on);
    addEventListener('offline', off);
    return () => {
      sub?.data.subscription.unsubscribe();
      removeEventListener('online', on);
      removeEventListener('offline', off);
    };
  }, []);

  if (!SYNC_CONFIGURED || signedIn === null) return null;

  let state: 'off' | 'offline' | 'syncing' | 'synced' = 'synced';
  let label = 'Synced';
  if (!signedIn) [state, label] = ['off', 'Sync is off. Tap to sign in'];
  else if (!online) [state, label] = ['offline', 'Offline. Changes are saved and will sync later'];
  else if (status.dataFlowStatus?.uploading || status.dataFlowStatus?.downloading || !status.connected)
    [state, label] = ['syncing', 'Syncing'];

  return (
    <button className={`sync-dot sync-${state}`} onClick={onClick} aria-label={label} title={label}>
      <span />
    </button>
  );
}
