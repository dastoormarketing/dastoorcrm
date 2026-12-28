import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { addHours } from 'date-fns'
import { normalizePhone, uid } from '../lib/format'
import { seedAll, seedDocs, seedPriceList, seedRules, seedTowerUnits, seedUsers } from '../data/seed'
import { LIVE } from '../lib/supabase'
import { dueMoves, ownLeadStays, routeLead, type Move } from '../lib/rules'
import type { Activity, Approval, ChatMessage, Doc, ExpenseProject, Lead, LeadSource, Notification, OfficeExpense, PaymentPlan, PriceRow, ProjectExpense, Rule, Stage, Task, Unit, UnitOverride, UnitStatus, User } from '../data/types'
import { SOURCE_LABEL, STAGE_LABEL } from '../data/types'

type Data = {
  users: User[]
  leads: Lead[]
  activities: Activity[]
  tasks: Task[]
  chats: ChatMessage[]
  rules: Rule[]
  notifications: Notification[]
  priceList: PriceRow[]
  towerUnits: Unit[]
  unitOverrides: Record<string, UnitOverride>
  plans: PaymentPlan[]
  approvals: Approval[]
  docs: Doc[]
  expenseProjects: ExpenseProject[]
  projectExpenses: ProjectExpense[]
  officeExpenses: OfficeExpense[]
}

type State = Data & {
  version: number
  sessionUserId: string | null
  /** live mode: true while the saved sign-in is checked and the data loads */
  booting: boolean
  toasts: { id: string; text: string; tone: 'ok' | 'warn' | 'err' }[]
}

type Actions = {
  login: (email: string, password: string) => User | null
  logout: () => void
  toast: (text: string, tone?: 'ok' | 'warn' | 'err') => void
  dismissToast: (id: string) => void
  log: (a: Omit<Activity, 'id' | 'at'> & { at?: string }) => void
  notify: (to: string, text: string, kind?: Notification['kind'], link?: string) => void
  notifyOwners: (text: string, kind?: Notification['kind'], link?: string) => void
  markRead: (id: string) => void
  markAllRead: (userId: string) => void

  addLead: (l: Partial<Lead> & { name: string; phone: string; source: LeadSource }, byUserId: string | null) => { lead: Lead; duplicate?: Lead }
  simulateIncomingLead: () => Lead
  assignLeads: (ids: string[], toUserId: string, byUserId: string) => void
  applyMoves: (moves: Move[]) => void
  runTimedRules: () => number
  setStage: (id: string, stage: Stage, byUserId: string, opts?: { lostReason?: string; bookedValue?: number; unitKey?: string }) => void
  updateLead: (id: string, patch: Partial<Lead>) => void
  logContact: (id: string, type: 'call' | 'note' | 'whatsapp', text: string, byUserId: string) => void
  setFollowUp: (id: string, at: string, note: string, byUserId: string, type?: Task['type']) => void
  resolveDuplicate: (id: string, keepWithUserId: string, byUserId: string) => void

  addTask: (t: Omit<Task, 'id' | 'done'>) => void
  toggleTask: (id: string) => void
  deleteTask: (id: string) => void

  sendChat: (leadId: string, text: string, byUserId: string, attachment?: ChatMessage['attachment']) => void
  /** live mode: records what the client answered on WhatsApp, so the conversation stays on the lead */
  logClientReply: (leadId: string, text: string, byUserId: string) => void
  markChatRead: (leadId: string) => void

  toggleRule: (id: string) => void
  addRule: (r: Omit<Rule, 'id' | 'on' | 'order'>) => void
  updateRule: (id: string, patch: Partial<Rule>) => void
  moveRule: (id: string, dir: -1 | 1) => void
  deleteRule: (id: string) => void

  setUnitStatus: (key: string, status: UnitStatus, byUserId: string, label: string, leadId?: string) => void
  bulkUnitStatus: (changes: { key: string; status: UnitStatus }[], byUserId: string) => void
  updatePrice: (id: string, patch: Partial<PriceRow>, byUserId: string) => void

  savePlan: (p: Omit<PaymentPlan, 'id' | 'ref' | 'createdAt' | 'status'>, limit: number) => PaymentPlan
  decideApproval: (id: string, approve: boolean, byUserId: string) => void
  markPlanOpened: (planId: string) => void

  addDoc: (d: Omit<Doc, 'id' | 'at'> & { id?: string }) => void
  deleteDoc: (id: string) => void

  addUser: (u: Omit<User, 'id' | 'joined' | 'active' | 'onDuty'>, byUserId: string) => void
  updateUser: (id: string, patch: Partial<User>) => void

  addExpenseProject: (p: Omit<ExpenseProject, 'id'>, byUserId: string) => string
  updateExpenseProject: (id: string, patch: Partial<ExpenseProject>) => void
  saveProjectExpense: (e: Omit<ProjectExpense, 'id' | 'createdAt'> & { id?: string }, byUserId: string) => void
  deleteProjectExpense: (id: string, byUserId: string) => void
  saveOfficeExpense: (e: Omit<OfficeExpense, 'id' | 'createdAt'> & { id?: string }, byUserId: string) => void
  deleteOfficeExpense: (id: string, byUserId: string) => void

  /** live mode: puts the price list, tower units, standard rules and the original documents into an empty database */
  loadStartingData: (byUserId: string) => void
  importOfficeExpenses: (rows: Omit<OfficeExpense, 'id' | 'createdAt' | 'enteredBy' | 'receiptId'>[], byUserId: string) => void
  importProjectExpenses: (projectId: string, rows: Omit<ProjectExpense, 'id' | 'createdAt' | 'enteredBy' | 'receiptId' | 'projectId'>[], byUserId: string) => void
  saveUnit: (u: Unit, byUserId: string) => void
  deleteUnit: (key: string, byUserId: string) => void
  addPriceRow: (p: Omit<PriceRow, 'id'>, byUserId: string) => void
  resetDemo: () => void
}

const VERSION = 5
/** Nothing loaded: live mode starts like this and fills from Supabase after sign-in. */
export const emptyData = (): Data => ({
  users: [], leads: [], activities: [], tasks: [], chats: [], rules: [], notifications: [], priceList: [], towerUnits: [], unitOverrides: {},
  plans: [], approvals: [], docs: [], expenseProjects: [], projectExpenses: [], officeExpenses: [],
})
const fresh = (): Omit<State, 'toasts' | 'booting'> => LIVE
  ? { version: VERSION, sessionUserId: null, ...emptyData() }
  : { version: VERSION, sessionUserId: null, ...emptyData(), users: seedUsers(), priceList: seedPriceList(), towerUnits: seedTowerUnits(), ...seedAll() }

const now = () => new Date().toISOString()
const userName = (s: State, id: string | null | undefined) => s.users.find(u => u.id === id)?.name || 'Someone'
const leadLink = (id: string) => `/admin/lead/${id}`

export const useStore = create<State & Actions>()(persist((set, get) => ({
  ...fresh(),
  booting: LIVE,
  toasts: [],

  login: (email, password) => {
    if (LIVE) return null // live sign-in goes through Supabase Auth (lib/live.ts)
    const u = get().users.find(x => x.email.toLowerCase() === email.trim().toLowerCase() || normalizePhone(x.phone) === normalizePhone(email))
    if (!u || u.password !== password || !u.active) return null
    set({ sessionUserId: u.id })
    get().log({ userId: u.id, type: 'login', text: 'Signed in', target: 'Security' })
    return u
  },
  logout: () => {
    if (LIVE) { void import('../lib/live').then(m => m.liveSignOut()); return }
    set({ sessionUserId: null, toasts: [] })
  },
  toast: (text, tone = 'ok') => { const id = uid('t'); set(s => ({ toasts: [...s.toasts, { id, text, tone }] })); setTimeout(() => get().dismissToast(id), tone === 'err' ? 7000 : 3600) },
  dismissToast: id => set(s => ({ toasts: s.toasts.filter(t => t.id !== id) })),
  log: a => set(s => ({ activities: [{ id: uid('a'), at: a.at || now(), ...a }, ...s.activities] })),
  notify: (to, text, kind = 'info', link) => { if (!to) return; set(s => ({ notifications: [{ id: uid('n'), to, at: now(), text, kind, read: false, link }, ...s.notifications] })) },
  notifyOwners: (text, kind = 'info', link) => {
    const me = get().sessionUserId
    get().users.filter(u => u.role === 'owner' && u.active && u.id !== me).forEach(u => get().notify(u.id, text, kind, link))
  },
  markRead: id => set(s => ({ notifications: s.notifications.map(n => n.id === id ? { ...n, read: true } : n) })),
  markAllRead: userId => set(s => ({ notifications: s.notifications.map(n => n.to === userId && !n.read ? { ...n, read: true } : n) })),

  addLead: (l, byUserId) => {
    const s = get()
    const phone = normalizePhone(l.phone)
    const duplicate = s.leads.find(x => normalizePhone(x.phone) === phone)
    const lead: Lead = {
      id: uid('l'), city: '', campaign: l.source === 'own' ? 'Agent-sourced' : l.source === 'website' ? 'dastoor.pk contact form' : '', projectId: 'fh', interest: '', budget: '',
      stage: 'new', assignedTo: null, addedBy: byUserId, createdAt: now(), ...l, phone, duplicateOf: duplicate?.id || null,
    }
    // rule "Agent-added lead": the agent keeps a lead they found, unless the number already exists
    if (l.source === 'own' && byUserId && !duplicate && s.users.find(u => u.id === byUserId)?.role === 'agent' && ownLeadStays(s.rules)) { lead.assignedTo = byUserId; lead.assignedAt = now() }
    set(st => ({ leads: [lead, ...st.leads] }))
    get().log({ userId: byUserId, type: 'created', leadId: lead.id, text: l.source === 'own' ? `Added own lead · ${l.ownSource || 'Other'}` : `Lead received from ${SOURCE_LABEL[l.source]}${lead.campaign ? ` · ${lead.campaign}` : ''}` })
    if (duplicate) get().notifyOwners(`${userName(get(), byUserId)} added ${lead.name}, but this number already belongs to ${duplicate.assignedTo ? `${userName(get(), duplicate.assignedTo)}'s lead` : 'a lead in the inbox'}`, 'duplicate', '/admin/leads?view=duplicates')
    else if (l.source === 'own') get().notifyOwners(`${userName(get(), byUserId)} added their own lead · ${lead.name}`, 'lead', leadLink(lead.id))
    else get().notifyOwners(`New ${SOURCE_LABEL[l.source]} lead · ${lead.name}`, 'lead', '/admin/leads')
    return { lead, duplicate }
  },
  simulateIncomingLead: () => {
    const names = ['Arslan Haider', 'Sumbal Zafar', 'Talha Mirza', 'Nimra Kiani', 'Haris Satti', 'Areeba Gondal', 'Shoaib Abbasi', 'Mahnoor Rana']
    const src: LeadSource = (['facebook', 'instagram', 'whatsapp'] as const)[Math.floor(Math.random() * 3)]
    const proj = Math.random() < 0.6 ? 'fh' : 'fj'
    const { lead, duplicate } = get().addLead({
      name: names[Math.floor(Math.random() * names.length)], phone: `+923${Math.floor(100000000 + Math.random() * 899999999)}`, source: src, city: 'Rawalpindi',
      campaign: src === 'whatsapp' ? 'Click-to-WhatsApp · Plots' : proj === 'fh' ? 'Faisal Hills · Dec Launch' : 'Faisal Jewel · Shops', projectId: proj,
      interest: proj === 'fh' ? '10 Marla residential' : 'Shop · ground floor', budget: '80 Lac – 1 Cr', form: src === 'whatsapp' ? undefined : { 'Looking for': proj === 'fh' ? '10 Marla residential' : 'Shop', 'Budget': '80 Lac – 1 Cr', 'Best time to call': 'Evening' },
    }, null)
    if (!duplicate) {
      const s = get()
      const r = routeLead(lead, { rules: s.rules, users: s.users, leads: s.leads })
      if (r.assignTo) get().assignLeads([lead.id], r.assignTo, 'rule')
      else if (r.heldUntil) get().updateLead(lead.id, { heldUntil: r.heldUntil })
    }
    return get().leads.find(l => l.id === lead.id)!
  },
  assignLeads: (ids, toUserId, byUserId) => {
    set(s => ({ leads: s.leads.map(l => ids.includes(l.id) ? { ...l, assignedTo: toUserId, assignedAt: now(), duplicateOf: null, heldUntil: null } : l) }))
    const to = userName(get(), toUserId)
    ids.forEach(id => get().log({ userId: byUserId === 'rule' ? null : byUserId, type: 'assign', leadId: id, text: byUserId === 'rule' ? `Assigned to ${to} by an assignment rule` : `Assigned to ${to}` }))
    if (toUserId !== get().sessionUserId) get().notify(toUserId, ids.length === 1 ? `New lead assigned to you · ${get().leads.find(l => l.id === ids[0])?.name}` : `${ids.length} new leads assigned to you`, 'lead', ids.length === 1 ? leadLink(ids[0]) : '/admin/pipeline')
  },
  applyMoves: moves => {
    for (const m of moves) {
      const lead = get().leads.find(l => l.id === m.leadId); if (!lead) continue
      set(s => ({ leads: s.leads.map(l => l.id === m.leadId ? { ...l, assignedTo: m.to, assignedAt: now(), heldUntil: null, escalated: m.reason === 'escalate' ? true : l.escalated } : l) }))
      const to = userName(get(), m.to)
      get().log({ userId: null, type: 'assign', leadId: m.leadId, text: m.reason === 'escalate' ? `Not contacted within ${m.minutes} min · moved from ${userName(get(), m.from)} to ${to}` : `Overnight lead shared at 9 am · assigned to ${to}` })
      get().notify(m.to, `New lead assigned to you · ${lead.name}`, 'lead', leadLink(lead.id))
      if (m.reason === 'escalate') {
        get().notify(m.from!, `${lead.name} was moved to ${to} because nobody contacted them in ${m.minutes} min`, 'alert', leadLink(lead.id))
        get().notifyOwners(`${userName(get(), m.from)} did not contact ${lead.name} in ${m.minutes} min · moved to ${to}`, 'alert', leadLink(lead.id))
      }
    }
  },
  runTimedRules: () => {
    const s = get()
    const moves = dueMoves({ rules: s.rules, users: s.users, leads: s.leads })
    if (moves.length) get().applyMoves(moves)
    return moves.length
  },
  setStage: (id, stage, byUserId, opts = {}) => {
    const lead = get().leads.find(l => l.id === id); if (!lead || lead.stage === stage) return
    set(s => ({ leads: s.leads.map(l => l.id === id ? { ...l, stage, lostReason: opts.lostReason ?? l.lostReason, bookedValue: opts.bookedValue ?? l.bookedValue, unitKey: opts.unitKey ?? l.unitKey, firstContactAt: l.firstContactAt || (stage !== 'new' ? now() : undefined), nextFollowUp: ['booked', 'lost'].includes(stage) ? null : l.nextFollowUp } : l) }))
    const text = stage === 'lost' ? `Marked as lost · ${opts.lostReason}` : stage === 'booked' ? `Booked${opts.bookedValue ? ` · PKR ${opts.bookedValue.toLocaleString('en-PK')}` : ''}` : `Stage moved to ${STAGE_LABEL[stage]}`
    get().log({ userId: byUserId, type: stage === 'lost' ? 'lost' : stage === 'booked' ? 'booked' : 'stage', leadId: id, text })
    if (stage === 'booked') get().notifyOwners(`${userName(get(), byUserId)} booked ${lead.name}`, 'info', leadLink(id))
    if (['booked', 'lost'].includes(stage)) set(s => ({ tasks: s.tasks.map(t => t.leadId === id && !t.done ? { ...t, done: true } : t) }))
  },
  updateLead: (id, patch) => set(s => ({ leads: s.leads.map(l => l.id === id ? { ...l, ...patch } : l) })),
  logContact: (id, type, text, byUserId) => {
    set(s => ({ leads: s.leads.map(l => l.id === id ? { ...l, firstContactAt: l.firstContactAt || now(), stage: l.stage === 'new' && type !== 'note' ? 'contacted' : l.stage } : l) }))
    get().log({ userId: byUserId, type, leadId: id, text })
  },
  setFollowUp: (id, at, note, byUserId, type = 'call') => {
    const lead = get().leads.find(l => l.id === id)
    set(s => ({ leads: s.leads.map(l => l.id === id ? { ...l, nextFollowUp: { at, note } } : l), tasks: [...s.tasks.map(t => t.leadId === id && !t.done && t.type !== 'visit' ? { ...t, done: true } : t), { id: uid('t'), leadId: id, userId: lead?.assignedTo || byUserId, type, title: `${type === 'visit' ? 'Site visit' : type === 'whatsapp' ? 'WhatsApp' : 'Call'} · ${lead?.name}`, due: at, durationMin: type === 'visit' ? 90 : 30, done: false, note }] }))
    get().log({ userId: byUserId, type: type === 'visit' ? 'visit' : 'note', leadId: id, text: `${type === 'visit' ? 'Site visit booked' : 'Next follow-up set'} · ${new Date(at).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}${note ? ` · ${note}` : ''}` })
  },
  resolveDuplicate: (id, keepWithUserId, byUserId) => {
    const lead = get().leads.find(l => l.id === id); if (!lead) return
    const orig = get().leads.find(l => l.id === lead.duplicateOf)
    if (orig) {
      // merge: keep the original record, move the client to the chosen agent, move the second copy's history across, drop the copy
      set(s => ({
        leads: s.leads.filter(l => l.id !== id).map(l => l.id === orig.id ? { ...l, assignedTo: keepWithUserId, assignedAt: now() } : l),
        tasks: s.tasks.map(t => t.leadId === id ? { ...t, leadId: orig.id } : t),
        chats: s.chats.map(c => c.leadId === id ? { ...c, leadId: orig.id } : c),
      }))
      get().log({ userId: byUserId, type: 'assign', leadId: orig.id, text: `Duplicate resolved · client kept with ${userName(get(), keepWithUserId)}` })
      if (keepWithUserId !== byUserId) get().notify(keepWithUserId, `${orig.name} is now yours (duplicate resolved)`, 'lead', leadLink(orig.id))
    } else set(s => ({ leads: s.leads.map(l => l.id === id ? { ...l, duplicateOf: null, assignedTo: keepWithUserId, assignedAt: now() } : l) }))
  },

  addTask: t => set(s => ({ tasks: [...s.tasks, { ...t, id: uid('t'), done: false }] })),
  toggleTask: id => set(s => ({ tasks: s.tasks.map(t => t.id === id ? { ...t, done: !t.done } : t) })),
  deleteTask: id => set(s => ({ tasks: s.tasks.filter(t => t.id !== id) })),

  sendChat: (leadId, text, byUserId, attachment) => {
    const lead = get().leads.find(l => l.id === leadId)
    // live: the message really goes out through WhatsApp on this phone or computer (opened in a new tab)
    const win = LIVE && lead ? window.open('', '_blank') : null
    set(s => ({ chats: [...s.chats, { id: uid('c'), leadId, from: 'agent', userId: byUserId, text, at: now(), attachment, read: true }] }))
    get().logContact(leadId, 'whatsapp', attachment ? `WhatsApp · sent ${attachment.name}` : `WhatsApp · ${text.slice(0, 80)}`, byUserId)
    if (LIVE) { if (lead) void import('../lib/whatsapp').then(m => m.deliver(win, lead, text, attachment)); return }
    // demo: the client "reads" and sometimes answers, so the demo feels alive
    setTimeout(() => {
      const replies = attachment?.kind === 'pdf' ? ['JazakAllah, I received the plan. Let me check with my family.', 'Thanks, the plan looks good.'] : ['Ok, thank you.', 'Ji, noted.', 'Can we talk in the evening?', 'Please share the location as well.']
      set(s => ({ chats: [...s.chats, { id: uid('c'), leadId, from: 'client', text: replies[Math.floor(Math.random() * replies.length)], at: new Date().toISOString(), read: false }] }))
      if (attachment?.planId) get().markPlanOpened(attachment.planId)
    }, 2600)
  },
  logClientReply: (leadId, text, byUserId) => {
    set(s => ({ chats: [...s.chats, { id: uid('c'), leadId, from: 'client', userId: byUserId, text, at: now(), read: true }] }))
    get().logContact(leadId, 'whatsapp', `Client replied · ${text.slice(0, 80)}`, byUserId)
  },
  markChatRead: leadId => { if (get().chats.some(c => c.leadId === leadId && !c.read)) set(s => ({ chats: s.chats.map(c => c.leadId === leadId && !c.read ? { ...c, read: true } : c) })) },

  toggleRule: id => set(s => ({ rules: s.rules.map(r => r.id === id ? { ...r, on: !r.on } : r) })),
  addRule: r => set(s => ({ rules: [...s.rules, { ...r, id: uid('r'), on: true, order: Math.max(0, ...s.rules.map(x => x.order ?? 0)) + 1 }] })),
  updateRule: (id, patch) => set(s => ({ rules: s.rules.map(r => r.id === id ? { ...r, ...patch } : r) })),
  moveRule: (id, dir) => set(s => {
    const list = [...s.rules].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    const i = list.findIndex(r => r.id === id); const j = i + dir
    if (i < 0 || j < 0 || j >= list.length) return {}
    ;[list[i], list[j]] = [list[j], list[i]]
    return { rules: list.map((r, k) => (r.order === k + 1 ? r : { ...r, order: k + 1 })) }
  }),
  deleteRule: id => set(s => ({ rules: s.rules.filter(r => r.id !== id) })),

  setUnitStatus: (key, status, byUserId, label, leadId) => {
    set(s => ({ unitOverrides: { ...s.unitOverrides, [key]: { status, heldBy: status === 'hold' ? byUserId : undefined, leadId, until: status === 'hold' ? addHours(new Date(), 24).toISOString() : undefined } } }))
    const lead = leadId ? get().leads.find(l => l.id === leadId) : undefined
    get().log({ userId: byUserId, type: status === 'hold' ? 'hold' : 'status', leadId, text: status === 'hold' ? `${label} held for 24 hours${lead ? ` for ${lead.name}` : ''}` : `${label} status changed to ${status === 'available' ? 'Available' : status === 'booked' ? 'Booked' : status === 'sold' ? 'Sold' : 'On hold'}`, target: label })
  },
  bulkUnitStatus: (changes, byUserId) => {
    if (!changes.length) return
    set(s => { const o = { ...s.unitOverrides }; for (const c of changes) o[c.key] = { status: c.status }; return { unitOverrides: o } })
    get().log({ userId: byUserId, type: 'status', text: `Imported the status of ${changes.length} units`, target: 'Inventory' })
  },
  updatePrice: (id, patch, byUserId) => {
    set(s => ({ priceList: s.priceList.map(p => p.id === id ? { ...p, ...patch } : p) }))
    const p = get().priceList.find(x => x.id === id)
    get().log({ userId: byUserId, type: 'status', text: `Price list updated · ${p?.category} · PKR ${p?.rate.toLocaleString('en-PK')} / sq ft`, target: 'Price list' })
  },

  savePlan: (p, limit) => {
    const s = get()
    const n = Math.max(411, ...s.plans.map(p => +p.ref.split('-').pop()! || 0)) + 1
    const needsApproval = p.discount > limit
    const plan: PaymentPlan = { ...p, id: uid('pp'), ref: `PP-${new Date().getFullYear()}-${String(n).padStart(4, '0')}${LIVE ? `-${uid('').slice(1, 4).toUpperCase()}` : ''}`, createdAt: now(), status: needsApproval ? 'pending' : 'issued' }
    set(st => ({ plans: [plan, ...st.plans] }))
    get().log({ userId: p.createdBy, type: needsApproval ? 'approval' : 'plan', leadId: p.leadId, text: needsApproval ? `Requested approval for a discount of PKR ${p.discount}/sq ft on ${p.unitLabel}` : `Payment plan ${plan.ref} created · ${p.unitLabel}`, target: p.unitLabel })
    if (needsApproval) {
      set(st => ({ approvals: [{ id: uid('ap'), planId: plan.id, requestedBy: p.createdBy, at: now(), discount: p.discount, limit, status: 'pending' }, ...st.approvals] }))
      get().notifyOwners(`${userName(get(), p.createdBy)} needs approval: PKR ${p.discount}/sq ft discount on ${p.unitLabel}`, 'approval', '/admin/payment-plans?tab=approvals')
    } else get().addDoc({ name: `${plan.ref} · ${p.clientName || 'Client'}.pdf`, projectId: p.projectId, unitKey: p.unitKey, category: 'Generated plan', size: '180 KB', by: p.createdBy, planId: plan.id })
    return plan
  },
  decideApproval: (id, approve, byUserId) => {
    const ap = get().approvals.find(a => a.id === id); if (!ap) return
    set(s => ({ approvals: s.approvals.map(a => a.id === id ? { ...a, status: approve ? 'approved' : 'declined' } : a), plans: s.plans.map(p => p.id === ap.planId ? { ...p, status: approve ? 'issued' : 'declined' } : p) }))
    const plan = get().plans.find(p => p.id === ap.planId)
    get().log({ userId: byUserId, type: 'approval', leadId: plan?.leadId, text: `${approve ? 'Approved' : 'Declined'} discount PKR ${ap.discount}/sq ft · ${plan?.unitLabel}` })
    get().notify(ap.requestedBy, `Your discount on ${plan?.unitLabel} was ${approve ? 'approved' : 'declined'}`, 'approval', '/admin/payment-plans')
    if (approve && plan) get().addDoc({ name: `${plan.ref} · ${plan.clientName || 'Client'}.pdf`, projectId: plan.projectId, unitKey: plan.unitKey, category: 'Generated plan', size: '180 KB', by: plan.createdBy, planId: plan.id })
  },
  markPlanOpened: planId => set(s => ({ plans: s.plans.map(p => p.id === planId ? { ...p, opened: true } : p) })),

  addDoc: d => set(s => ({ docs: [{ ...d, id: d.id || uid('d'), at: now() }, ...s.docs] })),
  deleteDoc: id => set(s => ({ docs: s.docs.filter(d => d.id !== id) })),

  addUser: (u, byUserId) => {
    set(s => ({ users: [...s.users, { ...u, id: uid('u'), joined: now(), active: true, onDuty: true }] }))
    get().log({ userId: byUserId, type: 'user', text: `Created account for ${u.name} (${u.role})`, target: 'Users' })
  },
  updateUser: (id, patch) => {
    const before = get().users.find(u => u.id === id)
    set(s => ({ users: s.users.map(u => u.id === id ? { ...u, ...patch } : u) }))
    if (patch.active === false && before?.active) {
      // leaving employee: their open leads go back to the owner's inbox
      set(s => ({ leads: s.leads.map(l => l.assignedTo === id && !['booked', 'lost'].includes(l.stage) ? { ...l, assignedTo: null } : l) }))
      get().log({ userId: get().sessionUserId, type: 'user', text: `Deactivated ${before.name} · open leads returned to the inbox`, target: 'Users' })
    }
    if (patch.active === true && before && !before.active) get().log({ userId: get().sessionUserId, type: 'user', text: `Reactivated ${before.name}`, target: 'Users' })
  },

  addExpenseProject: (p, byUserId) => {
    const id = uid('ep')
    set(s => ({ expenseProjects: [...s.expenseProjects, { ...p, id }] }))
    get().log({ userId: byUserId, type: 'expense', text: `Created project ${p.name}`, target: 'Project expenses' })
    if (p.managerId && p.managerId !== byUserId) get().notify(p.managerId, `You are the project manager of ${p.name}`, 'info', `/admin/projects/${id}`)
    return id
  },
  updateExpenseProject: (id, patch) => set(s => ({ expenseProjects: s.expenseProjects.map(p => p.id === id ? { ...p, ...patch } : p) })),
  saveProjectExpense: (e, byUserId) => {
    const proj = get().expenseProjects.find(p => p.id === e.projectId)
    if (e.id) set(s => ({ projectExpenses: s.projectExpenses.map(x => x.id === e.id ? { ...x, ...e } as ProjectExpense : x) }))
    else set(s => ({ projectExpenses: [{ ...e, id: uid('pe'), createdAt: now() } as ProjectExpense, ...s.projectExpenses] }))
    get().log({ userId: byUserId, type: 'expense', text: `${e.id ? 'Edited' : 'Recorded'} PKR ${e.amount.toLocaleString('en-PK')} · ${e.category} · ${proj?.name}`, target: 'Project expenses' })
  },
  deleteProjectExpense: (id, byUserId) => {
    const e = get().projectExpenses.find(x => x.id === id)
    set(s => ({ projectExpenses: s.projectExpenses.filter(x => x.id !== id) }))
    if (e) get().log({ userId: byUserId, type: 'expense', text: `Deleted PKR ${e.amount.toLocaleString('en-PK')} · ${e.category} entry`, target: 'Project expenses' })
  },
  saveOfficeExpense: (e, byUserId) => {
    if (e.id) set(s => ({ officeExpenses: s.officeExpenses.map(x => x.id === e.id ? { ...x, ...e } as OfficeExpense : x) }))
    else set(s => ({ officeExpenses: [{ ...e, id: uid('oe'), createdAt: now() } as OfficeExpense, ...s.officeExpenses] }))
    get().log({ userId: byUserId, type: 'expense', text: `${e.id ? 'Edited' : 'Recorded'} office expense PKR ${e.amount.toLocaleString('en-PK')} · ${e.category}`, target: 'Office expenses' })
  },
  deleteOfficeExpense: (id, byUserId) => {
    const e = get().officeExpenses.find(x => x.id === id)
    set(s => ({ officeExpenses: s.officeExpenses.filter(x => x.id !== id) }))
    if (e) get().log({ userId: byUserId, type: 'expense', text: `Deleted office expense PKR ${e.amount.toLocaleString('en-PK')} · ${e.category}`, target: 'Office expenses' })
  },

  loadStartingData: byUserId => {
    const s = get()
    const patch: Partial<Data> = {}
    if (!s.priceList.length) patch.priceList = seedPriceList()
    if (!s.towerUnits.length) patch.towerUnits = seedTowerUnits().map(u => ({ ...u, status: 'available' as UnitStatus }))
    if (!s.rules.length) patch.rules = seedRules()
    const have = new Set(s.docs.map(d => d.id))
    const docs = seedDocs(byUserId).filter(d => !have.has(d.id))
    if (docs.length) patch.docs = [...docs, ...s.docs]
    set(patch)
    get().log({ userId: byUserId, type: 'status', text: 'Loaded the starting price list, tower units, rules and documents', target: 'Settings' })
  },
  importOfficeExpenses: (rows, byUserId) => {
    if (!rows.length) return
    const at = now()
    set(s => ({ officeExpenses: [...rows.map(r => ({ ...r, id: uid('oe'), createdAt: at, enteredBy: byUserId }) as OfficeExpense), ...s.officeExpenses] }))
    get().log({ userId: byUserId, type: 'expense', text: `Imported ${rows.length} office expenses · PKR ${rows.reduce((t, r) => t + r.amount, 0).toLocaleString('en-PK')}`, target: 'Office expenses' })
  },
  importProjectExpenses: (projectId, rows, byUserId) => {
    if (!rows.length) return
    const at = now(); const proj = get().expenseProjects.find(p => p.id === projectId)
    set(s => ({ projectExpenses: [...rows.map(r => ({ ...r, projectId, id: uid('pe'), createdAt: at, enteredBy: byUserId }) as ProjectExpense), ...s.projectExpenses] }))
    get().log({ userId: byUserId, type: 'expense', text: `Imported ${rows.length} expenses · PKR ${rows.reduce((t, r) => t + r.amount, 0).toLocaleString('en-PK')} · ${proj?.name}`, target: 'Project expenses' })
  },
  saveUnit: (u, byUserId) => {
    const exists = get().towerUnits.some(x => x.key === u.key)
    // the form shows the current status, so it replaces any earlier status change made from the map or unit panel
    set(s => { const { [u.key]: _, ...rest } = s.unitOverrides; return { towerUnits: exists ? s.towerUnits.map(x => x.key === u.key ? u : x) : [...s.towerUnits, u], unitOverrides: rest } })
    get().log({ userId: byUserId, type: 'status', text: `${exists ? 'Edited' : 'Added'} ${u.number} · ${u.category} · ${u.area.toLocaleString('en-PK')} sq ft`, target: 'Inventory' })
  },
  deleteUnit: (key, byUserId) => {
    const u = get().towerUnits.find(x => x.key === key); if (!u) return
    set(s => { const { [key]: _, ...rest } = s.unitOverrides; return { towerUnits: s.towerUnits.filter(x => x.key !== key), unitOverrides: rest } })
    get().log({ userId: byUserId, type: 'status', text: `Removed ${u.number} from the inventory`, target: 'Inventory' })
  },
  addPriceRow: (p, byUserId) => {
    set(s => ({ priceList: [...s.priceList, { ...p, id: uid('p') }] }))
    get().log({ userId: byUserId, type: 'status', text: `Price list · added ${p.category} at PKR ${p.rate.toLocaleString('en-PK')} / sq ft`, target: 'Price list' })
  },
  resetDemo: () => { if (LIVE) return; const uidNow = get().sessionUserId; set({ ...fresh(), sessionUserId: uidNow }) },
}), {
  name: LIVE ? 'dastoor-live' : 'dastoor-demo',
  version: VERSION,
  migrate: () => fresh() as any,
  // live mode keeps nothing in the browser: everything comes from Supabase after sign-in
  partialize: s => { if (LIVE) return {} as any; const { toasts, booting, ...rest } = s; return rest as any },
}))

/** The signed-in user, or null. */
export const useMe = () => useStore(s => s.users.find(u => u.id === s.sessionUserId) || null)
export const useUserName = () => { const users = useStore(s => s.users); return (id?: string | null) => users.find(u => u.id === id)?.name || (id ? 'Unknown' : 'System') }
