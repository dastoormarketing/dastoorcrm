import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/**
 * Live mode: the dashboard runs on Supabase (real logins, shared data, files).
 * Without the two VITE_SUPABASE_* variables it runs as the offline demo with sample data in this browser.
 */
export const LIVE = !!(url && key)

const REMEMBER = 'dastoor-remember'
export const setRemember = (on: boolean) => localStorage.setItem(REMEMBER, on ? '1' : '0')
const store = () => (localStorage.getItem(REMEMBER) === '0' ? sessionStorage : localStorage)

/** "Remember this device" off keeps the session only until the browser is closed. */
const authStorage = {
  getItem: (k: string) => store().getItem(k),
  setItem: (k: string, v: string) => store().setItem(k, v),
  removeItem: (k: string) => { localStorage.removeItem(k); sessionStorage.removeItem(k) },
}

export const supabase: SupabaseClient = LIVE
  ? createClient(url!, key!, { auth: { storage: authStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } })
  : (null as unknown as SupabaseClient)

export const BUCKET = 'files'

/** Calls one of our own Vercel functions (in /api) with the signed-in user's token. */
export async function callApi<T = any>(path: string, body: unknown): Promise<T> {
  const { data } = await supabase.auth.getSession()
  const res = await fetch(`/api/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session?.access_token || ''}` }, body: JSON.stringify(body) })
  const out = await res.json().catch(() => ({ error: `Server error (${res.status})` }))
  if (!res.ok || out.error) throw new Error(out.error || `Server error (${res.status})`)
  return out
}
