/** Live mode sign-in, session restore and sign-out (Supabase Auth). */
import { supabase, setRemember } from './supabase'
import { asRemote, settle, startSync, stopSync } from './sync'
import { emptyData, useStore } from '../store/useStore'
import { normalizePhone } from './format'

async function emailFor(identifier: string) {
  const v = identifier.trim()
  if (v.includes('@')) return v.toLowerCase()
  const { data } = await supabase.rpc('email_for_login', { p: normalizePhone(v) })
  return (data as string | null) || null
}

/** Loads the signed-in person's profile and all the data they may see. Returns an error message or null. */
async function startSession(userId: string, freshSignIn: boolean): Promise<string | null> {
  const { data: profile, error } = await supabase.from('profiles').select('id, data').eq('id', userId).maybeSingle()
  if (error) return `Could not reach the database: ${error.message}`
  if (!profile) {
    await supabase.auth.signOut()
    return 'This login has no active dashboard account. Ask the owner to create or reactivate it.'
  }
  try { await startSync() } catch (e: any) { await supabase.auth.signOut(); return `Could not load the data: ${e.message}. Has supabase/schema.sql been run?` }
  asRemote(() => useStore.setState({ sessionUserId: userId, booting: false }))
  if (freshSignIn) useStore.getState().log({ userId, type: 'login', text: 'Signed in', target: 'Security' })
  return null
}

export async function liveSignIn(identifier: string, password: string, remember: boolean): Promise<string | null> {
  setRemember(remember)
  const email = await emailFor(identifier)
  if (!email) return 'Mobile number, email or password is not correct.'
  const { data, error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) return /invalid/i.test(error.message) ? 'Mobile number, email or password is not correct.' : /banned/i.test(error.message) ? 'This account has been deactivated.' : error.message
  return startSession(data.user.id, true)
}

/** On page load: restore a saved sign-in (if any) and listen for sign-out in other tabs. */
export async function liveBoot() {
  supabase.auth.onAuthStateChange(event => {
    if (event === 'SIGNED_OUT') clearLocal()
  })
  const { data } = await supabase.auth.getSession()
  if (data.session && !location.pathname.endsWith('/admin/reset')) {
    const err = await startSession(data.session.user.id, false)
    if (err) { clearLocal(); useStore.getState().toast(err, 'err') }
  } else useStore.setState({ booting: false })
}

function clearLocal() {
  stopSync()
  asRemote(() => useStore.setState({ ...emptyData(), sessionUserId: null, booting: false }))
}

export async function liveSignOut() {
  await settle()
  stopSync()
  await supabase.auth.signOut()
  clearLocal()
}

export async function liveChangePassword(email: string, current: string, next: string): Promise<string | null> {
  const check = await supabase.auth.signInWithPassword({ email, password: current })
  if (check.error) return 'Current password is not correct.'
  const { error } = await supabase.auth.updateUser({ password: next })
  return error ? error.message : null
}

export async function liveForgot(identifier: string): Promise<string | null> {
  const email = await emailFor(identifier)
  if (!email) return 'Enter the email or mobile number of your account first.'
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/admin/reset` })
  return error ? error.message : null
}
