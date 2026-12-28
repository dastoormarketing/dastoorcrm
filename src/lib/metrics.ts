import { differenceInMinutes, isSameMonth, isToday, startOfWeek, endOfWeek, isWithinInterval, startOfDay, format, subDays } from 'date-fns'
import type { Activity, Lead, Task, User } from '../data/types'

export function agentStats(agent: User, leads: Lead[], activities: Activity[], tasks: Task[]) {
  const mine = leads.filter(l => l.assignedTo === agent.id)
  const contacted = mine.filter(l => l.firstContactAt)
  const responses = contacted.filter(l => l.assignedAt).map(l => Math.max(0, differenceInMinutes(new Date(l.firstContactAt!), new Date(l.assignedAt!))))
  const avgResponse = responses.length ? Math.round(responses.reduce((a, b) => a + b, 0) / responses.length) : 0
  const booked = mine.filter(l => l.stage === 'booked')
  const visits = mine.filter(l => ['visit', 'negotiation', 'booked'].includes(l.stage)).length
  const open = mine.filter(l => !['booked', 'lost'].includes(l.stage))
  const overdue = tasks.filter(t => t.userId === agent.id && !t.done && new Date(t.due) < new Date()).length
  const own = mine.filter(l => l.source === 'own').length
  return { total: mine.length, contacted: contacted.length, avgResponse, booked: booked.length, bookedValue: booked.reduce((s, l) => s + (l.bookedValue || 0), 0), visits, open: open.length, overdue, own, actsToday: activities.filter(a => a.userId === agent.id && isToday(new Date(a.at))).length }
}

export const leadsThisMonth = (leads: Lead[]) => leads.filter(l => isSameMonth(new Date(l.createdAt), new Date()))
export const isThisWeek = (d: string) => isWithinInterval(new Date(d), { start: startOfWeek(new Date(), { weekStartsOn: 1 }), end: endOfWeek(new Date(), { weekStartsOn: 1 }) })

/** Sum of amounts per day for the n days ending on `end` (default today), oldest first. */
export function dailySeries<T extends { date: string; amount: number }>(rows: T[], days: number, end: Date = new Date()) {
  const out: { day: string; label: string; total: number }[] = []
  const map = new Map<string, number>()
  for (const r of rows) { const k = format(new Date(r.date), 'yyyy-MM-dd'); map.set(k, (map.get(k) || 0) + r.amount) }
  for (let i = days - 1; i >= 0; i--) { const d = subDays(startOfDay(end), i); const k = format(d, 'yyyy-MM-dd'); out.push({ day: k, label: format(d, 'd MMM'), total: map.get(k) || 0 }) }
  return out
}

export function byCategory<T extends { category: string; amount: number }>(rows: T[]) {
  const m = new Map<string, number>()
  for (const r of rows) m.set(r.category, (m.get(r.category) || 0) + r.amount)
  return [...m.entries()].map(([category, total]) => ({ category, total })).sort((a, b) => b.total - a.total)
}

export const CHART_COLORS = ['#1E3A24', '#B8963E', '#3F6B4A', '#D9BF7E', '#6C8E75', '#2F6FB0', '#9AB9A1', '#B9776D', '#7A5BA8', '#C9A658', '#8A918B']

/** Totals per calendar month, grouped by year (newest year first): { year, months[12], total }. */
export function yearMonthTotals<T extends { date: string; amount: number }>(rows: T[]) {
  const m = new Map<number, number[]>()
  for (const r of rows) { const d = new Date(r.date); const y = d.getFullYear(); if (!m.has(y)) m.set(y, Array(12).fill(0)); m.get(y)![d.getMonth()] += r.amount }
  return [...m.entries()].sort((a, b) => b[0] - a[0]).map(([year, months]) => ({ year, months, total: months.reduce((s, v) => s + v, 0) }))
}
