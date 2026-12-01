import { db } from './db';
import { supabase } from './supabase';
import { Connector } from './connector';
import { POWERSYNC_URL } from './config';

let started = false;

/** Start syncing if signed in. Safe to call many times. */
export async function startSync() {
  if (!supabase || started) return;
  const { data } = await supabase.auth.getSession();
  if (!data.session) return;
  started = true;
  await db.connect(new Connector(supabase, POWERSYNC_URL!));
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
  if (/signups? not allowed|signup is disabled/i.test(m)) return 'New accounts are switched off. Sign in with your existing account.';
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

/** Create the one Daybook account (email confirmation is off, so it signs in straight away). */
export async function createAccount(email: string, password: string) {
  if (!supabase) throw new Error('Sync is not set up yet');
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) throw error;
  if (!data.session) throw new Error('Account created. Now tap Sign in.');
  await startSync();
}

export async function signOut() {
  await stopSync();
  await supabase?.auth.signOut();
}
