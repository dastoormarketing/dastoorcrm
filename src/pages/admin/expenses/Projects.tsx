import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Area, AreaChart, ResponsiveContainer } from 'recharts'
import { differenceInCalendarDays, format, isSameMonth, isToday } from 'date-fns'
import { CalendarDays, HardHat, MapPin, Plus, TrendingUp, Wallet, Flame } from 'lucide-react'
import { Avatar, Badge, Bar, Button, Card, Empty, Field, Input, Modal, PageHeader, Select, Stat, Textarea } from '../../../components/ui'
import ExpenseModal from '../../../components/ExpenseModal'
import { useMe, useStore, useUserName } from '../../../store/useStore'
import { dailySeries } from '../../../lib/metrics'
import { fmtDate, pkr, pkrShort } from '../../../lib/format'
import { SITE_CATEGORIES } from '../../../data/types'

export function projectStats(rows: { date: string; amount: number }[], startDate: string) {
  const total = rows.reduce((s, e) => s + e.amount, 0)
  const days = Math.max(1, differenceInCalendarDays(new Date(), new Date(startDate)) + 1)
  const byDay = new Map<string, number>()
  for (const r of rows) { const k = format(new Date(r.date), 'yyyy-MM-dd'); byDay.set(k, (byDay.get(k) || 0) + r.amount) }
  let top: [string, number] | null = null
  for (const e of byDay.entries()) if (!top || e[1] > top[1]) top = e
  return { total, days, spendDays: byDay.size, avg: Math.round(total / days), avgActive: byDay.size ? Math.round(total / byDay.size) : 0, top, today: byDay.get(format(new Date(), 'yyyy-MM-dd')) || 0 }
}

export default function Projects() {
  const me = useMe()!
  const nav = useNavigate()
  const { expenseProjects, projectExpenses, users, addExpenseProject, saveProjectExpense, toast } = useStore()
  const name = useUserName()
  const isPM = me.role === 'pm'
  const projects = expenseProjects.filter(p => !isPM || p.managerId === me.id)
  const rows = projectExpenses.filter(e => projects.some(p => p.id === e.projectId))
  const [add, setAdd] = useState(false)
  const [np, setNp] = useState(false)
  const pms = users.filter(u => u.role === 'pm' && u.active)
  const [f, setF] = useState({ name: '', location: '', managerId: pms[0]?.id || '', budget: '', startDate: format(new Date(), 'yyyy-MM-dd'), description: '' })
  const total = rows.reduce((s, e) => s + e.amount, 0)
  const month = rows.filter(e => isSameMonth(new Date(e.date), new Date())).reduce((s, e) => s + e.amount, 0)
  const today = rows.filter(e => isToday(new Date(e.date))).reduce((s, e) => s + e.amount, 0)
  const createProject = () => {
    if (!f.name.trim() || !f.managerId || !+f.budget.replace(/\D/g, '')) return toast('Add the name, project manager and budget', 'warn')
    const id = addExpenseProject({ name: f.name.trim(), location: f.location, managerId: f.managerId, budget: +f.budget.replace(/\D/g, ''), startDate: new Date(f.startDate).toISOString(), status: 'active', color: ['#1E3A24', '#B8963E', '#2F6FB0', '#7A5BA8', '#1F8A70'][expenseProjects.length % 5], description: f.description }, me.id)
    setNp(false); toast('Project created'); nav(`/admin/projects/${id}`)
  }
  return (
    <div className="mx-auto max-w-[1400px] p-5 lg:p-8">
      <PageHeader title={isPM ? 'My projects' : 'Project expenses'} sub={isPM ? 'Record what each site spends. The owner sees every entry as soon as you save it.' : 'Spending on every construction site, entered daily by the project managers'}
        actions={<>{me.role === 'owner' && <Button variant="outline" icon={<Plus size={15} />} onClick={() => setNp(true)}>New project</Button>}<Button variant="gold" icon={<Plus size={15} />} onClick={() => setAdd(true)} disabled={!projects.length}>Record expense</Button></>} />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Spent today" value={pkrShort(today)} sub={`${rows.filter(e => isToday(new Date(e.date))).length} entries`} icon={<CalendarDays size={16} />} />
        <Stat label="This month" value={pkrShort(month)} sub={format(new Date(), 'MMMM yyyy')} icon={<TrendingUp size={16} />} />
        <Stat label="Total spent" value={pkrShort(total)} sub={`Across ${projects.length} project${projects.length === 1 ? '' : 's'}`} icon={<Wallet size={16} />} />
        <Stat label="Active sites" value={projects.filter(p => p.status === 'active').length} sub={`${pkrShort(projects.reduce((s, p) => s + p.budget, 0))} total budget`} icon={<HardHat size={16} />} />
      </div>
      {projects.length === 0 ? <Card className="mt-5"><Empty icon={<HardHat size={22} />} title="No projects yet" sub={isPM ? 'The owner has not given you a project yet.' : 'Create a project, choose its project manager, and they can start recording daily spending.'} action={me.role === 'owner' ? <Button onClick={() => setNp(true)}>New project</Button> : undefined} /></Card> : (
        <div className="mt-5 grid gap-5 lg:grid-cols-2 2xl:grid-cols-3">
          {projects.map(p => {
            const pr = rows.filter(e => e.projectId === p.id); const s = projectStats(pr, p.startDate); const pct = s.total / p.budget * 100
            const spark = dailySeries(pr, 21)
            return (
              <Link key={p.id} to={`/admin/projects/${p.id}`} className="card group block overflow-hidden transition hover:-translate-y-0.5 hover:shadow-pop">
                <div className="h-1.5" style={{ background: p.color }} />
                <div className="p-5">
                  <div className="flex items-start justify-between gap-3"><div><h3 className="text-lg font-extrabold text-brand-700 group-hover:underline">{p.name}</h3><p className="mt-0.5 flex items-center gap-1 text-xs text-[#888]"><MapPin size={12} />{p.location}</p></div><Badge tone={p.status === 'active' ? 'green' : p.status === 'completed' ? 'dark' : 'amber'}>{p.status === 'active' ? 'Active' : p.status === 'completed' ? 'Completed' : 'On hold'}</Badge></div>
                  <div className="mt-4 flex items-end justify-between"><div><p className="text-[11px] text-[#888]">Spent so far</p><p className="num text-2xl font-extrabold text-brand-700">{pkrShort(s.total)}</p></div><p className="text-right text-xs text-[#888]">of {pkrShort(p.budget)} budget<br /><b className={pct > 90 ? 'text-[#B23B2E]' : 'text-brand-700'}>{pct.toFixed(0)}% used</b></p></div>
                  <div className="mt-2"><Bar value={s.total} max={p.budget} color={pct > 90 ? '#B23B2E' : p.color} h={8} /></div>
                  <div className="mt-3 h-12"><ResponsiveContainer><AreaChart data={spark}><Area type="monotone" dataKey="total" stroke={p.color} fill={p.color} fillOpacity={0.12} strokeWidth={2} /></AreaChart></ResponsiveContainer></div>
                  <div className="mt-3 grid grid-cols-3 gap-2 border-t border-line pt-3 text-center">
                    <div><p className="num text-sm font-extrabold text-brand-700">{s.days}</p><p className="text-[10px] text-[#888]">days running</p></div>
                    <div><p className="num text-sm font-extrabold text-brand-700">{pkrShort(s.avg)}</p><p className="text-[10px] text-[#888]">average / day</p></div>
                    <div><p className="num text-sm font-extrabold text-gold-700">{s.top ? pkrShort(s.top[1]) : '—'}</p><p className="text-[10px] text-[#888]">highest day{s.top ? ` · ${format(new Date(s.top[0]), 'd MMM')}` : ''}</p></div>
                  </div>
                  <p className="mt-3 flex items-center gap-2 text-xs text-[#888]"><Avatar name={name(p.managerId)} size={20} color="#9A7A2C" />{name(p.managerId)}{pr.length > 0 && <span className="ml-auto">Last entry {fmtDate(pr.reduce((m, e) => e.date > m ? e.date : m, pr[0].date))}</span>}</p>
                </div>
              </Link>
            )
          })}
        </div>
      )}
      <ExpenseModal open={add} onClose={() => setAdd(false)} title="Record a site expense" categories={SITE_CATEGORIES} projects={projects} withVendor
        onSave={(e, another) => { saveProjectExpense({ projectId: e.projectId!, date: e.date, category: e.category, description: e.description, vendor: e.vendor || '', amount: e.amount, paidVia: e.paidVia, enteredBy: me.id, receiptId: e.receiptId } as any, me.id); toast(`${pkr(e.amount)} recorded`); if (!another) setAdd(false) }} />
      <Modal open={np} onClose={() => setNp(false)} title="New construction project" width={500} footer={<><Button variant="outline" onClick={() => setNp(false)}>Cancel</Button><Button onClick={createProject}>Create project</Button></>}>
        <div className="space-y-3">
          <Field label="Project name"><Input value={f.name} onChange={e => setF({ ...f, name: e.target.value })} placeholder="e.g. Dastoor Heights" autoFocus /></Field>
          <Field label="Location"><Input value={f.location} onChange={e => setF({ ...f, location: e.target.value })} /></Field>
          <div className="grid gap-3 sm:grid-cols-2"><Field label="Project manager" hint="They will see only this project"><Select value={f.managerId} onChange={e => setF({ ...f, managerId: e.target.value })}>{pms.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</Select></Field><Field label="Start date"><Input type="date" value={f.startDate} onChange={e => setF({ ...f, startDate: e.target.value })} /></Field></div>
          <Field label="Budget (PKR)"><Input value={f.budget} onChange={e => { const d = e.target.value.replace(/\D/g, ''); setF({ ...f, budget: d ? Number(d).toLocaleString('en-PK') : '' }) }} inputMode="numeric" placeholder="e.g. 50,000,000" /></Field>
          <Field label="Description"><Textarea value={f.description} onChange={e => setF({ ...f, description: e.target.value })} placeholder="What is being built" /></Field>
          {!pms.length && <p className="text-xs text-[#A2271B]">Add a project manager account first in Settings.</p>}
        </div>
      </Modal>
    </div>
  )
}
