import { useEffect, useState } from 'react';
import { useStatus } from '@powersync/react';
import { SYNC_CONFIGURED } from '../data/config';
import { supabase } from '../data/supabase';
import { sendCode, verifyCode, signOut } from '../data/sync';

export function SyncPanel() {
  const status = useStatus();
  const [email, setEmail] = useState(() => localStorage.getItem('daybook.email') ?? '');
  const [code, setCode] = useState('');
  const [stage, setStage] = useState<'email' | 'code'>('email');
  const [user, setUser] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    supabase?.auth.getSession().then(({ data }) => setUser(data.session?.user.email ?? null));
    const sub = supabase?.auth.onAuthStateChange((_e, s) => setUser(s?.user.email ?? null));
    return () => sub?.data.subscription.unsubscribe();
  }, []);

  if (!SYNC_CONFIGURED) {
    return <p className="sub">Sync isn't switched on for this app yet. Everything is saved on this device.</p>;
  }

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setMsg('');
    try {
      await fn();
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (user) {
    const last = status.lastSyncedAt;
    return (
      <div>
        <p className="sub">
          Signed in as <b>{user}</b>. {status.connected ? 'Connected.' : 'Will sync when online.'}
          {last && ` Last synced ${last.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.`}
        </p>
        <button className="link-danger small" onClick={() => run(signOut)}>
          Sign out of sync on this device
        </button>
      </div>
    );
  }

  return (
    <form
      className="signin"
      onSubmit={(e) => {
        e.preventDefault();
        if (stage === 'email')
          run(async () => {
            localStorage.setItem('daybook.email', email.trim());
            await sendCode(email.trim());
            setStage('code');
            setMsg('Check your email for a 6-digit code.');
          });
        else run(() => verifyCode(email.trim(), code));
      }}
    >
      <p className="sub">Sign in once on each device to sync your lists between them. Nothing you've added is lost.</p>
      {stage === 'email' ? (
        <input type="email" inputMode="email" autoComplete="email" placeholder="Your email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      ) : (
        <input inputMode="numeric" autoComplete="one-time-code" placeholder="6-digit code" value={code} onChange={(e) => setCode(e.target.value)} required />
      )}
      <button className="btn" disabled={busy}>
        {stage === 'email' ? 'Email me a code' : 'Sign in'}
      </button>
      {stage === 'code' && (
        <button type="button" className="inline-link small" onClick={() => setStage('email')}>
          Use a different email
        </button>
      )}
      {msg && <p className="sub">{msg}</p>}
    </form>
  );
}
