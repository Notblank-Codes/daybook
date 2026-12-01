import { useEffect, useState } from 'react';
import { useStatus } from '@powersync/react';
import { SYNC_CONFIGURED } from '../data/config';
import { supabase } from '../data/supabase';
import { signIn, createAccount, signOut } from '../data/sync';

export function SyncPanel() {
  const status = useStatus();
  const [email, setEmail] = useState(() => localStorage.getItem('daybook.email') ?? '');
  const [password, setPassword] = useState('');
  const [creating, setCreating] = useState(false);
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
      setPassword('');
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
        const em = email.trim();
        localStorage.setItem('daybook.email', em);
        run(() => (creating ? createAccount(em, password) : signIn(em, password)));
      }}
    >
      <p className="sub">
        {creating
          ? 'Create your Daybook account once. Then sign in with it on each device.'
          : "Sign in once on each device to sync your lists between them. Nothing you've added is lost."}
      </p>
      <input type="email" inputMode="email" autoComplete="email" placeholder="Your email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      <input
        type="password"
        autoComplete={creating ? 'new-password' : 'current-password'}
        placeholder={creating ? 'Choose a password (8+ characters)' : 'Password'}
        minLength={creating ? 8 : undefined}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        required
      />
      <button className="btn" disabled={busy}>
        {busy ? 'One moment…' : creating ? 'Create account' : 'Sign in'}
      </button>
      <button type="button" className="inline-link small" onClick={() => { setCreating(!creating); setMsg(''); }}>
        {creating ? 'I already have an account' : 'First time? Create your account'}
      </button>
      {msg && <p className="sub">{msg}</p>}
    </form>
  );
}
