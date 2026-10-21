import { createClient } from '@supabase/supabase-js';
import { config } from './config.js';

export const supabase = createClient(config.supabaseUrl, config.supabaseKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

export async function getClient(clientId) {
  if (typeof clientId !== 'string' || !/^[a-z0-9_-]{1,60}$/i.test(clientId)) return null;
  const { data, error } = await supabase.from('clients').select('*').eq('client_id', clientId).maybeSingle();
  if (error) {
    console.error('getClient error:', error.message);
    return null;
  }
  return data;
}

export function monthStartIso() {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString();
}

// Active + inside trial or paid period. Old rows with no dates stay serviceable.
export function isServiceable(client) {
  if (!client.active) return false;
  const today = new Date().toISOString().slice(0, 10);
  if (client.next_payment_date) return String(client.next_payment_date).slice(0, 10) >= today;
  if (client.trial_ends_at) return new Date(client.trial_ends_at) >= new Date();
  return true;
}
