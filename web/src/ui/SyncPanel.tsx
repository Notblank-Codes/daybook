import { useEffect, useState } from 'react';
import { useStatus } from '@powersync/react';
import { SYNC_CONFIGURED } from '../data/config';
import { supabase } from '../data/supabase';
import { signIn, createAccount, signOut, sendReset, setNewPassword, friendlyAuthError, recovering } from '../data/sync';
import { Icon } from '../ds/icons';

function PasswordInput({ value, onChange, autoComplete, placeholder, minLength }: { value: string; onChange: (v: string) => void; autoComplete: string; placeholder: string; minLength?: number }) {
  const [show, setShow] = useState(false);
  return (
    <div className="pw">
      <input
        type={show ? 'text' : 'password'}
        autoComplete={autoComplete}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        placeholder={placeholder}
        aria-label={placeholder}
        minLength={minLength}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required
      />
      <button type="button" className="pw-toggle" aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show} onClick={() => setShow(!show)}>
        <Icon name={show ? 'eyeOff' : 'eye'} size={20} />
      </button>
    </div>
  );
}

type Mode = 'signin' | 'signup' | 'forgot' | 'sent' | 'newpw';

export function SyncPanel() {
  const status = useStatus();
  const [email, setEmail] = useState(() => localStorage.getItem('daybook.email') ?? '');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<Mode>(recovering ? 'newpw' : 'signin');
  const [user, setUser] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    supabase?.auth.getSession().then(({ data }) => setUser(data.session?.user.email ?? null));
    const sub = supabase?.auth.onAuthStateChange((_e, s) => setUser(s?.user.email ?? null));
    const r = () => setMode('newpw');
    addEventListener('daybook:recovery', r);
    return () => {
      sub?.data.subscription.unsubscribe();
      removeEventListener('daybook:recovery', r);
    };
  }, []);

  if (!SYNC_CONFIGURED) {
    return <p className="sub">Sync isn't switched on for this app yet. Everything is saved on this device.</p>;
  }

  async function run(fn: () => Promise<void>, then?: Mode) {
    setBusy(true);
    setMsg('');
    try {
      await fn();
      setPassword('');
      if (then) setMode(then);
    } catch (e) {
      setMsg(friendlyAuthError(e));
    } finally {
      setBusy(false);
    }
  }

  if (mode === 'newpw') {
    return (
      <form className="signin" onSubmit={(e) => (e.preventDefault(), run(() => setNewPassword(password), 'signin'))}>
        <p className="sub">Choose a new password for {user ?? 'your account'}. Your lists on this device stay as they are.</p>
        <PasswordInput value={password} onChange={setPassword} autoComplete="new-password" placeholder="New password (8+ characters)" minLength={8} />
        <button className="btn" disabled={busy}>
          {busy ? 'One moment…' : 'Save new password'}
        </button>
        {msg && <p className="sub form-msg">{msg}</p>}
      </form>
    );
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
        <p className="sub">Signing out only stops syncing. Everything stays on this device.</p>
      </div>
    );
  }

  if (mode === 'sent') {
    return (
      <div className="signin">
        <p className="sub">
          If <b>{email}</b> has a Daybook account, a reset link is on its way. Open it, choose a new password, then sign in here with it. On iPhone the link opens in Safari;
          that's fine.
        </p>
        <button type="button" className="inline-link small" onClick={() => setMode('signin')}>
          Back to sign in
        </button>
      </div>
    );
  }

  const forgot = mode === 'forgot';
  const signup = mode === 'signup';
  const go = (m: Mode) => (setMode(m), setMsg(''));
  return (
    <form
      className="signin"
      onSubmit={(e) => {
        e.preventDefault();
        const em = email.trim();
        localStorage.setItem('daybook.email', em);
        if (forgot) run(() => sendReset(em), 'sent');
        else if (signup) run(() => createAccount(em, password));
        else run(() => signIn(em, password));
      }}
    >
      <p className="sub">
        {forgot
          ? "Enter your email and we'll send a link to choose a new password."
          : signup
            ? "Make a free account to keep your lists safe and synced on all your devices. Everything you've already added comes with you."
            : "Sign in once on each device to sync your lists between them. Nothing you've added is lost."}
      </p>
      <input type="email" inputMode="email" autoComplete="email" autoCapitalize="none" placeholder="Your email" aria-label="Your email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      {!forgot && (
        <PasswordInput
          value={password}
          onChange={setPassword}
          autoComplete={signup ? 'new-password' : 'current-password'}
          placeholder={signup ? 'Choose a password (8+ characters)' : 'Password'}
          minLength={signup ? 8 : undefined}
        />
      )}
      <button className="btn" disabled={busy}>
        {busy ? 'One moment…' : forgot ? 'Send reset link' : signup ? 'Create account' : 'Sign in'}
      </button>
      {signup ? (
        <button type="button" className="inline-link small" onClick={() => go('signin')}>
          Already have an account? Sign in
        </button>
      ) : (
        <>
          {!forgot && (
            <button type="button" className="inline-link small" onClick={() => go('signup')}>
              New here? Create an account
            </button>
          )}
          <button type="button" className="inline-link small" onClick={() => go(forgot ? 'signin' : 'forgot')}>
            {forgot ? 'Back to sign in' : 'Forgot your password?'}
          </button>
        </>
      )}
      {msg && (
        <p className="sub form-msg" role="alert">
          {msg}
        </p>
      )}
    </form>
  );
}
