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
