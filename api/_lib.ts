/**
 * Shared helpers for the Vercel functions in /api (files starting with "_" are not functions themselves).
 * These run on the server with the Supabase service key, which bypasses row-level security:
 * every function checks who is calling before it does anything.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Lead, LeadSource, Rule, User } from '../src/data/types.js'
import { routeLead } from '../src/lib/rules.js'

export function db(): SupabaseClient {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) throw new HttpError(500, 'Server is not configured: set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (Cloudflare: wrangler secret put · Vercel: Settings → Environment Variables)')
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
}

export class HttpError extends Error { constructor(public status: number, message: string) { super(message) } }

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type, authorization, x-webhook-secret', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' }
export const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...CORS } })
export const preflight = () => new Response(null, { status: 204, headers: CORS })

/** Wraps a handler: errors become JSON responses instead of crashes. */
export const handle = (fn: (req: Request) => Promise<Response>) => async (req: Request) => {
  try { return await fn(req) } catch (e: any) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status)
    console.error(e); return json({ error: 'Server error' }, 500)
  }
}

/** The dashboard user making the request (from their sign-in token), or an error. */
export async function caller(req: Request, s = db()): Promise<User> {
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '')
  if (!token) throw new HttpError(401, 'Not signed in')
  const { data } = await s.auth.getUser(token)
  if (!data.user) throw new HttpError(401, 'Your sign-in has expired. Sign in again.')
  const { data: p } = await s.from('profiles').select('data').eq('id', data.user.id).maybeSingle()
  if (!p || p.data.active === false) throw new HttpError(403, 'This account is not active')
  return p.data as User
}

/** True if the request carries the given secret (header, bearer token or ?secret=). */
export function hasSecret(req: Request, secret: string | undefined) {
  if (!secret) return false
  const url = new URL(req.url)
  const given = req.headers.get('x-webhook-secret') || (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '') || url.searchParams.get('secret') || ''
  return given.length === secret.length && timingSafe(given, secret)
}
function timingSafe(a: string, b: string) { let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0 }

export async function all<T>(s: SupabaseClient, table: string): Promise<T[]> {
  const out: T[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await s.from(table).select('data').range(from, from + 999)
    if (error) throw new Error(`${table}: ${error.message}`)
    out.push(...(data || []).map(r => r.data as T))
    if (!data || data.length < 1000) break
  }
  return out
}

export const uid = (p = 'id') => `${p}_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-3)}`
export const now = () => new Date().toISOString()

export function normalizePhone(p: string) {
  let d = (p || '').replace(/\D/g, '')
  if (d.startsWith('0092')) d = d.slice(4)
  else if (d.startsWith('92')) d = d.slice(2)
  else if (d.startsWith('0')) d = d.slice(1)
  return d ? `+92${d}` : ''
}

export const SOURCE_LABEL: Record<LeadSource, string> = { facebook: 'Facebook', instagram: 'Instagram', whatsapp: 'WhatsApp', website: 'Website', portal: 'Property portal', own: 'Agent-sourced' }

export async function log(s: SupabaseClient, a: { userId: string | null; type: string; text: string; leadId?: string; target?: string }) {
  const id = uid('a')
  await s.from('activities').insert({ id, data: { id, at: now(), ...a } })
}
export async function notify(s: SupabaseClient, to: string, text: string, kind: string, link?: string) {
  if (!to) return
  const id = uid('n')
  await s.from('notifications').insert({ id, data: { id, to, at: now(), text, kind, read: false, link } })
}

/** Which sales project a campaign / form / text is about. */
export function projectFrom(...texts: (string | undefined)[]) {
  const t = texts.filter(Boolean).join(' ').toLowerCase()
  if (/\bfj\b|jewel/.test(t)) return 'fj'
  if (/\bhr\b|residenc/.test(t)) return 'hr'
  return 'fh'
}

/**
 * The sales project a lead belongs to, from the projects that exist now (they are added and removed in Inventory):
 * an exact id, else a project whose name appears in the texts, else the old keyword guess, else the first project.
 */
export async function resolveProject(s: SupabaseClient, hint: string | undefined, ...texts: (string | undefined)[]) {
  const { data, error } = await s.from('sales_projects').select('id, data')
  const guess = projectFrom(hint, ...texts)
  if (error || !data) return hint && ['fh', 'fj', 'hr'].includes(hint) ? hint : guess // database not updated yet
  const list = data.map(r => ({ id: String(r.id), name: String(r.data?.name || '').toLowerCase() }))
  const t = [hint, ...texts].filter(Boolean).join(' ').toLowerCase()
  return list.find(p => p.id === hint)?.id || list.find(p => p.name && t.includes(p.name))?.id || list.find(p => p.id === guess)?.id || list[0]?.id || ''
}

export type IncomingLead = { name: string; phone: string; source: LeadSource; campaign?: string; projectId?: string; interest?: string; budget?: string; city?: string; form?: Record<string, string> }

/**
 * Saves a lead that arrived automatically and runs the assignment rules on it, exactly as the dashboard does:
 * duplicates go to the owner, otherwise the first matching rule decides who gets it.
 */
export async function ingestLead(s: SupabaseClient, input: IncomingLead) {
  const phone = normalizePhone(input.phone)
  if (!input.name?.trim() || phone.length < 12) throw new HttpError(400, 'A lead needs a name and a valid mobile number')
  const [users, rules, leads] = await Promise.all([all<User>(s, 'profiles'), all<Rule>(s, 'rules'), all<Lead>(s, 'leads')])
  const duplicate = leads.find(l => normalizePhone(l.phone) === phone)
  const lead: Lead = {
    id: uid('l'), name: input.name.trim().slice(0, 120), phone, city: input.city || '', source: input.source, campaign: input.campaign || '',
    projectId: await resolveProject(s, input.projectId, input.campaign, input.interest), interest: input.interest || 'General enquiry', budget: input.budget || '',
    stage: 'new', assignedTo: null, addedBy: null, createdAt: now(), form: input.form && Object.keys(input.form).length ? input.form : undefined, duplicateOf: duplicate?.id || null,
  }
  const route = duplicate ? { assignTo: null } as ReturnType<typeof routeLead> : routeLead(lead, { rules: rules.sort((a, b) => (a.order ?? 0) - (b.order ?? 0)), users, leads })
  if (route.assignTo) { lead.assignedTo = route.assignTo; lead.assignedAt = now() }
  if (route.heldUntil) lead.heldUntil = route.heldUntil
  const { error } = await s.from('leads').insert({ id: lead.id, data: lead })
  if (error) throw new Error(error.message)

  const owners = users.filter(u => u.role === 'owner' && u.active)
  const name = (id: string | null | undefined) => users.find(u => u.id === id)?.name || 'Someone'
  await log(s, { userId: null, type: 'created', leadId: lead.id, text: `Lead received from ${SOURCE_LABEL[lead.source]}${lead.campaign ? ` · ${lead.campaign}` : ''}` })
  if (duplicate) {
    for (const o of owners) await notify(s, o.id, `${lead.name} came in again from ${SOURCE_LABEL[lead.source]} · this number already belongs to ${duplicate.assignedTo ? `${name(duplicate.assignedTo)}'s lead` : 'a lead in the inbox'}`, 'duplicate', '/admin/leads?view=duplicates')
  } else {
    for (const o of owners) await notify(s, o.id, `New ${SOURCE_LABEL[lead.source]} lead · ${lead.name}${lead.assignedTo ? ` · assigned to ${name(lead.assignedTo)}` : ''}`, 'lead', lead.assignedTo ? `/admin/lead/${lead.id}` : '/admin/leads')
    if (lead.assignedTo) {
      await log(s, { userId: null, type: 'assign', leadId: lead.id, text: `Assigned to ${name(lead.assignedTo)} by an assignment rule` })
      await notify(s, lead.assignedTo, `New lead assigned to you · ${lead.name}`, 'lead', `/admin/lead/${lead.id}`)
    }
  }
  return { id: lead.id, assignedTo: lead.assignedTo ? name(lead.assignedTo) : null, duplicate: !!duplicate }
}
