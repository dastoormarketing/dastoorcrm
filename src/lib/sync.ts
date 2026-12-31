/**
 * Keeps the in-browser store and Supabase in step (live mode only).
 *
 * - On sign-in every table the user may read is loaded (row-level security decides what that is).
 * - Every change any screen makes to the store is turned into insert / update / delete calls, so all
 *   existing buttons save to the database without each screen knowing about Supabase.
 * - Changes made by other people arrive through Supabase Realtime and are merged in.
 *
 * Each table is `id text primary key, data jsonb` (see supabase/schema.sql).
 */
import type { RealtimeChannel } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { useStore } from '../store/useStore'
import { bulkAllowed } from './bulk'
import { SALES_PROJECTS } from '../data/seed'

type Row = { id: string; data: any }
/**
 * optional = a table added by a later update. Until supabase/schema.sql is run again it does not exist:
 * the dashboard then keeps working with `fallback` (or an empty list) and tells the owner to run the update.
 */
type Spec = { key: string; table: string; record?: boolean; idKey?: string; sort?: (a: any, b: any) => number; optional?: boolean; fallback?: () => any }

const desc = (f: string) => (a: any, b: any) => +new Date(b[f] || 0) - +new Date(a[f] || 0)
const asc = (f: string) => (a: any, b: any) => +new Date(a[f] || 0) - +new Date(b[f] || 0)
const byId = (k = 'id') => (a: any, b: any) => String(a[k]).localeCompare(String(b[k]), undefined, { numeric: true })

/** State key → table. Order matters: rows are written in this order (a lead before its chats and activity). */
export const SPECS: Spec[] = [
  { key: 'users', table: 'profiles', sort: asc('joined') },
  { key: 'rules', table: 'rules', sort: (a, b) => (a.order ?? 0) - (b.order ?? 0) || byId()(a, b) },
  { key: 'salesProjects', table: 'sales_projects', sort: asc('createdAt'), optional: true, fallback: () => SALES_PROJECTS.map(p => ({ ...p })) },
  { key: 'priceList', table: 'price_list', sort: byId() },
  { key: 'towerUnits', table: 'tower_units', idKey: 'key', sort: byId('key') },
  { key: 'unitOverrides', table: 'unit_overrides', record: true },
  { key: 'leads', table: 'leads', sort: desc('createdAt') },
  { key: 'tasks', table: 'tasks', sort: asc('due') },
  { key: 'chats', table: 'chats', sort: asc('at') },
  { key: 'plans', table: 'plans', sort: desc('createdAt') },
  { key: 'approvals', table: 'approvals', sort: desc('at') },
  { key: 'docs', table: 'docs', sort: desc('at') },
  { key: 'expenseProjects', table: 'expense_projects', sort: asc('startDate') },
  { key: 'projectExpenses', table: 'project_expenses', sort: desc('date') },
  { key: 'officeExpenses', table: 'office_expenses', sort: desc('date') },
  { key: 'investors', table: 'investors', sort: asc('createdAt'), optional: true },
  { key: 'bills', table: 'bills', sort: desc('createdAt'), optional: true },
  { key: 'activities', table: 'activities', sort: desc('at') },
  { key: 'notifications', table: 'notifications', sort: desc('at') },
]

const idOf = (s: Spec, x: any) => String(x[s.idKey || 'id'])
/** What is stored for a row. Passwords never leave the browser: Supabase Auth keeps them. */
const clean = (s: Spec, x: any) => { if (s.key !== 'users' && s.key !== 'investors') return x; const { password, ...rest } = x; return rest }
/** Optional tables that are not in the database yet: nothing is read from, written to or listened on them. */
const missing = new Set<string>()

// ---- applying data that came from the server (never written back) ----
let remote = 0
export function asRemote(fn: () => void) { remote++; try { fn() } finally { remote-- } }

async function fetchTable(s: Spec) {
  const rows: Row[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from(s.table).select('id, data').range(from, from + 999)
    if (error) throw new Error(`${s.table}: ${error.message}`)
    rows.push(...(data as Row[]))
    if (!data || data.length < 1000) break
  }
  return rows
}
const shape = (s: Spec, rows: Row[]) => s.record ? Object.fromEntries(rows.map(r => [r.id, r.data])) : rows.map(r => r.data).sort(s.sort || (() => 0))

export async function loadAll() {
  missing.clear()
  const results = await Promise.all(SPECS.map(async s => {
    try { return [s.key, shape(s, await fetchTable(s))] as const }
    catch (e) {
      if (!s.optional) throw e
      missing.add(s.table)
      return [s.key, s.fallback ? s.fallback() : s.record ? {} : []] as const
    }
  }))
  asRemote(() => useStore.setState({ ...Object.fromEntries(results), schemaOld: missing.size > 0 } as any))
}
async function reloadTable(s: Spec) {
  try { const v = shape(s, await fetchTable(s)); asRemote(() => useStore.setState({ [s.key]: v } as any)) } catch { /* offline: next change retries */ }
}

function applyChange(s: Spec, type: string, row: Partial<Row> | undefined, oldRow: Partial<Row> | undefined) {
  const id = String((type === 'DELETE' ? oldRow?.id : row?.id) ?? '')
  if (!id) return
  asRemote(() => useStore.setState(st => {
    const cur = (st as any)[s.key]
    if (s.record) {
      const next = { ...cur }
      if (type === 'DELETE') delete next[id]; else next[id] = row!.data
      return { [s.key]: next } as any
    }
    const rest = (cur as any[]).filter(x => idOf(s, x) !== id)
    const next = type === 'DELETE' ? rest : [...rest, row!.data]
    return { [s.key]: s.sort ? next.sort(s.sort) : next } as any
  }))
}

// ---- writing local changes ----
type Op = { op: 'insert' | 'update' | 'delete'; data?: any }
const queue = new Map<string, Map<string, Op>>()
let timer: ReturnType<typeof setTimeout> | null = null

function enqueue(table: string, id: string, op: Op) {
  if (!queue.has(table)) queue.set(table, new Map())
  const q = queue.get(table)!
  const was = q.get(id)
  if (!was) q.set(id, op)
  else if (op.op === 'delete') { if (was.op === 'insert') q.delete(id); else q.set(id, op) }
  else if (was.op === 'insert') q.set(id, { op: 'insert', data: op.data })
  else q.set(id, { op: was.op === 'delete' ? 'insert' : 'update', data: op.data })
  if (!timer) timer = setTimeout(flush, 30)
}

let flushing: Promise<void> | null = null
async function flush() {
  timer = null
  if (flushing) { await flushing; if (queue.size && !timer) timer = setTimeout(flush, 0); return }
  flushing = (async () => {
    for (const s of SPECS) {
      const q = queue.get(s.table); if (!q?.size) continue
      queue.delete(s.table)
      const ops = [...q.entries()]
      const fail = (msg: string) => { useStore.getState().toast(`Could not save (${s.table.replace('_', ' ')}): ${msg}`, 'err'); void reloadTable(s) }
      const ins = ops.filter(([, o]) => o.op === 'insert').map(([id, o]) => ({ id, data: o.data }))
      for (let i = 0; i < ins.length; i += 500) {
        const { error } = await supabase.from(s.table).insert(ins.slice(i, i + 500))
        if (error) {
          // a row that already exists (two people at once): update it instead
          if (error.code === '23505') { for (const r of ins.slice(i, i + 500)) { const u = await supabase.from(s.table).update({ data: r.data }).eq('id', r.id); if (u.error) fail(u.error.message) } }
          else fail(error.message)
        }
      }
      await Promise.all(ops.filter(([, o]) => o.op === 'update').map(async ([id, o]) => {
        const { error } = await supabase.from(s.table).update({ data: o.data }).eq('id', id)
        if (error) fail(error.message)
      }))
      const del = ops.filter(([, o]) => o.op === 'delete').map(([id]) => id)
      for (let i = 0; i < del.length; i += 200) { const { error } = await supabase.from(s.table).delete().in('id', del.slice(i, i + 200)); if (error) { fail(error.message); break } }
    }
  })()
  try { await flushing } finally { flushing = null }
}

function diff(s: Spec, next: any, prev: any) {
  if (s.record) {
    for (const k of Object.keys(next)) if (prev[k] !== next[k]) enqueue(s.table, k, { op: prev[k] ? 'update' : 'insert', data: clean(s, next[k]) })
    for (const k of Object.keys(prev)) if (!(k in next)) enqueue(s.table, k, { op: 'delete' })
    return
  }
  const before = new Map<string, any>((prev as any[]).map(x => [idOf(s, x), x]))
  const after = new Set<string>()
  for (const x of next as any[]) {
    const id = idOf(s, x); after.add(id)
    const p = before.get(id)
    if (!p) enqueue(s.table, id, { op: 'insert', data: clean(s, x) })
    else if (p !== x) enqueue(s.table, id, { op: 'update', data: clean(s, x) })
  }
  const gone = [...before.keys()].filter(id => !after.has(id))
  // safety net: a bug that empties a list must never wipe the database
  if (gone.length > 25 && !bulkAllowed()) { console.warn(`sync: refused to delete ${gone.length} ${s.table} rows at once`); return }
  for (const id of gone) enqueue(s.table, id, { op: 'delete' })
}

let warned = 0
function warnMissing() {
  if (Date.now() - warned < 8000) return
  warned = Date.now()
  useStore.getState().toast('This change is not saved yet: the database needs the latest update (run supabase/schema.sql in Supabase, then reload).', 'err')
}

// ---- start / stop ----
let unsub: (() => void) | null = null
let channel: RealtimeChannel | null = null

export async function startSync() {
  stopSync()
  await loadAll()
  unsub = useStore.subscribe((s, p) => {
    if (remote) return
    for (const spec of SPECS) {
      const a = (s as any)[spec.key], b = (p as any)[spec.key]
      if (a === b || !a || !b) continue
      if (missing.has(spec.table)) { warnMissing(); continue }
      diff(spec, a, b)
    }
  })
  channel = supabase.channel('dastoor-db')
  for (const s of SPECS) if (!missing.has(s.table)) channel.on('postgres_changes' as any, { event: '*', schema: 'public', table: s.table }, (p: any) => applyChange(s, p.eventType, p.new, p.old))
  channel.subscribe(status => { if (status === 'CHANNEL_ERROR') console.warn('realtime: channel error, data still saves but others\' changes need a refresh') })
}

export function stopSync() {
  unsub?.(); unsub = null
  if (channel) { void supabase.removeChannel(channel); channel = null }
}

/** Waits until every queued change has been sent (used before signing out). */
export async function settle() { if (timer) { clearTimeout(timer); timer = null; await flush() } else if (flushing) await flushing }
