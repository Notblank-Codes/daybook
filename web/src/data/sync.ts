import { db } from './db';
import { supabase } from './supabase';
import { Connector } from './connector';
import { POWERSYNC_URL } from './config';

let started = false;

const LAST_USER = 'daybook.syncUser';

/** Start syncing if signed in. Safe to call many times. */
export async function startSync() {
  if (!supabase || started) return;
  const { data } = await supabase.auth.getSession();
  if (!data.session) return;
  started = true;
  await clearIfOtherAccount(data.session.user.id);
  await db.connect(new Connector(supabase, POWERSYNC_URL!));
}

/**
 * Daybook is open to anyone now, so a device can change hands. If this device last
 * synced with a different account, wipe the local copy before connecting, so that
 * person's lists never show here or upload into the new account. Lists made before
 * any sign-in (local only) are kept and upload into the first account.
 */
async function clearIfOtherAccount(userId: string) {
  const last = localStorage.getItem(LAST_USER);
  if (last && last !== userId) await db.disconnectAndClear();
  localStorage.setItem(LAST_USER, userId);
}

export async function stopSync() {
  started = false;
  await db.disconnect();
}

/** True after opening a password-reset link, until a new password is saved. */
export let recovering = false;

export function watchAuth() {
  supabase?.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_IN') startSync();
    if (event === 'SIGNED_OUT') stopSync();
    if (event === 'PASSWORD_RECOVERY') {
      recovering = true;
      dispatchEvent(new Event('daybook:recovery'));
    }
  });
}

/** Email a reset link. It opens Daybook in the browser, where you choose a new password. */
export async function sendReset(email: string) {
  if (!supabase) throw new Error('Sync is not set up yet');
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: location.origin + '/' });
  if (error) throw error;
}

export async function setNewPassword(password: string) {
  if (!supabase) throw new Error('Sync is not set up yet');
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw error;
  recovering = false;
  await startSync();
}

/** Plain words for the errors people actually hit. */
export function friendlyAuthError(e: unknown): string {
  const m = (e as Error)?.message ?? String(e);
  if (/invalid login credentials/i.test(m)) return "That email and password don't match. Check for typos, or reset your password.";
  if (/rate limit|too many/i.test(m)) return 'Too many tries for now. Wait a few minutes and try again.';
  if (/signups? not allowed|signup is disabled/i.test(m)) return "New accounts aren't open yet. Sign in if you already have one.";
  if (/already registered|already exists/i.test(m)) return 'That email already has an account. Tap Sign in instead.';
  if (/invalid.*email|email.*invalid/i.test(m)) return 'That email address looks wrong. Check it and try again.';
  if (/same.*password|different from the old/i.test(m)) return 'Choose a password different from your old one.';
  if (/password should be at least|weak/i.test(m)) return 'Use at least 8 characters.';
  if (/failed to fetch|network/i.test(m)) return "Can't reach the server. Check your connection; your data is safe on this device.";
  return m;
}

/** Sign in with email and password. The session then lasts until you sign out. */
export async function signIn(email: string, password: string) {
  if (!supabase) throw new Error('Sync is not set up yet');
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  await startSync();
}

/** Create a Daybook account. Email confirmation is off, so it signs in straight away. */
export async function createAccount(email: string, password: string) {
  if (!supabase) throw new Error('Sync is not set up yet');
  const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + '/' } });
  if (error) throw error;
  // With "Confirm email" on, or for an email that already has an account, Supabase returns no session.
  if (!data.session) throw new Error('If this email is new, check your inbox to confirm it. If you already have an account, tap Sign in instead.');
  await startSync();
}

export async function signOut() {
  await stopSync();
  await supabase?.auth.signOut();
}
