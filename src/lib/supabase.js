import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() || '';

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;

export async function fetchGlobalOverrides() {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('faction_overrides')
    .select('username, faction');
  if (error) throw error;
  const map = {};
  for (const row of data || []) {
    map[row.username.toLowerCase()] = row.faction;
  }
  return map;
}

export async function fetchGlobalSnapshot(clubSlug) {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('war_snapshots')
    .select('payload, synced_at')
    .eq('club_slug', clubSlug.toLowerCase())
    .maybeSingle();
  if (error) throw error;
  return data?.payload || null;
}

export async function verifyAdminPasscode(passcode = '') {
  if (!supabase) return false;
  const { data, error } = await supabase.rpc('verify_admin_passcode', {
    p_passcode: passcode,
  });
  if (error) throw error;
  return Boolean(data);
}

export async function saveGlobalFactionOverride(username, faction, passcode = '') {
  if (!supabase) throw new Error('Supabase not configured');
  const { error } = await supabase.rpc('set_faction_override', {
    p_username: username.toLowerCase(),
    p_faction: faction,
    p_passcode: passcode,
  });
  if (error) throw error;
}

export async function resetGlobalFactionOverrides(passcode = '') {
  if (!supabase) throw new Error('Supabase not configured');
  const { error } = await supabase.rpc('reset_faction_overrides', {
    p_passcode: passcode,
  });
  if (error) throw error;
}

export async function saveGlobalSnapshot(clubSlug, payload, passcode = '') {
  if (!supabase) throw new Error('Supabase not configured');
  const { error } = await supabase.rpc('save_war_snapshot', {
    p_club_slug: clubSlug.toLowerCase(),
    p_payload: payload,
    p_passcode: passcode,
  });
  if (error) throw error;
}
