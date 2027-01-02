import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { addHours } from 'date-fns'
import { normalizePhone, uid } from '../lib/format'
import { SALES_PROJECTS, seedAll, seedDocs, seedPriceList, seedRules, seedTowerUnits, seedUsers } from '../data/seed'
import { LIVE } from '../lib/supabase'
import { bulk } from '../lib/bulk'
import { dueMoves, ownLeadStays, routeLead, type Move } from '../lib/rules'
import type { Activity, Approval, Bill, ChatMessage, Doc, ExpenseProject, Investor, InvestorMoneyKind, Lead, LeadSource, MapSheet, MoneyEntry, Notification, OfficeExpense, PaymentPlan, PriceRow, ProjectExpense, ProjectSale, Rule, SalesProject, Stage, Task, Unit, UnitOverride, UnitStatus, User } from '../data/types'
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
  /** the towns and high-rises Dastoor sells (added and removed in Inventory) */
  salesProjects: SalesProject[]
  investors: Investor[]
  bills: Bill[]
}

type State = Data & {
  version: number
  sessionUserId: string | null
  /** set instead of sessionUserId when an investor is signed in: they only get the read-only investor page */
  investorSessionId: string | null
  /** live mode: the database is missing tables added by an update (supabase/schema.sql has to be run again) */
  schemaOld: boolean
  /** live mode: true while the saved sign-in is checked and the data loads */
  booting: boolean
  toasts: { id: string; text: string; tone: 'ok' | 'warn' | 'err' }[]
}

type Actions = {
  login: (email: string, password: string) => User | null
  /** demo mode: signs an investor in to their own read-only page */
  loginInvestor: (email: string, password: string) => boolean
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
  /** pin a unit on an uploaded plan (or take it off with null); its status is left alone */
  placeUnit: (key: string, pos: { mapId: string; x: number; y: number } | null) => void
  addPriceRow: (p: Omit<PriceRow, 'id'>, byUserId: string) => void

  /** adds a town or high-rise, or saves changes to one (matched by id) */
  saveSalesProject: (p: Omit<SalesProject, 'id'> & { id?: string }, byUserId: string) => SalesProject
  /** removes a project with its units, statuses and price list rows; plans, leads and documents are kept */
  deleteSalesProject: (id: string, byUserId: string) => void
  addMapSheets: (projectId: string, sheets: MapSheet[], byUserId: string) => void
  renameMapSheet: (projectId: string, sheetId: string, name: string) => void
  /** removes a sheet; units pinned on it stay in the inventory without a position */
  removeMapSheet: (projectId: string, sheetId: string, byUserId: string) => void

  addInvestor: (i: Omit<Investor, 'id' | 'createdAt' | 'active'> & { id?: string }, byUserId: string) => Investor
  updateInvestor: (id: string, patch: Partial<Investor>) => void
  deleteInvestor: (id: string, byUserId: string) => void
  addInvestorMoney: (id: string, kind: InvestorMoneyKind, entry: Omit<MoneyEntry, 'id'>, byUserId: string) => void
  removeInvestorMoney: (id: string, kind: InvestorMoneyKind, entryId: string, byUserId: string) => void
  /** records (or with null, undoes) the sale of a construction project */
  setProjectSale: (projectId: string, sale: ProjectSale | null, byUserId: string) => void

  saveBill: (b: Omit<Bill, 'id' | 'ref' | 'createdAt'> & { id?: string }, byUserId: string) => Bill
  deleteBill: (id: string, byUserId: string) => void
  resetDemo: () => void
}

const VERSION = 6
/** Nothing loaded: live mode starts like this and fills from Supabase after sign-in. */
export const emptyData = (): Data => ({
  users: [], leads: [], activities: [], tasks: [], chats: [], rules: [], notifications: [], priceList: [], towerUnits: [], unitOverrides: {},
  plans: [], approvals: [], docs: [], expenseProjects: [], projectExpenses: [], officeExpenses: [], salesProjects: [], investors: [], bills: [],
})
const fresh = (): Omit<State, 'toasts' | 'booting'> => LIVE
  ? { version: VERSION, sessionUserId: null, investorSessionId: null, schemaOld: false, ...emptyData() }
  : { version: VERSION, sessionUserId: null, investorSessionId: null, schemaOld: false, ...emptyData(), users: seedUsers(), priceList: seedPriceList(), towerUnits: seedTowerUnits(), salesProjects: SALES_PROJECTS.map(p => ({ ...p })), ...seedAll() }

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
    set({ sessionUserId: u.id, investorSessionId: null })
    get().log({ userId: u.id, type: 'login', text: 'Signed in', target: 'Security' })
    return u
  },
  loginInvestor: (email, password) => {
    if (LIVE) return false // live sign-in goes through Supabase Auth (lib/live.ts)
    const v = email.trim().toLowerCase()
    const i = get().investors.find(x => x.loginEmail.toLowerCase() === v || (!!x.phone && normalizePhone(x.phone) === normalizePhone(email)))
    if (!i || !i.active || !i.password || i.password !== password) return false
    set({ investorSessionId: i.id, sessionUserId: null })
    return true
  },
  logout: () => {
    if (LIVE) { void import('../lib/live').then(m => m.liveSignOut()); return }
    set({ sessionUserId: null, investorSessionId: null, toasts: [] })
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
      id: uid('l'), city: '', campaign: l.source === 'own' ? 'Agent-sourced' : l.source === 'website' ? 'dastoor.pk contact form' : '', projectId: s.salesProjects[0]?.id || '', interest: '', budget: '',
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
    const disc = `PKR ${p.discount.toLocaleString('en-PK')}${p.lumpSum ? '' : '/sq ft'}`
    get().log({ userId: p.createdBy, type: needsApproval ? 'approval' : 'plan', leadId: p.leadId, text: needsApproval ? `Requested approval for a discount of ${disc} on ${p.unitLabel}` : `Payment plan ${plan.ref} created · ${p.unitLabel}`, target: p.unitLabel })
    if (needsApproval) {
      set(st => ({ approvals: [{ id: uid('ap'), planId: plan.id, requestedBy: p.createdBy, at: now(), discount: p.discount, limit, status: 'pending', ...(p.lumpSum ? { flat: true } : {}) }, ...st.approvals] }))
      get().notifyOwners(`${userName(get(), p.createdBy)} needs approval: ${disc} discount on ${p.unitLabel}`, 'approval', '/admin/payment-plans?tab=approvals')
    } else get().addDoc({ name: `${plan.ref} · ${p.clientName || 'Client'}.pdf`, projectId: p.projectId, unitKey: p.unitKey, category: 'Generated plan', size: '180 KB', by: p.createdBy, planId: plan.id })
    return plan
  },
  decideApproval: (id, approve, byUserId) => {
    const ap = get().approvals.find(a => a.id === id); if (!ap) return
    set(s => ({ approvals: s.approvals.map(a => a.id === id ? { ...a, status: approve ? 'approved' : 'declined' } : a), plans: s.plans.map(p => p.id === ap.planId ? { ...p, status: approve ? 'issued' : 'declined' } : p) }))
    const plan = get().plans.find(p => p.id === ap.planId)
    get().log({ userId: byUserId, type: 'approval', leadId: plan?.leadId, text: `${approve ? 'Approved' : 'Declined'} discount PKR ${ap.discount.toLocaleString('en-PK')}${ap.flat ? '' : '/sq ft'} · ${plan?.unitLabel}` })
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
  placeUnit: (key, pos) => set(s => ({ towerUnits: s.towerUnits.map(u => u.key === key ? { ...u, mapId: pos?.mapId, x: pos?.x, y: pos?.y } : u) })),
  addPriceRow: (p, byUserId) => {
    set(s => ({ priceList: [...s.priceList, { ...p, id: uid('p') }] }))
    get().log({ userId: byUserId, type: 'status', text: `Price list · added ${p.category} at PKR ${p.rate.toLocaleString('en-PK')} / sq ft`, target: 'Price list' })
  },

  saveSalesProject: (p, byUserId) => {
    const before = p.id ? get().salesProjects.find(x => x.id === p.id) : undefined
    const proj: SalesProject = before ? { ...before, ...p, id: before.id } : { ...p, id: p.id || uid('sp'), createdAt: now() }
    set(s => ({ salesProjects: before ? s.salesProjects.map(x => x.id === proj.id ? proj : x) : [...s.salesProjects, proj] }))
    get().log({ userId: byUserId, type: 'status', text: `${before ? 'Edited' : 'Added'} project ${proj.name} (${proj.kind === 'tower' ? 'high-rise' : 'town with plots'})`, target: 'Inventory' })
    return proj
  },
  deleteSalesProject: (id, byUserId) => {
    const p = get().salesProjects.find(x => x.id === id); if (!p) return
    const units = get().towerUnits.filter(u => u.projectId === id).length
    bulk(() => set(s => ({
      salesProjects: s.salesProjects.filter(x => x.id !== id),
      towerUnits: s.towerUnits.filter(u => u.projectId !== id),
      priceList: s.priceList.filter(r => r.projectId !== id),
      // plans already made keep printing the project's name
      plans: s.plans.map(pl => pl.projectId === id && !pl.projectName ? { ...pl, projectName: p.name, developer: pl.developer ?? p.developer } : pl),
      unitOverrides: Object.fromEntries(Object.entries(s.unitOverrides).filter(([k]) => !k.startsWith(`${id}:`))),
    })))
    get().log({ userId: byUserId, type: 'status', text: `Deleted project ${p.name}${units ? ` and its ${units} units` : ''}`, target: 'Inventory' })
  },
  addMapSheets: (projectId, sheets, byUserId) => {
    const p = get().salesProjects.find(x => x.id === projectId); if (!p || !sheets.length) return
    set(s => ({ salesProjects: s.salesProjects.map(x => x.id === projectId ? { ...x, maps: [...(x.maps || []), ...sheets] } : x) }))
    get().log({ userId: byUserId, type: 'status', text: `Uploaded ${sheets.length === 1 ? 'a plan' : `${sheets.length} plan pages`} for ${p.name}`, target: 'Master plans' })
  },
  renameMapSheet: (projectId, sheetId, name) => set(s => ({ salesProjects: s.salesProjects.map(x => x.id === projectId ? { ...x, maps: (x.maps || []).map(m => m.id === sheetId ? { ...m, name } : m) } : x) })),
  removeMapSheet: (projectId, sheetId, byUserId) => {
    const p = get().salesProjects.find(x => x.id === projectId); const sheet = p?.maps?.find(m => m.id === sheetId); if (!p || !sheet) return
    bulk(() => set(s => ({
      salesProjects: s.salesProjects.map(x => x.id === projectId ? { ...x, maps: (x.maps || []).filter(m => m.id !== sheetId) } : x),
      towerUnits: s.towerUnits.map(u => u.mapId === sheetId ? { ...u, mapId: undefined, x: undefined, y: undefined } : u),
    })))
    get().log({ userId: byUserId, type: 'status', text: `Removed the plan "${sheet.name}" from ${p.name}`, target: 'Master plans' })
  },

  addInvestor: (i, byUserId) => {
    const inv: Investor = { ...i, id: i.id || uid('inv'), active: true, createdAt: now(), createdBy: byUserId }
    set(s => ({ investors: [...s.investors, inv] }))
    get().log({ userId: byUserId, type: 'user', text: `Created an investor profile for ${inv.name}`, target: 'Investors' })
    return inv
  },
  updateInvestor: (id, patch) => set(s => ({ investors: s.investors.map(x => x.id === id ? { ...x, ...patch } : x) })),
  deleteInvestor: (id, byUserId) => {
    const inv = get().investors.find(x => x.id === id); if (!inv) return
    set(s => ({ investors: s.investors.filter(x => x.id !== id), expenseProjects: s.expenseProjects.map(p => p.investorId === id ? { ...p, investorId: undefined } : p) }))
    get().log({ userId: byUserId, type: 'user', text: `Deleted the investor profile of ${inv.name}`, target: 'Investors' })
  },
  addInvestorMoney: (id, kind, entry, byUserId) => {
    const inv = get().investors.find(x => x.id === id); if (!inv) return
    set(s => ({ investors: s.investors.map(x => x.id === id ? { ...x, [kind]: [...(x[kind] || []), { ...entry, id: uid('m') }] } : x) }))
    get().log({ userId: byUserId, type: 'expense', text: kind === 'profits' ? `Added a profit of PKR ${entry.amount.toLocaleString('en-PK')} to the account of investor ${inv.name}` : `${kind === 'contributions' ? 'Received' : 'Paid out'} PKR ${entry.amount.toLocaleString('en-PK')} ${kind === 'contributions' ? 'from' : 'to'} investor ${inv.name}`, target: 'Investors' })
  },
  removeInvestorMoney: (id, kind, entryId, byUserId) => {
    const inv = get().investors.find(x => x.id === id); const e = inv?.[kind]?.find(m => m.id === entryId); if (!inv || !e) return
    set(s => ({ investors: s.investors.map(x => x.id === id ? { ...x, [kind]: (x[kind] || []).filter(m => m.id !== entryId) } : x) }))
    get().log({ userId: byUserId, type: 'expense', text: `Deleted a ${kind === 'contributions' ? 'payment received from' : kind === 'profits' ? 'profit added for' : 'payout to'} investor ${inv.name} · PKR ${e.amount.toLocaleString('en-PK')}`, target: 'Investors' })
  },
  setProjectSale: (projectId, sale, byUserId) => {
    const p = get().expenseProjects.find(x => x.id === projectId); if (!p) return
    set(s => ({ expenseProjects: s.expenseProjects.map(x => x.id === projectId ? (sale ? { ...x, sale, status: 'completed', endDate: x.endDate || sale.date } : { ...x, sale: null }) : x) }))
    get().log({ userId: byUserId, type: 'expense', text: sale ? `Recorded the sale of ${p.name} for PKR ${sale.price.toLocaleString('en-PK')}` : `Removed the sale of ${p.name}`, target: 'Project expenses' })
  },

  saveBill: (b, byUserId) => {
    const before = b.id ? get().bills.find(x => x.id === b.id) : undefined
    if (before) {
      const bill: Bill = { ...before, ...b, id: before.id, ref: before.ref, createdAt: before.createdAt }
      set(s => ({ bills: s.bills.map(x => x.id === bill.id ? bill : x) }))
      get().log({ userId: byUserId, type: 'plan', text: `Edited ${bill.kind.toLowerCase()} ${bill.ref} · ${bill.clientName}`, target: 'Bills' })
      return bill
    }
    const prefix = ({ Bill: 'BILL', Invoice: 'INV', Receipt: 'RCPT', Quotation: 'QTN' } as const)[b.kind]
    const n = Math.max(0, ...get().bills.filter(x => x.ref.startsWith(`${prefix}-`)).map(x => +x.ref.split('-')[2] || 0)) + 1
    const bill: Bill = { ...b, id: uid('b'), ref: `${prefix}-${new Date().getFullYear()}-${String(n).padStart(4, '0')}${LIVE ? `-${uid('').slice(1, 4).toUpperCase()}` : ''}`, createdAt: now() }
    set(s => ({ bills: [bill, ...s.bills] }))
    get().log({ userId: byUserId, type: 'plan', text: `Created ${bill.kind.toLowerCase()} ${bill.ref} · ${bill.clientName} · PKR ${bill.total.toLocaleString('en-PK')}`, target: 'Bills' })
    return bill
  },
  deleteBill: (id, byUserId) => {
    const b = get().bills.find(x => x.id === id); if (!b) return
    set(s => ({ bills: s.bills.filter(x => x.id !== id) }))
    get().log({ userId: byUserId, type: 'plan', text: `Deleted ${b.kind.toLowerCase()} ${b.ref} · ${b.clientName}`, target: 'Bills' })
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
/** The towns and high-rises Dastoor sells. */
export const useProjects = () => useStore(s => s.salesProjects)
export const useUserName = () => { const users = useStore(s => s.users); return (id?: string | null) => users.find(u => u.id === id)?.name || (id ? 'Unknown' : 'System') }
