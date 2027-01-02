/**
 * POST /api/investors · investor sign-ins (owner only). Called from the Investors pages.
 *   { action: 'create', password, investor: { name, phone, email, address, purpose, notes } }
 *       makes the Supabase login and the investor profile; the login email is the investor's own email,
 *       or a generated one when they have none
 *   { action: 'password', id, password }
 *   { action: 'deactivate' | 'reactivate', id }
 *   { action: 'delete', id }      removes the login and the profile; their projects stay, no longer marked as theirs
 *
 * An investor never gets a staff profile, so row-level security gives them no table at all: they read their
 * own account through the investor_portal() database function (see supabase/schema.sql).
 */
import { HttpError, caller, db, handle, json, normalizePhone, now, preflight, uid } from './_lib.js'

export const OPTIONS = preflight

const money = (list: unknown) => (Array.isArray(list) ? list : [])
  .map((m: any) => ({ id: uid('m'), date: String(m?.date || now()), amount: Math.round(+m?.amount || 0), note: m?.note ? String(m.note).slice(0, 200) : undefined }))
  .filter(m => m.amount > 0)

/**
 * A sign-in name for an investor who has no email of their own. It starts with their first name:
 * abdul@investor.dastoormarketing.com, then abdul2@, abdul3@ … when that one is taken.
 */
function generatedLogin(name: string, attempt: number) {
  const first = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9 ]+/g, '').trim().split(/\s+/)[0]?.slice(0, 24) || 'investor'
  return `${first}${attempt ? attempt + 1 : ''}@investor.dastoormarketing.com`
}

export const POST = handle(async req => {
  const s = db()
  const me = await caller(req, s)
  if (me.role !== 'owner') throw new HttpError(403, 'Only the owner can manage investors')
  const body = await req.json().catch(() => ({})) as any

  if (body.action === 'create') {
    const p = body.investor || {}
    const name = String(p.name || '').trim().slice(0, 80)
    if (name.length < 2) throw new HttpError(400, 'Enter the investor\'s name')
    if (String(body.password || '').length < 8) throw new HttpError(400, 'The password needs at least 8 characters')
    const email = String(p.email || '').trim().toLowerCase()
    if (email && !/^\S+@\S+\.\S+$/.test(email)) throw new HttpError(400, 'That email address does not look right')
    let loginEmail = email, data: any, error: any
    for (let attempt = 0; attempt < 30; attempt++) {
      if (!email) loginEmail = generatedLogin(name, attempt)
      ;({ data, error } = await s.auth.admin.createUser({ email: loginEmail, password: body.password, email_confirm: true, user_metadata: { name, investor: true } }))
      // a made-up name that is taken: try the next one; the investor's own email is never changed
      if (email || !error || !/already|registered|exists/i.test(error.message || '')) break
    }
    if (error || !data.user) throw new HttpError(400, /already|registered|exists/i.test(error?.message || '') ? 'This email already has a login. Use another email, or leave it empty and a sign-in name is made for them.' : error?.message || 'Could not create the login')
    const investor = {
      id: uid('inv'), name, phone: p.phone ? normalizePhone(String(p.phone)) : '', email, address: String(p.address || '').slice(0, 300), purpose: String(p.purpose || '').trim().slice(0, 120), notes: String(p.notes || '').slice(0, 2000),
      loginEmail, authId: data.user.id, active: true, createdAt: now(), createdBy: me.id, contributions: money(p.contributions), payouts: [], profits: [],
    }
    const ins = await s.from('investors').insert({ id: investor.id, data: investor })
    if (ins.error) { await s.auth.admin.deleteUser(data.user.id); throw new HttpError(500, /investors/.test(ins.error.message) ? 'The database needs the latest update: run supabase/schema.sql in Supabase first.' : ins.error.message) }
    return json({ investor })
  }

  const id = String(body.id || '')
  if (!id) throw new HttpError(400, 'Which investor?')
  const { data: row } = await s.from('investors').select('data').eq('id', id).maybeSingle()
  if (!row) throw new HttpError(404, 'Investor not found')
  const authId = String(row.data.authId || '')

  if (body.action === 'password') {
    if (String(body.password || '').length < 8) throw new HttpError(400, 'The password needs at least 8 characters')
    if (!authId) throw new HttpError(400, 'This investor has no login')
    const { error } = await s.auth.admin.updateUserById(authId, { password: body.password })
    if (error) throw new HttpError(400, error.message)
    return json({ ok: true })
  }

  if (body.action === 'deactivate' || body.action === 'reactivate') {
    const active = body.action === 'reactivate'
    if (authId) {
      const { error } = await s.auth.admin.updateUserById(authId, { ban_duration: active ? 'none' : '876000h' } as any)
      if (error) throw new HttpError(400, error.message)
    }
    await s.from('investors').update({ data: { ...row.data, active } }).eq('id', id)
    return json({ ok: true })
  }

  if (body.action === 'delete') {
    if (authId) await s.auth.admin.deleteUser(authId)
    const { data: mine } = await s.from('expense_projects').select('id, data').eq('investor_id', id)
    for (const p of mine || []) { const { investorId: _, ...rest } = p.data; await s.from('expense_projects').update({ data: rest }).eq('id', p.id) }
    const del = await s.from('investors').delete().eq('id', id)
    if (del.error) throw new HttpError(500, del.error.message)
    return json({ ok: true })
  }

  throw new HttpError(400, 'Unknown action')
})
