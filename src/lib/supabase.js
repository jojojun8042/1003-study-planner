import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

// 환경 변수가 없으면 로컬 모드(이 기기 브라우저에만 저장)로 동작한다
export const supabase = url && key ? createClient(url, key) : null;
export const isCloud = !!supabase;
export const VAPID_PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY || '';
