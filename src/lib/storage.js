import { supabase } from './supabase.js';
import { normalizeData } from './data.js';

const LOCAL_KEY = 'sp:data';

export async function loadData(userId) {
  if (supabase && userId) {
    const { data, error } = await supabase
      .from('planner_state')
      .select('data')
      .eq('user_id', userId)
      .maybeSingle();
    if (error) throw error;
    return normalizeData(data ? data.data : null);
  }
  try {
    return normalizeData(JSON.parse(localStorage.getItem(LOCAL_KEY) || 'null'));
  } catch {
    return normalizeData(null);
  }
}

export async function saveData(userId, data) {
  if (supabase && userId) {
    const { error } = await supabase
      .from('planner_state')
      .upsert({ user_id: userId, data, updated_at: new Date().toISOString() });
    if (error) throw error;
    return;
  }
  localStorage.setItem(LOCAL_KEY, JSON.stringify(data));
}
