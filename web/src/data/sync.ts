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

export function watchAuth() {
  supabase?.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_IN') startSync();
    if (event === 'SIGNED_OUT') stopSync();
  });
}

/** Step 1 of sign-in: email a 6-digit code (works inside the home screen app). */
export async function sendCode(email: string) {
  if (!supabase) throw new Error('Sync is not set up yet');
  const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
  if (error) throw error;
}

/** Step 2: verify the code. The session then lasts until you sign out. */
export async function verifyCode(email: string, code: string) {
  if (!supabase) throw new Error('Sync is not set up yet');
  const { error } = await supabase.auth.verifyOtp({ email, token: code.trim(), type: 'email' });
  if (error) throw error;
  await startSync();
}

export async function signOut() {
  await stopSync();
  await supabase?.auth.signOut();
}
