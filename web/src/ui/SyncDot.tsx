import { useEffect, useState } from 'react';
import { useStatus } from '@powersync/react';
import { SYNC_CONFIGURED } from '../data/config';
import { supabase } from '../data/supabase';
import { db } from '../data/db';
import { SyncStatus, type SyncState } from '../ds/components';

/** Header sync indicator: Off, Synced, Syncing, Offline with N pending, Error. Tap opens Settings. */
export function SyncDot({ onClick }: { onClick: () => void }) {
  const status = useStatus();
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [online, setOnline] = useState(navigator.onLine);
  const [pending, setPending] = useState(0);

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

  // Count queued changes only while offline (cheap, local, no polling when online).
  useEffect(() => {
    if (online || !signedIn) return;
    let alive = true;
    const read = () => db.getUploadQueueStats().then((s) => alive && setPending(s.count)).catch(() => {});
    read();
    const t = setInterval(read, 4000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [online, signedIn]);

  const flow = status.dataFlowStatus;
  const err = flow?.uploadError ?? flow?.downloadError;
  let state: SyncState = { kind: 'synced' };
  if (!SYNC_CONFIGURED || signedIn === false) state = { kind: 'off' };
  else if (signedIn === null) state = { kind: 'syncing' };
  else if (!online) state = { kind: 'offline', pending };
  else if (err) state = { kind: 'error', detail: err.message.slice(0, 80) };
  else if (flow?.uploading || flow?.downloading || !status.connected || !status.hasSynced) state = { kind: 'syncing' };

  return <SyncStatus state={state} onClick={onClick} compact />;
}
