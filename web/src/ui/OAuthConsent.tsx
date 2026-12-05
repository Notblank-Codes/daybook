import { useEffect, useState } from 'react';
import type { OAuthAuthorizationDetails } from '@supabase/supabase-js';
import { supabase } from '../data/supabase';
import { friendlyAuthError } from '../data/sync';

/**
 * /oauth/consent: the page Supabase sends you to when an app such as Claude asks to use
 * your Daybook. Sign in if needed, see who is asking and where you'll be sent back to,
 * then allow or deny. Loaded on demand, so the main app bundle doesn't grow.
 */
export default function OAuthConsent() {
  const id = new URLSearchParams(location.search).get('authorization_id');
  const [details, setDetails] = useState<OAuthAuthorizationDetails | null>(null);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [email, setEmail] = useState(() => localStorage.getItem('daybook.email') ?? '');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  async function load() {
    if (!supabase || !id) return;
    const { data: s } = await supabase.auth.getSession();
    setSignedIn(!!s.session);
    if (!s.session) return;
    const { data, error } = await supabase.auth.oauth.getAuthorizationDetails(id);
    if (error) return setMsg(friendlyAuthError(error));
    if ('authorization_id' in data) setDetails(data);
    else location.assign(data.redirect_url); // already allowed before
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function signIn(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setMsg('');
    const em = email.trim();
    localStorage.setItem('daybook.email', em);
    const { error } = await supabase.auth.signInWithPassword({ email: em, password });
    setBusy(false);
    if (error) return setMsg(friendlyAuthError(error));
    setPassword('');
    load();
  }

  async function decide(allow: boolean) {
    if (!supabase || !id) return;
    setBusy(true);
    const { data, error } = allow
      ? await supabase.auth.oauth.approveAuthorization(id, { skipBrowserRedirect: true })
      : await supabase.auth.oauth.denyAuthorization(id, { skipBrowserRedirect: true });
    if (error) {
      setBusy(false);
      return setMsg(friendlyAuthError(error));
    }
    location.assign(data.redirect_url);
  }

  let body: React.ReactNode;
  if (!supabase) body = <p className="sub">Sign-in isn't switched on for this copy of Daybook.</p>;
  else if (!id) body = <p className="sub">This link is missing its request. Start connecting again from the app that sent you here.</p>;
  else if (signedIn === false)
    body = (
      <form className="signin" onSubmit={signIn}>
        <p className="sub">Sign in to your Daybook account to continue.</p>
        <input type="email" inputMode="email" autoComplete="email" autoCapitalize="none" placeholder="Your email" aria-label="Your email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <input type="password" autoComplete="current-password" placeholder="Password" aria-label="Password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        <button className="btn" disabled={busy}>
          {busy ? 'One moment…' : 'Sign in'}
        </button>
      </form>
    );
  else if (details) {
    const back = hostOf(details.redirect_uri);
    body = (
      <div className="signin">
        <p>
          <b>{details.client.name || 'An app'}</b> wants to use your Daybook as <b>{details.user.email}</b>.
        </p>
        <p className="sub">
          It will be able to read and add to your to-dos, Buy list, plans and journal. You'll be sent back to <b>{back}</b>. Only allow this if you started it just now.
        </p>
        <button className="btn" disabled={busy} onClick={() => decide(true)}>
          Allow
        </button>
        <button className="btn btn-quiet" disabled={busy} onClick={() => decide(false)}>
          Deny
        </button>
      </div>
    );
  } else if (!msg) body = <p className="sub">One moment…</p>;

  return (
    <main className="consent">
      <h1>Connect to Daybook</h1>
      {body}
      {msg && (
        <p className="sub form-msg" role="alert">
          {msg}
        </p>
      )}
    </main>
  );
}

function hostOf(uri: string) {
  try {
    return new URL(uri).host;
  } catch {
    return uri;
  }
}
