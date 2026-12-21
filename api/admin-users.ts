/**
 * POST /api/admin-users · team accounts (owner only). Called from Settings → Team accounts.
 *   { action: 'create', password, profile: { name, email, phone, role, color, discountLimit, capacity } }
 *   { action: 'password', id, password }
 *   { action: 'deactivate' | 'reactivate', id }
 */
import { HttpError, caller, db, handle, json, now, preflight } from './_lib.js'

const ROLES = ['owner', 'manager', 'agent', 'admin', 'pm']

export const OPTIONS = preflight

export const POST = handle(async req => {
  const s = db()
  const me = await caller(req, s)
  if (me.role !== 'owner') throw new HttpError(403, 'Only the owner can manage team accounts')
  const body = await req.json().catch(() => ({})) as any

  if (body.action === 'create') {
    const p = body.profile || {}
    const email = String(p.email || '').trim().toLowerCase()
    if (!p.name || !email.includes('@') || !ROLES.includes(p.role)) throw new HttpError(400, 'Name, email and role are required')
    if (String(body.password || '').length < 8) throw new HttpError(400, 'The password needs at least 8 characters')
    const { data, error } = await s.auth.admin.createUser({ email, password: body.password, email_confirm: true, user_metadata: { name: p.name } })
    if (error || !data.user) throw new HttpError(400, /already|registered|exists/i.test(error?.message || '') ? 'This email already has a login' : error?.message || 'Could not create the login')
    const profile = {
      id: data.user.id, name: String(p.name).slice(0, 80), email, phone: String(p.phone || ''), role: p.role, color: p.color || '#3F6B4A',
      discountLimit: +p.discountLimit || 0, capacity: +p.capacity || 25, onDuty: true, active: true, joined: now(),
    }
    const ins = await s.from('profiles').upsert({ id: profile.id, data: profile })
    if (ins.error) { await s.auth.admin.deleteUser(data.user.id); throw new HttpError(500, ins.error.message) }
    return json({ profile })
  }

  const id = String(body.id || '')
  if (!id) throw new HttpError(400, 'Which account?')
  if (id === me.id && body.action !== 'password') throw new HttpError(400, 'You cannot deactivate your own account')

  if (body.action === 'password') {
    if (String(body.password || '').length < 8) throw new HttpError(400, 'The password needs at least 8 characters')
    const { error } = await s.auth.admin.updateUserById(id, { password: body.password })
    if (error) throw new HttpError(400, error.message)
    return json({ ok: true })
  }

  if (body.action === 'deactivate' || body.action === 'reactivate') {
    const active = body.action === 'reactivate'
    // a deactivated person cannot sign in again, and their current session stops working at the next refresh
    const { error } = await s.auth.admin.updateUserById(id, { ban_duration: active ? 'none' : '876000h' } as any)
    if (error) throw new HttpError(400, error.message)
    const { data: row } = await s.from('profiles').select('data').eq('id', id).maybeSingle()
    if (row) await s.from('profiles').update({ data: { ...row.data, active, ...(active ? {} : { onDuty: false }) } }).eq('id', id)
    return json({ ok: true })
  }

  throw new HttpError(400, 'Unknown action')
})
