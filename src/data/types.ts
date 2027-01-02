import type { Adjustment, Extra, Milestone } from '../lib/calc'

export type Role = 'owner' | 'manager' | 'agent' | 'admin' | 'pm'
export const ROLE_LABEL: Record<Role, string> = { owner: 'Owner', manager: 'Sales manager', agent: 'Sales agent', admin: 'Admin / back-office', pm: 'Project manager' }

export type User = {
  id: string; name: string; role: Role; email: string; phone: string; password: string
  color: string; onDuty: boolean; active: boolean; discountLimit: number; joined: string; capacity: number
}

export type LeadSource = 'facebook' | 'instagram' | 'whatsapp' | 'website' | 'portal' | 'own'
export const SOURCE_LABEL: Record<LeadSource, string> = { facebook: 'Facebook', instagram: 'Instagram', whatsapp: 'WhatsApp', website: 'Website', portal: 'Property portal', own: 'Agent-sourced' }
export const STAGES = ['new', 'contacted', 'interested', 'visit', 'negotiation', 'booked', 'lost'] as const
export type Stage = typeof STAGES[number]
export const STAGE_LABEL: Record<Stage, string> = { new: 'New', contacted: 'Contacted', interested: 'Interested', visit: 'Site visit', negotiation: 'Negotiation', booked: 'Booked', lost: 'Lost' }
export const LOST_REASONS = ['Budget too high', 'Not responding', 'Bought elsewhere', 'Location', 'Just browsing', 'Other']
export const OWN_SOURCES = ['Walk-in', 'Referral', 'Phone call', 'Personal network', 'Event / expo', 'Other']

export type Lead = {
  id: string; name: string; phone: string; city: string
  source: LeadSource; ownSource?: string; campaign: string
  projectId: string; interest: string; budget: string
  stage: Stage; assignedTo: string | null; addedBy: string | null
  createdAt: string; assignedAt?: string; firstContactAt?: string
  nextFollowUp?: { at: string; note: string } | null
  lostReason?: string; hot?: boolean; unitKey?: string
  form?: Record<string, string>; duplicateOf?: string | null
  bookedValue?: number
  /** kept in the owner inbox until this time (night-time rule), then shared in turn */
  heldUntil?: string | null
  /** already moved once by the "not contacted in time" rule */
  escalated?: boolean
}

export type ActivityType = 'created' | 'assign' | 'call' | 'whatsapp' | 'note' | 'stage' | 'plan' | 'visit' | 'lost' | 'booked' | 'hold' | 'status' | 'approval' | 'expense' | 'login' | 'user' | 'rule'
export type Activity = { id: string; at: string; userId: string | null; type: ActivityType; text: string; leadId?: string; target?: string }

export type Task = { id: string; leadId?: string; userId: string; type: 'call' | 'visit' | 'whatsapp' | 'meeting'; title: string; due: string; durationMin: number; done: boolean; note?: string }

export type ChatMessage = { id: string; leadId: string; from: 'client' | 'agent'; userId?: string; text: string; at: string; attachment?: { kind: 'pdf' | 'image'; name: string; planId?: string; x?: number; y?: number }; read?: boolean }

/**
 * An assignment rule. `when`/`then` are the words shown on screen; the other fields are what the rules engine
 * (src/lib/rules.ts) actually checks. kind: assign = routes new leads (first match wins, top to bottom),
 * own = agent-added leads stay with the agent, escalate = move leads nobody contacted in time.
 */
export type RuleMatch = { sources?: LeadSource[]; projectId?: string; keyword?: string; night?: boolean; minBudgetCr?: number }
export type Rule = {
  id: string; when: string[]; then: string; on: boolean
  kind?: 'assign' | 'own' | 'escalate'; match?: RuleMatch
  action?: 'turn' | 'agent' | 'owner'; agentId?: string; minutes?: number; order?: number
}

export type Notification = { id: string; to: string; at: string; text: string; kind: 'alert' | 'approval' | 'lead' | 'info' | 'duplicate'; read: boolean; link?: string }

/** One page of a project's uploaded map or floor plan (the picture itself is stored as a file under this id). */
export type MapSheet = { id: string; name: string; w: number; h: number }
/**
 * A town (plots) or a high-rise (tower) that Dastoor sells. hasMap = the built-in Faisal Hills master plan;
 * maps = plans uploaded in the dashboard (PDF pages or pictures) that units can be pinned on.
 */
export type SalesProject = { id: string; name: string; developer: string; kind: 'plots' | 'tower'; location: string; hasMap?: boolean; maps?: MapSheet[]; createdAt?: string }
export type UnitStatus = 'available' | 'hold' | 'booked' | 'sold'
export const UNIT_STATUS_LABEL: Record<UnitStatus, string> = { available: 'Available', hold: 'On hold', booked: 'Booked', sold: 'Sold' }

/**
 * manual = added by hand in Inventory. x / y = where the unit is on a plan: on the built-in master plan when
 * mapId is empty, otherwise on the uploaded sheet with that id.
 */
export type Unit = { key: string; projectId: string; number: string; category: string; area: number; floor?: string; corner?: boolean; status: UnitStatus; x?: number; y?: number; mapId?: string; manual?: boolean }
/** True for a plot read from the built-in master plan (these are not edited by hand). */
export const onBuiltinPlan = (u: { x?: number; mapId?: string }) => u.x != null && !u.mapId
export type UnitOverride = { status: UnitStatus; heldBy?: string; leadId?: string; until?: string }

export type PriceRow = { id: string; projectId: string; category: string; rate: number; discount: number; downPct: number; months: number; possessionPct: number }

export type PaymentPlan = {
  id: string; ref: string; projectId: string; unitKey: string; unitLabel: string; category: string
  area: number; rate: number; discount: number; downPct: number; months: number; frequency: 1 | 3 | 6; startDate: string
  milestones: Milestone[]; adjustments: Adjustment[]; extras: Extra[]
  leadId?: string; clientName: string; createdBy: string; createdAt: string
  status: 'issued' | 'pending' | 'declined'; net: number; mapX?: number; mapY?: number; opened?: boolean
  /** uploaded sheet the map picture is taken from (empty = built-in master plan) */
  mapId?: string
  /** kept on the plan so it still prints after a project is renamed or removed, and for properties not in the inventory */
  projectName?: string; developer?: string
  /** a total price typed directly (then `discount` is a total in PKR, not per sq ft) */
  lumpSum?: number
}

/** flat = the discount is a total in PKR (plan made from a total price), not per sq ft */
export type Approval = { id: string; planId: string; requestedBy: string; at: string; discount: number; limit: number; status: 'pending' | 'approved' | 'declined'; flat?: boolean }

export type Doc = { id: string; name: string; projectId: string; unitKey?: string; category: string; size: string; by: string; at: string; planId?: string; file?: string; stored?: boolean }

/** budget 0 = no budget set (e.g. an old project entered afterwards); endDate = completion date of a completed project */
export type ProjectSale = { price: number; date: string; buyer?: string; note?: string }
/** investorId = built with this investor's money; sale = the project was sold (the profit is then shared with the investor) */
export type ExpenseProject = { id: string; name: string; location: string; managerId: string; budget: number; startDate: string; endDate?: string; status: 'active' | 'on hold' | 'completed'; color: string; description: string; investorId?: string; sale?: ProjectSale | null }
export const SITE_CATEGORIES = ['Cement', 'Steel', 'Bricks & blocks', 'Sand & crush', 'Labour', 'Machinery', 'Electrical', 'Plumbing', 'Tiles & marble', 'Wood', 'Grills & gate', 'Ceiling', 'Aluminum', 'Paint', 'Transport', 'Misc'] as const
export type ProjectExpense = { id: string; projectId: string; date: string; category: string; description: string; vendor: string; amount: number; paidVia: 'Cash' | 'Bank' | 'Cheque'; enteredBy: string; createdAt: string; receiptId?: string }

export const OFFICE_CATEGORIES = ['Rent', 'Salaries', 'Utilities', 'Internet & phone', 'Tea & refreshments', 'Fuel & travel', 'Stationery & printing', 'Marketing & ads', 'Repairs & maintenance', 'Misc'] as const
export type OfficeExpense = { id: string; date: string; category: string; description: string; amount: number; paidVia: 'Cash' | 'Bank' | 'Cheque'; enteredBy: string; createdAt: string; receiptId?: string }

/** Money an investor gave (contributions) or was paid back (payouts). */
export type MoneyEntry = { id: string; date: string; amount: number; note?: string }
/**
 * An investor. They sign in with loginEmail and see only their own account, read-only.
 * password is kept only in the offline demo (in live mode Supabase Auth holds it). notes are never shown to the investor.
 */
export type Investor = {
  id: string; name: string; phone?: string; email?: string; address?: string; notes?: string
  loginEmail: string; authId?: string; password?: string; active: boolean; createdAt: string; createdBy?: string
  contributions: MoneyEntry[]; payouts: MoneyEntry[]
  /** what the money is for, e.g. construction, or buying and selling plots */
  purpose?: string
  /** profit the owner added to the account by hand, e.g. from a plot bought and sold with the investor's money */
  profits?: MoneyEntry[]
}
/** the three lists of money on an investor's account */
export type InvestorMoneyKind = 'contributions' | 'payouts' | 'profits'
export const INVESTOR_PURPOSES = ['Construction', 'Plot purchase and sale', 'Construction and plots'] as const

export const BILL_KINDS = ['Bill', 'Invoice', 'Receipt', 'Quotation'] as const
export type BillKind = typeof BILL_KINDS[number]
export type BillItem = { id: string; description: string; qty: number; rate: number }
/** total = sum of the lines minus the discount; paid = amount already received */
export type Bill = {
  id: string; ref: string; kind: BillKind; date: string; dueDate?: string
  clientName: string; clientPhone?: string; clientAddress?: string; subject?: string
  items: BillItem[]; discount: number; paid: number; notes?: string
  total: number; createdBy: string; createdAt: string
}
