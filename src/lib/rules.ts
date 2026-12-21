/**
 * The assignment rules engine. Pure functions only (type imports, no browser code), so the same logic runs
 * in the dashboard and in the Vercel functions under /api (lead webhook and the escalation timer).
 */
import type { Lead, Rule, User } from '../data/types'

const OPEN = (l: Lead) => l.stage !== 'booked' && l.stage !== 'lost'
const PKT_OFFSET_MIN = 5 * 60 // Pakistan time (UTC+5, no daylight saving)

/** Hour of the day in Pakistan, whatever the computer's or server's own time zone is. */
export function pkHour(now: Date) { return new Date(now.getTime() + PKT_OFFSET_MIN * 60000).getUTCHours() }

/** The next 9:00 am Pakistan time after `now`. */
export function next9am(now: Date) {
  const pk = new Date(now.getTime() + PKT_OFFSET_MIN * 60000)
  pk.setUTCHours(9, 0, 0, 0)
  if (pk.getTime() - PKT_OFFSET_MIN * 60000 <= now.getTime()) pk.setUTCDate(pk.getUTCDate() + 1)
  return new Date(pk.getTime() - PKT_OFFSET_MIN * 60000)
}

/** "Above 3 Cr", "80 Lac – 1 Cr", "1.4 Cr", "15000000" → lower end of the budget in crore (or null). */
export function budgetCr(text: string | undefined) {
  if (!text) return null
  const m = text.replace(/,/g, '').match(/(\d+(?:\.\d+)?)\s*(cr(?:ore)?|lac|lakh|lacs|l\b|m(?:illion)?)?/i)
  if (!m) return null
  const n = +m[1]
  let unit = (m[2] || '').toLowerCase()
  if (!unit) { const after = text.slice((m.index || 0) + m[0].length).match(/cr|lac|lakh/i); unit = after ? after[0].toLowerCase() : '' }
  if (unit.startsWith('cr')) return n
  if (unit.startsWith('la') || unit === 'l') return n / 100
  if (unit.startsWith('m')) return n / 10
  return n >= 100000 ? n / 1e7 : null
}

export function ruleMatches(r: Rule, lead: Lead, now: Date) {
  const m = r.match || {}
  if (m.sources?.length && !m.sources.includes(lead.source)) return false
  if (m.projectId && lead.projectId !== m.projectId) return false
  if (m.keyword && !`${lead.interest} ${lead.campaign} ${Object.values(lead.form || {}).join(' ')}`.toLowerCase().includes(m.keyword.toLowerCase())) return false
  if (m.night) { const h = pkHour(now); if (h >= 9 && h < 21) return false }
  if (m.minBudgetCr != null) { const b = budgetCr(lead.budget); if (b == null || b < m.minBudgetCr) return false }
  return true
}

/** The on-duty agent who should get the next lead: fewest open leads (under capacity first), then the one who waited longest. */
export function nextAgent(users: User[], leads: Lead[], exclude: (string | null | undefined)[] = []) {
  const pool = users.filter(u => u.role === 'agent' && u.active && u.onDuty && !exclude.includes(u.id))
  if (!pool.length) return null
  const open = (id: string) => leads.filter(l => l.assignedTo === id && OPEN(l)).length
  const last = (id: string) => Math.max(0, ...leads.filter(l => l.assignedTo === id && l.assignedAt).map(l => +new Date(l.assignedAt!)))
  return [...pool].sort((a, b) => {
    const fa = open(a.id) >= a.capacity ? 1 : 0, fb = open(b.id) >= b.capacity ? 1 : 0
    return fa - fb || open(a.id) - open(b.id) || last(a.id) - last(b.id)
  })[0]
}

export type Route = { assignTo: string | null; rule?: Rule; ruleNo?: number; heldUntil?: string }

/** Decides who gets a new lead that arrived automatically (Meta, WhatsApp, website, portal). First matching rule wins. */
export function routeLead(lead: Lead, ctx: { rules: Rule[]; users: User[]; leads: Lead[]; now?: Date }): Route {
  const now = ctx.now || new Date()
  const list = ctx.rules.filter(r => r.on && (r.kind || 'assign') === 'assign' && r.action)
  for (const r of list) {
    if (!ruleMatches(r, lead, now)) continue
    const ruleNo = ctx.rules.indexOf(r) + 1
    if (r.action === 'owner') return { assignTo: null, rule: r, ruleNo, heldUntil: r.match?.night ? next9am(now).toISOString() : undefined }
    if (r.action === 'agent') {
      const a = ctx.users.find(u => u.id === r.agentId && u.active)
      if (a && a.onDuty) return { assignTo: a.id, rule: r, ruleNo }
      const alt = nextAgent(ctx.users, ctx.leads) // the chosen agent is off duty: share in turn instead
      return { assignTo: alt?.id || null, rule: r, ruleNo }
    }
    const a = nextAgent(ctx.users, ctx.leads)
    return { assignTo: a?.id || null, rule: r, ruleNo }
  }
  return { assignTo: null }
}

/** Should a lead an agent added themselves stay with that agent (rule "Agent-added lead")? */
export function ownLeadStays(rules: Rule[]) {
  const r = rules.find(x => x.kind === 'own')
  return r ? r.on : true
}

export type Move = { leadId: string; from: string | null; to: string; reason: 'escalate' | 'release'; minutes?: number }

/**
 * Work the timed rules: leads held overnight are shared at 9 am, and leads nobody contacted within the
 * time limit move to the next agent (once). Returns the moves; the caller applies them.
 */
export function dueMoves(ctx: { rules: Rule[]; users: User[]; leads: Lead[]; now?: Date }): Move[] {
  const now = ctx.now || new Date()
  const moves: Move[] = []
  const leads = ctx.leads.map(l => ({ ...l }))
  for (const l of leads) {
    if (l.assignedTo || l.duplicateOf || !l.heldUntil || l.stage !== 'new') continue
    if (+new Date(l.heldUntil) > +now) continue
    const a = nextAgent(ctx.users, leads)
    if (!a) continue
    moves.push({ leadId: l.id, from: null, to: a.id, reason: 'release' })
    l.assignedTo = a.id; l.assignedAt = now.toISOString(); l.heldUntil = null
  }
  const esc = ctx.rules.find(r => r.kind === 'escalate' && r.on)
  if (esc) {
    const limit = (esc.minutes || 15) * 60000
    for (const l of leads) {
      if (!l.assignedTo || l.escalated || l.firstContactAt || l.stage !== 'new' || !l.assignedAt || l.source === 'own') continue
      const waited = +now - +new Date(l.assignedAt)
      if (waited < limit || waited > 864e5) continue // only fresh leads; older ones are the owner's call
      const a = nextAgent(ctx.users, leads, [l.assignedTo])
      if (!a) continue
      moves.push({ leadId: l.id, from: l.assignedTo, to: a.id, reason: 'escalate', minutes: esc.minutes || 15 })
      l.assignedTo = a.id; l.assignedAt = now.toISOString(); l.escalated = true
    }
  }
  return moves
}
