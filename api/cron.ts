/**
 * /api/cron · runs the timed assignment rules on the server:
 *   - leads held overnight (WhatsApp 9 pm – 9 am rule) are shared at 9 am
 *   - leads nobody contacted within the time limit move to the next agent (owner alerted)
 * Call it every 5 minutes with  Authorization: Bearer <CRON_SECRET>  or  ?secret=<CRON_SECRET>
 * (for example from cron-job.org, which is free). The dashboard also does this once a minute while
 * an owner or manager has it open.
 */
import type { Lead, Rule, User } from '../src/data/types.js'
import { dueMoves } from '../src/lib/rules.js'
import { HttpError, all, db, handle, json, log, notify, now } from './_lib.js'

const run = handle(async req => {
  const secret = process.env.CRON_SECRET
  const url = new URL(req.url)
  const given = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '') || url.searchParams.get('secret') || ''
  if (!secret || given !== secret) throw new HttpError(401, 'Missing or wrong CRON_SECRET')
  const s = db()
  const [users, rules, leads] = await Promise.all([all<User>(s, 'profiles'), all<Rule>(s, 'rules'), all<Lead>(s, 'leads')])
  const moves = dueMoves({ rules, users, leads })
  const name = (id: string | null | undefined) => users.find(u => u.id === id)?.name || 'Someone'
  const owners = users.filter(u => u.role === 'owner' && u.active)
  for (const m of moves) {
    const lead = leads.find(l => l.id === m.leadId)!
    const next = { ...lead, assignedTo: m.to, assignedAt: now(), heldUntil: null, escalated: m.reason === 'escalate' ? true : lead.escalated }
    const { error } = await s.from('leads').update({ data: next }).eq('id', lead.id)
    if (error) { console.error(error.message); continue }
    await log(s, { userId: null, type: 'assign', leadId: lead.id, text: m.reason === 'escalate' ? `Not contacted within ${m.minutes} min · moved from ${name(m.from)} to ${name(m.to)}` : `Overnight lead shared at 9 am · assigned to ${name(m.to)}` })
    await notify(s, m.to, `New lead assigned to you · ${lead.name}`, 'lead', `/admin/lead/${lead.id}`)
    if (m.reason === 'escalate') {
      await notify(s, m.from!, `${lead.name} was moved to ${name(m.to)} because nobody contacted them in ${m.minutes} min`, 'alert', `/admin/lead/${lead.id}`)
      for (const o of owners) await notify(s, o.id, `${name(m.from)} did not contact ${lead.name} in ${m.minutes} min · moved to ${name(m.to)}`, 'alert', `/admin/lead/${lead.id}`)
    }
  }
  return json({ ok: true, moved: moves.length })
})

export const GET = run
export const POST = run
