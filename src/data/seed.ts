import { addDays, addHours, addMinutes, setHours, setMinutes, startOfDay, subDays, subHours, subMinutes } from 'date-fns'
import { calculatePlan } from '../lib/calc'
import type { Approval, Activity, Bill, ChatMessage, Doc, ExpenseProject, Investor, Lead, LeadSource, Notification, OfficeExpense, PaymentPlan, PriceRow, ProjectExpense, Rule, SalesProject, Stage, Task, Unit, User } from './types'

/** Small seeded random generator so the demo data is the same on every device. */
export function rng(seed: number) {
  let a = seed >>> 0
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
const pick = <T,>(r: () => number, a: readonly T[]) => a[Math.floor(r() * a.length)]
const iso = (d: Date) => d.toISOString()

/** The standard assignment rules. `shops` is the agent who handles Faisal Jewel shop leads (rule 2 stays off until one is chosen). */
export function seedRules(shops?: { id: string; name: string }): Rule[] {
  return [
    { id: 'r1', order: 1, kind: 'assign', match: { sources: ['facebook', 'instagram'], projectId: 'fh' }, action: 'turn', when: ['Facebook', 'Instagram', 'Project: Faisal Hills'], then: 'Share in turn between on-duty agents', on: true },
    { id: 'r2', order: 2, kind: 'assign', match: { projectId: 'fj', keyword: 'shop' }, action: 'agent', agentId: shops?.id, when: ['Interested in: Shops', 'Project: Faisal Jewel'], then: shops ? `Assign to ${shops.name} (shops specialist)` : 'Assign to the shops specialist (edit to choose the agent)', on: !!shops },
    { id: 'r3', order: 3, kind: 'assign', match: { sources: ['whatsapp'], night: true }, action: 'owner', when: ['WhatsApp', 'Arrives 9 pm – 9 am'], then: 'Keep in owner inbox until 9 am, then share in turn', on: true },
    { id: 'r4', order: 4, kind: 'own', when: ['Agent-added lead'], then: 'Stays with the agent who added it · owner notified', on: true },
    { id: 'r5', order: 5, kind: 'escalate', minutes: 15, when: ['Not contacted in 15 min'], then: 'Move to the next agent and alert the owner', on: true },
    { id: 'r6', order: 6, kind: 'assign', match: { minBudgetCr: 3 }, action: 'owner', when: ['Budget above 3 Crore'], then: 'Send to the owner to handle personally', on: false },
  ]
}

/** The original developer documents shipped in public/docs. */
export function seedDocs(by: string): Doc[] {
  const at = new Date().toISOString()
  return [
    { id: 'd1', name: 'Faisal Hills master plan (May 2026).pdf', projectId: 'fh', category: 'Master plan', size: '5.7 MB', by, at, file: 'docs/faisal-hills-master-plan.pdf' },
    { id: 'd3', name: 'Shop 237 payment plan.pdf', projectId: 'fj', unitKey: 'fj:shop:237', category: 'Payment plan', size: '29 KB', by, at, file: 'docs/shop-237-payment-plan.pdf' },
    { id: 'd4', name: 'Shop 335 payment plan.pdf', projectId: 'fj', unitKey: 'fj:shop:335', category: 'Payment plan', size: '16 KB', by, at, file: 'docs/shop-335-payment-plan.pdf' },
    { id: 'd5', name: 'Apartment 920 payment plan.pdf', projectId: 'fj', unitKey: 'fj:apt:920', category: 'Payment plan', size: '32 KB', by, at, file: 'docs/apartment-920-payment-plan.pdf' },
    { id: 'd6', name: 'Apartment 1019 instalment plan.pdf', projectId: 'fj', unitKey: 'fj:apt:1019', category: 'Payment plan', size: '32 KB', by, at, file: 'docs/apartment-1019-payment-plan.pdf' },
    { id: 'd7', name: 'The Hills Residences updated payment plan.pdf', projectId: 'hr', category: 'Payment plan', size: '27 KB', by, at, file: 'docs/hills-residences-payment-plan.pdf' },
  ]
}

export const PLOT_CATEGORIES = ["75' x 120'", "50' x 90'", "40' x 80'", "35' x 70'", "30' x 60'", "30' x 50'", "25' x 50'", "20.5' x 40'", 'Commercial']
export const PLOT_AREAS = [9000, 4500, 3200, 2450, 1800, 1500, 1250, 820, 1800]
export const PLOT_COLORS = ['#DFFF7F', '#FF9F7F', '#EAAF9F', '#F5B766', '#FFD147', '#F8F054', '#FFFF7F', '#E3C7FF', '#00BFFF']

/** The id of the project that uses the built-in master plan (its plots are read from public/masterplan). */
export const BUILTIN_PLAN_ID = 'fh'
/** The projects the dashboard starts with. After that the list lives in the store / database and can be changed in Inventory. */
export const SALES_PROJECTS: SalesProject[] = [
  { id: 'fh', name: 'Faisal Hills', developer: 'Faisal Town (Pvt) Ltd', kind: 'plots', location: 'Faisal Hills, Islamabad – Rawalpindi', hasMap: true },
  { id: 'fj', name: 'Faisal Jewel', developer: 'Zedem Properties', kind: 'tower', location: 'Faisal Town, Islamabad' },
  { id: 'hr', name: 'The Hills Residences', developer: 'Square Four Developments', kind: 'tower', location: 'Faisal Hills' },
]

export function seedUsers(): User[] {
  const now = new Date()
  const u = (id: string, name: string, role: User['role'], email: string, phone: string, color: string, extra: Partial<User> = {}): User =>
    ({ id, name, role, email, phone, password: 'demo123', color, onDuty: true, active: true, discountLimit: 0, joined: iso(subDays(now, 400)), capacity: 25, ...extra })
  return [
    u('u_owner', 'Khalid Dastoor', 'owner', 'owner@dastoor.pk', '+923001234567', '#B8963E', { discountLimit: 999999 }),
    u('u_mgr', 'Faisal Mehmood', 'manager', 'manager@dastoor.pk', '+923004567890', '#2F6FB0', { discountLimit: 500 }),
    u('u_sana', 'Sana Malik', 'agent', 'sana@dastoor.pk', '+923211112233', '#B8963E', { discountLimit: 0, joined: iso(subDays(now, 520)) }),
    u('u_bilal', 'Bilal Khan', 'agent', 'bilal@dastoor.pk', '+923331234321', '#3F6B4A', { joined: iso(subDays(now, 640)) }),
    u('u_ayesha', 'Ayesha Noor', 'agent', 'ayesha@dastoor.pk', '+923451239876', '#7A5BA8', { joined: iso(subDays(now, 300)) }),
    u('u_ahmed', 'Ahmed Raza', 'agent', 'ahmed@dastoor.pk', '+923019876543', '#2F6FB0', { joined: iso(subDays(now, 210)) }),
    u('u_hamza', 'Hamza Iqbal', 'agent', 'hamza@dastoor.pk', '+923125556677', '#B23B2E', { onDuty: false, joined: iso(subDays(now, 120)) }),
    u('u_admin', 'Rabia Shah', 'admin', 'admin@dastoor.pk', '+923009988776', '#6C8E75'),
    u('u_pm1', 'Engr. Tariq Aziz', 'pm', 'tariq@dastoor.pk', '+923335554433', '#9A7A2C'),
    u('u_pm2', 'Engr. Nadeem Akhtar', 'pm', 'nadeem@dastoor.pk', '+923216665544', '#1F8A70'),
  ]
}

export function seedPriceList(): PriceRow[] {
  const fh = PLOT_CATEGORIES.map((c, i) => ({ id: `p_fh_${i}`, projectId: 'fh', category: c, rate: c === 'Commercial' ? 25000 : [5200, 5000, 4800, 4700, 4600, 4500, 4400, 4300][i], discount: 0, downPct: 25, months: 36, possessionPct: 10 }))
  return [
    ...fh,
    { id: 'p_fj_shop', projectId: 'fj', category: 'Shop', rate: 49000, discount: 1000, downPct: 25, months: 42, possessionPct: 0 },
    { id: 'p_fj_apt', projectId: 'fj', category: 'Apartment', rate: 17000, discount: 0, downPct: 25, months: 42, possessionPct: 0 },
    { id: 'p_hr_1bed', projectId: 'hr', category: '1-Bed apartment', rate: 16500, discount: 0, downPct: 25, months: 48, possessionPct: 20 },
    { id: 'p_hr_2bed', projectId: 'hr', category: '2-Bed apartment', rate: 16000, discount: 0, downPct: 25, months: 48, possessionPct: 20 },
  ]
}

/** Shops and apartments of the two towers, including the real units from the existing payment plans. */
export function seedTowerUnits(): Unit[] {
  const r = rng(7)
  const units: Unit[] = []
  const st = (): Unit['status'] => { const x = r(); return x < 0.58 ? 'available' : x < 0.64 ? 'hold' : x < 0.82 ? 'booked' : 'sold' }
  for (const fl of [0, 1, 2, 3]) for (let i = 1; i <= 40; i++) {
    const no = fl === 0 ? `G-${String(i).padStart(2, '0')}` : String(fl * 100 + i)
    units.push({ key: `fj:shop:${no}`, projectId: 'fj', number: `Shop ${no}`, category: 'Shop', area: Math.round(240 + r() * 160), floor: ['Ground', '1st', '2nd', '3rd'][fl], corner: r() < 0.15, status: st() })
  }
  for (const fl of [9, 10, 11]) for (let i = 1; i <= 24; i++) {
    const no = String(fl * 100 + i)
    units.push({ key: `fj:apt:${no}`, projectId: 'fj', number: `Apt ${no}`, category: 'Apartment', area: pick(r, [972, 1054, 760, 1210, 865]), floor: `${fl}th`, status: st() })
  }
  for (const fl of [1, 2, 3, 4, 5, 6]) for (let i = 1; i <= 12; i++) {
    const no = String(fl * 100 + i); const two = i % 3 === 0
    units.push({ key: `hr:${no}`, projectId: 'hr', number: `Apt ${no}`, category: two ? '2-Bed apartment' : '1-Bed apartment', area: two ? 820 : 467, floor: `${fl}${['st', 'nd', 'rd'][fl - 1] || 'th'}`, status: st() })
  }
  // real units from Dastoor's existing plans
  const fix = (key: string, patch: Partial<Unit>) => { const u = units.find(x => x.key === key); if (u) Object.assign(u, patch) }
  fix('fj:shop:237', { area: 289, corner: true, status: 'available' })
  fix('fj:shop:335', { area: 309, status: 'available' })
  fix('fj:apt:920', { area: 972, status: 'available' })
  fix('fj:apt:1019', { area: 1054, status: 'available' })
  return units
}

const FIRST = ['Usman', 'Mehwish', 'Rashid', 'Nadia', 'Imran', 'Zainab', 'Faraz', 'Sobia', 'Tariq', 'Kiran', 'Owais', 'Hina', 'Adeel', 'Saad', 'Hamid', 'Zubair', 'Asma', 'Waqas', 'Maryam', 'Junaid', 'Saima', 'Fahad', 'Rabia', 'Shahid', 'Aqsa', 'Naveed', 'Sadia', 'Kamran', 'Huma', 'Danish', 'Farah', 'Noman', 'Iqra', 'Babar', 'Lubna', 'Yasir', 'Ambreen', 'Atif', 'Samina', 'Asad']
const LAST = ['Tariq', 'Akram', 'Mehmood', 'Hussain', 'Shah', 'Qureshi', 'Ahmed', 'Khan', 'Jamil', 'Asif', 'Latif', 'Javed', 'Butt', 'Anwar', 'Rasool', 'Ali', 'Chaudhry', 'Siddiqui', 'Abbasi', 'Rana', 'Malik', 'Raza', 'Awan', 'Bhatti', 'Sheikh']
const CITIES = ['Rawalpindi', 'Islamabad', 'Lahore', 'Rawalpindi', 'Islamabad', 'Peshawar', 'Gujranwala', 'Dubai (overseas)', 'Riyadh (overseas)', 'Islamabad']
const CAMPAIGNS: Record<LeadSource, string[]> = {
  facebook: ['Faisal Hills · Dec Launch', 'Faisal Jewel · Shops', 'Faisal Hills · 5 Marla offer'],
  instagram: ['Faisal Jewel · Apartments', 'Hills Residences · Reels', 'Faisal Hills · Dec Launch'],
  whatsapp: ['Click-to-WhatsApp · Plots', 'Click-to-WhatsApp · Shops'],
  website: ['dastoor.pk contact form'], portal: ['Zameen.com enquiry', 'Graana enquiry'], own: ['Agent-sourced'],
}
const INTEREST: Record<string, string[]> = {
  fh: ['5 Marla residential', '10 Marla residential', '1 Kanal residential', 'Commercial plot', '8 Marla residential'],
  fj: ['Shop · ground floor', 'Shop · 2nd floor', '1-bed apartment', '2-bed apartment', 'Corner shop'],
  hr: ['1-bed apartment', '2-bed apartment', 'Investment apartment'],
}
const BUDGETS = ['40–50 Lac', '60–80 Lac', '80 Lac – 1 Cr', '1–1.5 Cr', '1.5–2 Cr', '2–3 Cr', 'Above 3 Cr']

export type Seed = {
  approvals: Approval[]
  leads: Lead[]; activities: Activity[]; tasks: Task[]; chats: ChatMessage[]; rules: Rule[]; notifications: Notification[]
  plans: PaymentPlan[]; docs: Doc[]; expenseProjects: ExpenseProject[]; projectExpenses: ProjectExpense[]; officeExpenses: OfficeExpense[]
  investors: Investor[]; bills: Bill[]
}

export function seedAll(): Seed {
  const r = rng(2026)
  const now = new Date()
  // keep sample times inside office hours so the demo reads like a real week
  const work = (d: Date) => { const x = new Date(d); const h = x.getHours(); if (h < 10) x.setHours(10 + (h % 4)); else if (h >= 20) x.setHours(16 + (h % 4)); x.setMinutes(Math.round(x.getMinutes() / 5) * 5 % 60, 0, 0); return x }
  const past = (d: Date) => { let x = work(d); if (x > now) x = subDays(x, 1); return x }
  const ahead = (d: Date) => { let x = work(d); x.setMinutes(r() < 0.5 ? 0 : 30); if (x < now) x = addDays(x, 1); return x }
  const agents = ['u_sana', 'u_bilal', 'u_ayesha', 'u_ahmed', 'u_hamza']
  const leads: Lead[] = []; const activities: Activity[] = []; const tasks: Task[] = []; const chats: ChatMessage[] = []
  const act = (a: Omit<Activity, 'id'>) => activities.push({ id: `a_${activities.length}`, ...a })
  const stageWeights: [Stage, number][] = [['new', 0.14], ['contacted', 0.22], ['interested', 0.2], ['visit', 0.12], ['negotiation', 0.07], ['booked', 0.1], ['lost', 0.15]]
  const pickStage = () => { let x = r(); for (const [s, w] of stageWeights) { if ((x -= w) < 0) return s } return 'contacted' as Stage }
  const order: Stage[] = ['new', 'contacted', 'interested', 'visit', 'negotiation', 'booked']

  for (let i = 0; i < 72; i++) {
    const srcRoll = r()
    const source: LeadSource = srcRoll < 0.42 ? 'facebook' : srcRoll < 0.63 ? 'instagram' : srcRoll < 0.8 ? 'whatsapp' : srcRoll < 0.92 ? 'own' : 'portal'
    const projectId = pick(r, ['fh', 'fh', 'fj', 'fj', 'hr'])
    const created = past(subMinutes(now, Math.floor(r() * 60 * 24 * 28) + 20))
    let stage = pickStage()
    const unassigned = i < 7
    if (unassigned) stage = 'new'
    const assignedTo = unassigned ? null : pick(r, agents)
    const id = `l_${i}`
    const name = `${FIRST[i % FIRST.length]} ${pick(r, LAST)}`
    const lead: Lead = {
      id, name, phone: `+923${pick(r, ['00', '01', '11', '21', '22', '33', '36', '45', '12'])}${String(Math.floor(1000000 + r() * 8999999))}`,
      city: pick(r, CITIES), source, ownSource: source === 'own' ? pick(r, ['Walk-in', 'Referral', 'Phone call', 'Personal network']) : undefined,
      campaign: pick(r, CAMPAIGNS[source]), projectId, interest: pick(r, INTEREST[projectId]), budget: pick(r, BUDGETS),
      stage, assignedTo, addedBy: source === 'own' ? assignedTo : null, createdAt: iso(unassigned ? subMinutes(now, 4 + i * 9) : created), hot: r() < 0.2,
      form: source === 'facebook' || source === 'instagram' ? { 'Looking for': '', 'Budget': '', 'Best time to call': pick(r, ['Morning', 'Afternoon', 'Evening']) } : undefined,
    }
    if (lead.form) { lead.form['Looking for'] = lead.interest; lead.form['Budget'] = lead.budget }
    leads.push(lead)
    act({ at: lead.createdAt, userId: source === 'own' ? assignedTo : null, type: 'created', leadId: id, text: source === 'own' ? `Added own lead · ${lead.ownSource}` : `Lead received from ${source === 'facebook' ? 'Facebook' : source === 'instagram' ? 'Instagram' : source === 'whatsapp' ? 'WhatsApp' : 'a property portal'} · ${lead.campaign}` })
    if (!assignedTo) continue
    const at = addMinutes(new Date(lead.createdAt), 3 + Math.floor(r() * 25))
    lead.assignedAt = iso(at)
    if (source !== 'own') act({ at: iso(at), userId: 'u_owner', type: 'assign', leadId: id, text: `Assigned to ${assignedTo}` })
    const reach = stage === 'lost' ? Math.floor(r() * 3) + 1 : order.indexOf(stage)
    let t = addMinutes(at, 4 + Math.floor(r() * (assignedTo === 'u_hamza' ? 50 : assignedTo === 'u_ahmed' ? 20 : 12)))
    if (reach >= 1 || stage === 'lost') {
      lead.firstContactAt = iso(t)
      act({ at: iso(t), userId: assignedTo, type: 'call', leadId: id, text: `Call · ${2 + Math.floor(r() * 8)} min · ${pick(r, ['Interested, wants the price list.', 'Asked about instalment options.', 'Will discuss with family.', 'Wants to visit the site this week.', 'Comparing with another project.'])}` })
    }
    for (let s = 2; s <= Math.min(reach, 5); s++) {
      t = past(addHours(t, 10 + Math.floor(r() * 60))); if (t > now) t = past(subHours(now, Math.floor(r() * 10) + 1))
      act({ at: iso(t), userId: assignedTo, type: s === 5 ? 'booked' : 'stage', leadId: id, text: s === 5 ? 'Booked · token received' : `Stage moved to ${['', '', 'Interested', 'Site visit', 'Negotiation'][s]}` })
    }
    if (stage === 'lost') { lead.lostReason = pick(r, ['Budget too high', 'Budget too high', 'Not responding', 'Not responding', 'Bought elsewhere', 'Location', 'Other']); act({ at: iso(past(addHours(t, 30))), userId: assignedTo, type: 'lost', leadId: id, text: `Marked as lost · ${lead.lostReason}` }) }
    if (stage === 'booked') lead.bookedValue = Math.round((projectId === 'fh' ? 9_000_000 + r() * 30_000_000 : 7_000_000 + r() * 12_000_000) / 1000) * 1000
    if (!['booked', 'lost'].includes(stage)) {
      const due = r() < 0.15 ? past(subHours(now, 3 + Math.floor(r() * 30))) : ahead(addHours(now, 1 + Math.floor(r() * 96)))
      lead.nextFollowUp = { at: iso(due), note: pick(r, ['Call to discuss the plan', 'Send price list', 'Confirm site visit', 'Follow up on the payment plan', 'Share floor plan']) }
      const type: Task['type'] = stage === 'visit' ? 'visit' : 'call'
      tasks.push({ id: `t_${tasks.length}`, leadId: id, userId: assignedTo, type, title: `${type === 'visit' ? 'Site visit' : 'Call'} · ${name}`, due: iso(type === 'visit' ? setMinutes(setHours(due, 11 + Math.floor(r() * 6)), 0) : due), durationMin: type === 'visit' ? 90 : 30, done: false, note: lead.nextFollowUp.note })
    }
  }
  // an agent-added lead whose number already exists, to show the duplicate check
  const orig = leads.find(l => l.assignedTo === 'u_ahmed' && l.source === 'facebook' && l.stage !== 'lost')
  if (orig) {
    leads.unshift({ id: 'l_dup', name: 'Imran Shah', phone: orig.phone, city: 'Rawalpindi', source: 'own', ownSource: 'Referral', campaign: 'Agent-sourced', projectId: 'fj', interest: 'Shop 237 (corner)', budget: '1.4 Cr', stage: 'new', assignedTo: null, addedBy: 'u_bilal', createdAt: iso(subMinutes(now, 55)), duplicateOf: orig.id, form: { Notes: 'Referred by Sobia Khan, wants to visit this week' } })
    act({ at: iso(subMinutes(now, 55)), userId: 'u_bilal', type: 'created', leadId: 'l_dup', text: 'Added own lead · Referral' })
  }
  // the lead used throughout the preview document
  const ut = leads[8]
  Object.assign(ut, { name: 'Usman Tariq', phone: '+923215550418', city: 'Rawalpindi', source: 'facebook', campaign: 'Faisal Hills · Dec Launch', projectId: 'fh', interest: 'Commercial plot', budget: '1–1.5 Cr', stage: 'interested', assignedTo: 'u_sana', hot: true, form: { 'Looking for': 'Commercial plot', 'Budget': '1–1.5 Cr', 'Best time to call': 'Evening' }, nextFollowUp: { at: iso(setMinutes(setHours(addDays(now, 1), 18), 0)), note: 'Call to discuss the plan and book a site visit' } })
  for (const a of activities) if (a.leadId === ut.id && a.type === 'created') a.text = 'Lead received from Facebook · Faisal Hills · Dec Launch'
  const cAt = (h: number) => iso(subMinutes(now, h))
  chats.push(
    { id: 'c1', leadId: ut.id, from: 'agent', userId: 'u_sana', text: 'Assalam o Alaikum Usman sahab, Sana from Dastoor here. Thank you for your interest in Faisal Hills.', at: cAt(95), read: true },
    { id: 'c2', leadId: ut.id, from: 'client', text: 'Walaikum Assalam. Yes, I want something near the main boulevard.', at: cAt(92), read: true },
    { id: 'c3', leadId: ut.id, from: 'agent', userId: 'u_sana', text: 'Here are the commercial plots in the Main Civic Centre, next to the boulevard. I will send you a payment plan.', at: cAt(80), read: true },
    { id: 'c4', leadId: ut.id, from: 'client', text: 'Plan looks good. Can we visit on Saturday?', at: cAt(12), read: false },
  )
  for (const l of leads.slice(9, 22)) if (l.assignedTo && l.stage !== 'lost') {
    chats.push({ id: `c_${l.id}_1`, leadId: l.id, from: 'agent', userId: l.assignedTo, text: `Assalam o Alaikum ${l.name.split(' ')[0]} sahab, this is from Dastoor Marketing. Thank you for your enquiry about ${l.interest}.`, at: iso(addMinutes(new Date(l.assignedAt!), 6)), read: true })
    chats.push({ id: `c_${l.id}_2`, leadId: l.id, from: 'client', text: ['Please send the price list.', 'What is the down payment?', 'Can you share the location?', 'Is there any discount for full payment?', 'JazakAllah, I will call tomorrow.', 'Floor plan please.', 'Is the possession date confirmed?', 'Can I visit on Sunday?'][chats.length % 8], at: iso(past(addMinutes(new Date(l.assignedAt!), 40 + Math.floor(r() * 300)))), read: r() < 0.6 })
  }
  // site visits and meetings this week for the calendar
  const wk = startOfDay(now)
  const vis = [[1, 11, 'u_sana'], [2, 15, 'u_bilal'], [3, 12, 'u_sana'], [4, 16, 'u_ayesha'], [5, 11, 'u_sana'], [5, 15, 'u_sana'], [6, 16, 'u_bilal'], [2, 11, 'u_ahmed']] as const
  vis.forEach(([d, h, u], i) => { const l = leads.filter(x => x.assignedTo === u && x.stage !== 'lost')[i % 3]; if (l) tasks.push({ id: `tv_${i}`, leadId: l.id, userId: u, type: 'visit', title: `Site visit · ${l.name}`, due: iso(setHours(addDays(wk, d), h)), durationMin: 90, done: false, note: l.interest }) })
  tasks.push({ id: 'tm_1', userId: 'u_sana', type: 'meeting', title: 'Weekly sales review', due: iso(setHours(addDays(wk, 2), 10)), durationMin: 60, done: false })

  const rules = seedRules({ id: 'u_ahmed', name: 'Ahmed Raza' })
  const notifications: Notification[] = [
    { id: 'n1', to: 'u_owner', at: cAt(2), text: 'Hamza Iqbal has 3 overdue follow-ups', kind: 'alert', read: false, link: '/admin/team/u_hamza' },
    { id: 'n2', to: 'u_owner', at: cAt(40), text: '7 new leads are waiting in the inbox', kind: 'lead', read: false, link: '/admin/leads' },
    { id: 'n5', to: 'u_owner', at: cAt(55), text: 'Bilal Khan added Imran Shah, but this number already belongs to Ahmed Raza\'s lead', kind: 'duplicate', read: false, link: '/admin/leads?view=duplicates' },
    { id: 'n3', to: 'u_owner', at: cAt(300), text: 'Weekly site spend at The Hills Residences crossed PKR 40 Lac', kind: 'info', read: true, link: '/admin/projects/ep1' },
    { id: 'n4', to: 'u_sana', at: cAt(12), text: 'Usman Tariq replied on WhatsApp', kind: 'lead', read: false, link: '/admin/whatsapp' },
  ]
  const plans: PaymentPlan[] = []
  const approvals: Approval[] = []
  const fjLeads = leads.filter(l => l.projectId === 'fj' && l.assignedTo && !['lost', 'new'].includes(l.stage))
  const hrLead = leads.find(l => l.projectId === 'hr' && l.assignedTo && !['lost', 'new'].includes(l.stage))
  const mk = (n: number, lead: Lead | undefined, unitKey: string, unitLabel: string, category: string, area: number, rate: number, discount: number, months: number, extra: Partial<PaymentPlan>, daysAgo: number, status: PaymentPlan['status'] = 'issued') => {
    if (!lead) return
    const base = { area, rate, discount, downPct: 25, months, frequency: 1 as const, startDate: iso(addDays(startOfDay(now), 20)), milestones: [], adjustments: [], extras: [], ...extra }
    const plan: PaymentPlan = { id: `pp_${n}`, ref: `PP-${now.getFullYear()}-${String(n).padStart(4, '0')}`, projectId: unitKey.split(':')[0], unitKey, unitLabel, category, ...base, leadId: lead.id, clientName: lead.name, createdBy: lead.assignedTo!, createdAt: iso(past(subHours(now, daysAgo * 24 + 3))), status, net: calculatePlan(base as any).net, opened: status === 'issued' && n % 2 === 0 }
    plans.push(plan)
    act({ at: plan.createdAt, userId: plan.createdBy, type: status === 'pending' ? 'approval' : 'plan', leadId: lead.id, text: status === 'pending' ? `Requested approval for a discount of PKR ${discount - (category === 'Shop' ? 1000 : 0)}/sq ft on ${unitLabel}` : `Payment plan ${plan.ref} created · ${unitLabel}`, target: unitLabel })
    if (status === 'pending') approvals.push({ id: `ap_${n}`, planId: plan.id, requestedBy: plan.createdBy, at: plan.createdAt, discount, limit: 0, status: 'pending' })
  }
  mk(408, fjLeads[0], 'fj:shop:237', 'Shop 237 · Faisal Jewel', 'Shop', 289, 49000, 1000, 42, { extras: [{ id: 'x1', label: 'Corner charges', kind: 'pct', value: 5 }, { id: 'x2', label: 'Registration fee', kind: 'fixed', value: 50000 }] }, 6)
  mk(409, fjLeads[1], 'fj:apt:920', 'Apt 920 · Faisal Jewel', 'Apartment', 972, 17000, 0, 42, { extras: [{ id: 'x3', label: 'Registration fee', kind: 'fixed', value: 25000 }] }, 4)
  mk(410, hrLead, 'hr:101', 'Apt 101 · The Hills Residences', '1-Bed apartment', 467, 16500, 0, 48, { milestones: [{ id: 'm1', label: 'On grey structure', pct: 10 }, { id: 'm2', label: 'On possession', pct: 20 }], adjustments: [{ id: 'a1', label: 'File merging', amount: 2000000 }] }, 2)
  mk(411, fjLeads[2], 'fj:apt:1019', 'Apt 1019 · Faisal Jewel', 'Apartment', 1054, 17000, 200, 42, { extras: [{ id: 'x4', label: 'Registration fee', kind: 'fixed', value: 25000 }] }, 0, 'pending')
  const docs: Doc[] = [
    { id: 'd1', name: 'Faisal Hills master plan (May 2026).pdf', projectId: 'fh', category: 'Master plan', size: '5.7 MB', by: 'u_admin', at: iso(subDays(now, 40)), file: 'docs/faisal-hills-master-plan.pdf' },
    { id: 'd3', name: 'Shop 237 payment plan.pdf', projectId: 'fj', unitKey: 'fj:shop:237', category: 'Payment plan', size: '29 KB', by: 'u_admin', at: iso(subDays(now, 30)), file: 'docs/shop-237-payment-plan.pdf' },
    { id: 'd4', name: 'Shop 335 payment plan.pdf', projectId: 'fj', unitKey: 'fj:shop:335', category: 'Payment plan', size: '16 KB', by: 'u_admin', at: iso(subDays(now, 30)), file: 'docs/shop-335-payment-plan.pdf' },
    { id: 'd5', name: 'Apartment 920 payment plan.pdf', projectId: 'fj', unitKey: 'fj:apt:920', category: 'Payment plan', size: '32 KB', by: 'u_admin', at: iso(subDays(now, 31)), file: 'docs/apartment-920-payment-plan.pdf' },
    { id: 'd6', name: 'Apartment 1019 instalment plan.pdf', projectId: 'fj', unitKey: 'fj:apt:1019', category: 'Payment plan', size: '32 KB', by: 'u_admin', at: iso(subDays(now, 31)), file: 'docs/apartment-1019-payment-plan.pdf' },
    { id: 'd7', name: 'The Hills Residences updated payment plan.pdf', projectId: 'hr', category: 'Payment plan', size: '27 KB', by: 'u_admin', at: iso(subDays(now, 22)), file: 'docs/hills-residences-payment-plan.pdf' },
    ...plans.filter(p => p.status === 'issued').map(p => ({ id: `d_${p.id}`, name: `${p.ref} · ${p.clientName}.pdf`, projectId: p.projectId, unitKey: p.unitKey, category: 'Generated plan', size: '180 KB', by: p.createdBy, at: p.createdAt, planId: p.id })),
  ]

  // ---- construction sites and their daily spending
  const expenseProjects: ExpenseProject[] = [
    { id: 'ep1', name: 'The Hills Residences', location: 'Faisal Hills, Block B', managerId: 'u_pm1', budget: 185_000_000, startDate: iso(subDays(now, 74)), status: 'active', color: '#1E3A24', description: 'G+6 apartment tower · structure and grey works' },
    { id: 'ep2', name: 'Dastoor Heights', location: 'Faisal Town, Islamabad', managerId: 'u_pm2', budget: 120_000_000, startDate: iso(subDays(now, 48)), status: 'active', color: '#B8963E', description: 'Commercial block · excavation and foundations' },
    { id: 'ep3', name: 'Executive Villas · Phase 1', location: 'Faisal Hills, Executive Block', managerId: 'u_pm1', budget: 64_000_000, startDate: iso(subDays(now, 31)), status: 'active', color: '#2F6FB0', description: '6 villas · finishing works', investorId: 'inv1' },
  ]
  const vendors: Record<string, string[]> = {
    Cement: ['Bestway Cement dealer', 'Fauji Cement · Al-Madina Traders'], Steel: ['Amreli Steels', 'Mughal Steel dealer'], 'Bricks & blocks': ['Chaudhry Bricks Kiln', 'Pak Blocks'],
    'Sand & crush': ['Margalla Crush Supply', 'Lawrencepur Sand Co.'], Labour: ['Daily labour (site register)', 'Thekedar Akbar & Sons'], Machinery: ['Excavator hire · Qasim', 'Shuttering rent · Ali Bros'],
    Electrical: ['Pak Electric Store', 'Fast Cables dealer'], Plumbing: ['Master Sanitary', 'Dadex pipes dealer'], Transport: ['Mazda trips', 'Tractor trolley'], 'Tiles & marble': ['Tile Gallery', 'Marble City'], Paint: ['Paint House · Diamond Paints', 'Berger dealer'], Misc: ['Site tea & water', 'Tools & hardware'],
  }
  const projectExpenses: ProjectExpense[] = []
  for (const p of expenseProjects) {
    const days = Math.round((now.getTime() - new Date(p.startDate).getTime()) / 864e5)
    for (let d = days; d >= 0; d--) {
      const day = subDays(now, d)
      if (day.getDay() === 5 && r() < 0.6) continue // most Fridays off
      const items = 2 + Math.floor(r() * 4)
      for (let k = 0; k < items; k++) {
        const cat = p.id === 'ep3' ? pick(r, ['Tiles & marble', 'Paint', 'Electrical', 'Plumbing', 'Labour', 'Labour', 'Transport', 'Misc']) : pick(r, ['Cement', 'Steel', 'Bricks & blocks', 'Sand & crush', 'Labour', 'Labour', 'Labour', 'Machinery', 'Transport', 'Misc', p.id === 'ep2' ? 'Machinery' : 'Electrical'])
        const base: Record<string, number> = { Cement: 380_000, Steel: 900_000, 'Bricks & blocks': 260_000, 'Sand & crush': 180_000, Labour: 95_000, Machinery: 140_000, Electrical: 160_000, Plumbing: 120_000, Transport: 25_000, 'Tiles & marble': 300_000, Paint: 180_000, Misc: 8_000 }
        let amount = Math.round(base[cat] * (0.45 + r() * 1.1) / 100) * 100
        if (cat === 'Steel' && r() < 0.15) amount *= 3 // occasional bulk steel delivery
        const desc: Record<string, string[]> = {
          Cement: ['Cement 400 bags', 'Cement 250 bags', 'Cement 600 bags'], Steel: ['Steel 60 grade · 4 ton', 'Steel bars · 2.5 ton', 'Steel 60 grade · 6 ton'], 'Bricks & blocks': ['Bricks 20,000', 'Concrete blocks 3,000'],
          'Sand & crush': ['Crush 3 trucks', 'Lawrencepur sand 2 trucks'], Labour: ['Daily labour · 18 workers', 'Mason team · weekly', 'Daily labour · 24 workers'], Machinery: ['Excavator · 8 hours', 'Shuttering rent', 'Concrete mixer rent'],
          Electrical: ['Conduits and wiring', 'DB boxes and breakers'], Plumbing: ['PPR pipes and fittings', 'Sanitary fittings'], Transport: ['Material transport', 'Mazda trips × 4'], 'Tiles & marble': ['Floor tiles', 'Marble for stairs'], Paint: ['Paint · 40 drums', 'Putty and primer'], Misc: ['Site tea and water', 'Tools and hardware'],
        }
        projectExpenses.push({ id: `pe_${projectExpenses.length}`, projectId: p.id, date: iso(setHours(day, 10 + k)), category: cat, description: pick(r, desc[cat]), vendor: pick(r, vendors[cat]), amount, paidVia: amount > 200000 ? pick(r, ['Bank', 'Cheque']) : 'Cash', enteredBy: p.managerId, createdAt: iso(setHours(day, 18)) })
      }
    }
  }
  // ---- an investor, with one running project (Executive Villas) and one house already built and sold
  expenseProjects.push({ id: 'ep4', name: 'House 14 · Block C', location: 'Faisal Hills, Block C', managerId: 'u_pm2', budget: 0, startDate: iso(subDays(now, 260)), endDate: iso(subDays(now, 45)), status: 'completed', color: '#7A5BA8', description: '10 marla house · built and sold', investorId: 'inv1', sale: { price: 38_500_000, date: iso(subDays(now, 40)), buyer: 'Mr. Kamran Sheikh' } })
  const house: [number, string, string, number][] = [[255, 'Misc', 'Plot purchase and transfer', 14_500_000], [240, 'Labour', 'Excavation and foundations', 1_150_000], [225, 'Steel', 'Steel 60 grade · 9 ton', 2_340_000], [215, 'Cement', 'Cement 1,400 bags', 1_890_000], [200, 'Bricks & blocks', 'Bricks 110,000', 1_760_000], [170, 'Labour', 'Grey structure contract', 3_200_000], [130, 'Electrical', 'Wiring, DBs and fittings', 980_000], [120, 'Plumbing', 'Pipes and sanitary fittings', 870_000], [95, 'Tiles & marble', 'Floor tiles and marble', 1_650_000], [80, 'Wood', 'Doors, wardrobes and kitchen', 1_420_000], [60, 'Paint', 'Paint and polish', 640_000], [50, 'Misc', 'Finishing and handover', 310_000]]
  house.forEach(([d, category, description, amount], i) => projectExpenses.push({ id: `pe_h${i}`, projectId: 'ep4', date: iso(setHours(subDays(now, d), 11)), category, description, vendor: '', amount, paidVia: 'Bank', enteredBy: 'u_pm2', createdAt: iso(setHours(subDays(now, d), 18)) }))
  const investors: Investor[] = [{
    id: 'inv1', name: 'Haji Abdul Rehman', phone: '+923005551122', email: '', address: 'House 22, Street 4, Bahria Town Phase 7, Rawalpindi', notes: 'Introduced by Faisal Mehmood. Prefers houses over commercial.',
    loginEmail: 'investor@dastoor.pk', password: 'demo123', active: true, createdAt: iso(subDays(now, 265)), createdBy: 'u_owner',
    purpose: 'Construction',
    contributions: [{ id: 'm1', date: iso(subDays(now, 262)), amount: 32_000_000, note: 'First investment · bank transfer' }, { id: 'm2', date: iso(subDays(now, 33)), amount: 40_000_000, note: 'For Executive Villas' }],
    payouts: [{ id: 'm3', date: iso(subDays(now, 35)), amount: 10_000_000, note: 'Part payment after the sale of House 14' }],
  }]
  const bills: Bill[] = [{
    id: 'b1', ref: `INV-${now.getFullYear()}-0001`, kind: 'Invoice', date: iso(subDays(now, 6)), clientName: 'Mr. Kamran Sheikh', clientPhone: '+923335557788', clientAddress: 'Faisal Hills, Block C', subject: 'House 14 · Block C',
    items: [{ id: 'i1', description: 'Transfer and documentation charges', qty: 1, rate: 185_000 }, { id: 'i2', description: 'Site visits and supervision', qty: 4, rate: 12_500 }], discount: 5_000, paid: 100_000, notes: 'Thank you for your business.', total: 230_000, createdBy: 'u_owner', createdAt: iso(subDays(now, 6)),
  }]
  // ---- office running costs for the last 4 months
  const officeExpenses: OfficeExpense[] = []
  const oe = (d: Date, category: string, description: string, amount: number, paidVia: OfficeExpense['paidVia'] = 'Cash') => officeExpenses.push({ id: `oe_${officeExpenses.length}`, date: iso(setHours(d, 12)), category, description, amount, paidVia, enteredBy: 'u_admin', createdAt: iso(setHours(d, 17)) })
  for (let d = 120; d >= 0; d--) {
    const day = subDays(now, d)
    if (day.getDate() === 1) { oe(day, 'Rent', 'Office rent · Faisal Town', 350_000, 'Bank'); oe(day, 'Salaries', 'Staff salaries', 1_850_000, 'Bank'); oe(day, 'Internet & phone', 'PTCL fibre + mobile packages', 18_500, 'Bank') }
    if (day.getDate() === 10) { oe(day, 'Utilities', 'IESCO electricity bill', 62_000 + Math.round(r() * 30_000), 'Bank'); oe(day, 'Utilities', 'Gas bill', 6_500 + Math.round(r() * 4000)) }
    if (day.getDay() === 5) continue
    oe(day, 'Tea & refreshments', pick(r, ['Tea, milk and biscuits', 'Lunch for client meeting', 'Tea and refreshments']), Math.round((1500 + r() * 4500) / 50) * 50)
    if (r() < 0.55) oe(day, 'Fuel & travel', pick(r, ['Petrol · office car', 'Careem rides · site visits', 'Petrol · client site visits']), Math.round((3000 + r() * 9000) / 100) * 100)
    if (r() < 0.12) oe(day, 'Stationery & printing', pick(r, ['Brochure printing', 'Printer toner', 'Files and stationery']), Math.round((4000 + r() * 22000) / 100) * 100)
    if (day.getDay() === 1) oe(day, 'Marketing & ads', pick(r, ['Facebook & Instagram ads', 'Meta lead ads · Faisal Hills', 'Instagram reels boost']), Math.round((60000 + r() * 90000) / 1000) * 1000, 'Bank')
    if (r() < 0.05) oe(day, 'Repairs & maintenance', pick(r, ['AC service', 'Generator repair', 'Plumber']), Math.round((5000 + r() * 25000) / 100) * 100)
    if (r() < 0.05) oe(day, 'Misc', pick(r, ['Courier charges', 'Office cleaning supplies']), Math.round((1500 + r() * 6000) / 100) * 100)
  }
  // agent names in activity texts
  const names: Record<string, string> = { u_sana: 'Sana Malik', u_bilal: 'Bilal Khan', u_ayesha: 'Ayesha Noor', u_ahmed: 'Ahmed Raza', u_hamza: 'Hamza Iqbal' }
  for (const a of activities) if (a.type === 'assign') a.text = a.text.replace(/u_\w+/, m => names[m] || m)
  activities.push({ id: 'a_x1', at: iso(subMinutes(now, 70)), userId: 'u_admin', type: 'status', text: 'Faisal Jewel Shop 214 status: Available → Booked', target: 'Inventory' })
  activities.push({ id: 'a_x2', at: iso(subMinutes(now, 200)), userId: 'u_pm1', type: 'expense', text: 'Recorded PKR 2,850,000 · Steel 60 grade · The Hills Residences', target: 'Project expenses' })
  activities.push({ id: 'a_x3', at: iso(subMinutes(now, 520)), userId: 'u_hamza', type: 'login', text: 'Signed in from a new phone', target: 'Security' })
  activities.sort((a, b) => +new Date(b.at) - +new Date(a.at))
  return { approvals, leads, activities, tasks, chats, rules, notifications, plans, docs, expenseProjects, projectExpenses, officeExpenses, investors, bills }
}
