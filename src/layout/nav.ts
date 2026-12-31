import { BarChart3, CalendarDays, FileText, FolderOpen, Grid3x3, Handshake, HardHat, History, ReceiptText, Inbox, Kanban, LayoutDashboard, Map, MessageCircle, Receipt, Settings, Users, Workflow, type LucideIcon } from 'lucide-react'
import type { Role } from '../data/types'

export type NavItem = { to: string; label: string; icon: LucideIcon; roles: Role[]; badge?: 'inbox' | 'chats' | 'overdue' | 'approvals' }
export type NavGroup = { group: string; items: NavItem[] }

const ALL: Role[] = ['owner', 'manager', 'agent', 'admin', 'pm']
const SALES: Role[] = ['owner', 'manager', 'agent']

export const NAV: NavGroup[] = [
  { group: 'Main', items: [
    { to: 'overview', label: 'Overview', icon: LayoutDashboard, roles: ALL },
    { to: 'master-plans', label: 'Master plans', icon: Map, roles: ['owner', 'manager', 'agent', 'admin'] },
    { to: 'inventory', label: 'Inventory', icon: Grid3x3, roles: ['owner', 'manager', 'agent', 'admin'] },
    { to: 'payment-plans', label: 'Payment plans', icon: FileText, roles: ['owner', 'manager', 'agent', 'admin'], badge: 'approvals' },
    { to: 'bills', label: 'Bills', icon: ReceiptText, roles: ['owner', 'manager', 'admin'] },
  ] },
  { group: 'CRM', items: [
    { to: 'leads', label: 'Lead inbox', icon: Inbox, roles: ['owner', 'manager'], badge: 'inbox' },
    { to: 'rules', label: 'Assignment rules', icon: Workflow, roles: ['owner', 'manager'] },
    { to: 'pipeline', label: 'Pipeline', icon: Kanban, roles: SALES },
    { to: 'my-leads', label: 'My leads', icon: Users, roles: ['agent'] },
    { to: 'whatsapp', label: 'WhatsApp', icon: MessageCircle, roles: SALES, badge: 'chats' },
    { to: 'follow-ups', label: 'Follow-ups', icon: CalendarDays, roles: SALES, badge: 'overdue' },
  ] },
  { group: 'Projects & money', items: [
    { to: 'projects', label: 'Project expenses', icon: HardHat, roles: ['owner', 'pm'] },
    { to: 'office-expenses', label: 'Office expenses', icon: Receipt, roles: ['owner', 'admin'] },
    { to: 'investors', label: 'Investors', icon: Handshake, roles: ['owner'] },
  ] },
  { group: 'Insights', items: [
    { to: 'team', label: 'Team & reports', icon: BarChart3, roles: ['owner', 'manager'] },
    { to: 'activity', label: 'Activity log', icon: History, roles: ['owner'] },
    { to: 'documents', label: 'Documents', icon: FolderOpen, roles: ['owner', 'manager', 'agent', 'admin'] },
    { to: 'settings', label: 'Settings', icon: Settings, roles: ['owner'] },
  ] },
]

/** Which top-level section a role may open (the first path segment after /admin). */
export function canAccess(role: Role, section: string) {
  if (section === '' || section === 'account') return true
  for (const g of NAV) for (const i of g.items) if (i.to === section) return i.roles.includes(role)
  return true
}
