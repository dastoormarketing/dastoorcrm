import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Bar as RBar, BarChart, CartesianGrid, Cell, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { format, isToday } from 'date-fns'
import { ArrowLeft, CalendarDays, Download, Flame, Paperclip, Pencil, Plus, Search, Trash2, TrendingUp, Wallet, X } from 'lucide-react'
import { Avatar, Badge, Bar, Button, Card, Confirm, Empty, Field, Input, Modal, PageHeader, Select, Stat, Tabs, Textarea, cx } from '../../../components/ui'
import ExpenseModal, { type ExpenseDraft } from '../../../components/ExpenseModal'
import { useMe, useStore, useUserName } from '../../../store/useStore'
import { CHART_COLORS, byCategory, dailySeries } from '../../../lib/metrics'
import { openStoredImage } from '../../../lib/docs'
import { downloadCSV, fmtDate, n0, pkr, pkrShort } from '../../../lib/format'
import { SITE_CATEGORIES, type ProjectExpense } from '../../../data/types'
import { projectStats } from './Projects'

export default function ProjectDetail() {
  const { id } = useParams()
  const me = useMe()!
  const { expenseProjects, projectExpenses, users, saveProjectExpense, deleteProjectExpense, updateExpenseProject, toast } = useStore()
  const name = useUserName()
  const p = expenseProjects.find(x => x.id === id)
  const rows = useMemo(() => projectExpenses.filter(e => e.projectId === id).sort((a, b) => +new Date(b.date) - +new Date(a.date)), [projectExpenses, id])
  const [range, setRange] = useState<'14' | '30' | 'all'>('30')
  const [cat, setCat] = useState(''); const [q, setQ] = useState(''); const [day, setDay] = useState('')
  const [edit, setEdit] = useState<Partial<ExpenseDraft> | null>(null); const [del, setDel] = useState<ProjectExpense | null>(null)
  const [ep, setEp] = useState(false); const [pf, setPf] = useState({ name: '', location: '', budget: '', status: 'active', managerId: '', description: '' })
  if (!p) return <div className="p-10 text-center text-sm">Project not found. <Link to="/admin/projects" className="text-gold-700 underline">Back</Link></div>
  if (me.role === 'pm' && p.managerId !== me.id) return <div className="p-10 text-center"><p className="font-bold text-brand-700">This project is managed by someone else</p></div>
  const s = projectStats(rows, p.startDate)
  const days = range === 'all' ? s.days : +range
  const series = dailySeries(rows, Math.min(days, 120))
  const maxDay = series.reduce((m, d) => d.total > m.total ? d : m, series[0] || { total: 0, day: '' })
  let run = 0
  const cumulative = dailySeries(rows, Math.min(s.days, 365)).map(d => ({ label: d.label, total: (run += d.total) }))
  const cats = byCategory(rows)
  const vendors = Object.entries(rows.reduce<Record<string, number>>((m, e) => { m[e.vendor || '—'] = (m[e.vendor || '—'] || 0) + e.amount; return m }, {})).sort((a, b) => b[1] - a[1]).slice(0, 5)
  const filtered = rows.filter(e => (!cat || e.category === cat) && (!day || format(new Date(e.date), 'yyyy-MM-dd') === day) && (!q || `${e.description} ${e.vendor}`.toLowerCase().includes(q.toLowerCase())))
  const groups = filtered.reduce<[string, ProjectExpense[]][]>((g, e) => { const k = format(new Date(e.date), 'yyyy-MM-dd'); const last = g[g.length - 1]; if (last && last[0] === k) last[1].push(e); else g.push([k, [e]]); return g }, [])
  const pct = s.total / p.budget * 100
  const canEdit = me.role === 'owner' || p.managerId === me.id
  const exportCsv = () => downloadCSV(`${p.name} expenses.csv`, [['Date', 'Category', 'Description', 'Vendor', 'Paid by', 'Amount (PKR)', 'Entered by'], ...filtered.map(e => [format(new Date(e.date), 'yyyy-MM-dd'), e.category, e.description, e.vendor, e.paidVia, e.amount, name(e.enteredBy)])])
  const openReceipt = (rid: string) => openStoredImage(rid, `receipt-${rid}.jpg`)
  return (
    <div className="mx-auto max-w-[1400px] p-5 lg:p-8">
      <Link to="/admin/projects" className="mb-3 inline-flex items-center gap-1.5 text-sm text-[#7b827c] hover:text-brand-700"><ArrowLeft size={15} /> {me.role === 'pm' ? 'My projects' : 'Project expenses'}</Link>
      <PageHeader title={<span className="flex items-center gap-3">{p.name}<Badge tone={p.status === 'active' ? 'green' : p.status === 'completed' ? 'dark' : 'amber'}>{p.status === 'active' ? 'Active' : p.status === 'completed' ? 'Completed' : 'On hold'}</Badge></span>}
        sub={<span className="flex flex-wrap items-center gap-x-3 gap-y-1">{p.location}<span className="flex items-center gap-1.5"><Avatar name={name(p.managerId)} size={18} color="#9A7A2C" />{name(p.managerId)}</span><span>Started {fmtDate(p.startDate)}</span>{p.description && <span>· {p.description}</span>}</span>}
        actions={<>{me.role === 'owner' && <Button variant="outline" icon={<Pencil size={14} />} onClick={() => { setPf({ name: p.name, location: p.location, budget: n0(p.budget), status: p.status, managerId: p.managerId, description: p.description }); setEp(true) }}>Edit project</Button>}<Button variant="outline" icon={<Download size={15} />} onClick={exportCsv}>Export</Button>{canEdit && <Button variant="gold" icon={<Plus size={15} />} onClick={() => setEdit({ projectId: p.id })}>Record expense</Button>}</>} />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Stat label="Total spent" value={pkrShort(s.total)} sub={`${pct.toFixed(0)}% of ${pkrShort(p.budget)} budget`} tone={pct > 90 ? 'down' : 'neutral'} icon={<Wallet size={16} />} />
        <Stat label="Days running" value={s.days} sub={`Money spent on ${s.spendDays} of them`} icon={<CalendarDays size={16} />} />
        <Stat label="Average per day" value={pkrShort(s.avg)} sub={`${pkrShort(s.avgActive)} on working days`} icon={<TrendingUp size={16} />} />
        <Stat label="Highest-spend day" value={s.top ? pkrShort(s.top[1]) : '—'} sub={s.top ? <button onClick={() => setDay(s.top![0])} className="font-semibold text-gold-700 hover:underline">{format(new Date(s.top[0]), 'EEE d MMM yyyy')} →</button> : 'No entries yet'} icon={<Flame size={16} />} />
        <Stat label="Spent today" value={pkrShort(s.today)} sub={`${rows.filter(e => isToday(new Date(e.date))).length} entries`} icon={<CalendarDays size={16} />} />
      </div>
      <div className="mt-4"><div className="mb-1 flex justify-between text-xs text-[#888]"><span>Budget used</span><span>{pkr(s.total)} of {pkr(p.budget)} · {pkr(Math.max(0, p.budget - s.total))} left</span></div><Bar value={s.total} max={p.budget} color={pct > 90 ? '#B23B2E' : p.color} h={10} /></div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[1.6fr_1fr]">
        <Card title="Daily spending" action={<Tabs value={range} onChange={setRange} tabs={[{ id: '14', label: '14 days' }, { id: '30', label: '30 days' }, { id: 'all', label: 'Since start' }]} />}>
          <div className="h-64"><ResponsiveContainer><BarChart data={series} margin={{ left: -6, top: 6 }} onClick={(e: any) => e?.activePayload?.[0] && setDay(e.activePayload[0].payload.day)}>
            <CartesianGrid vertical={false} stroke="#EFECE4" /><XAxis dataKey="label" tick={{ fontSize: 10, fill: '#999' }} interval={Math.max(0, Math.floor(series.length / 10))} tickLine={false} axisLine={false} /><YAxis tick={{ fontSize: 10, fill: '#999' }} tickFormatter={v => pkrShort(v)} tickLine={false} axisLine={false} />
            <Tooltip formatter={(v: any) => [pkr(v), 'Spent']} labelFormatter={l => `${l}`} cursor={{ fill: '#F4F1E9' }} />
            {s.avgActive > 0 && <ReferenceLine y={s.avgActive} stroke="#B8963E" strokeDasharray="4 4" label={{ value: 'avg', position: 'right', fontSize: 10, fill: '#9A7A2C' }} />}
            <RBar dataKey="total" radius={[3, 3, 0, 0]} cursor="pointer">{series.map(d => <Cell key={d.day} fill={d.day === maxDay?.day && d.total ? '#B8963E' : d.day === day ? '#2C5235' : '#3F6B4A'} />)}</RBar>
          </BarChart></ResponsiveContainer></div>
          <p className="mt-2 text-xs text-[#888]"><span className="text-gold-600">■</span> Highest day in this range · click any bar to see that day's entries</p>
        </Card>
        <Card title="Where the money went">
          <div className="space-y-2.5">{cats.map((c, i) => <button key={c.category} onClick={() => setCat(cat === c.category ? '' : c.category)} className={cx('block w-full rounded-lg px-1 py-0.5 text-left text-sm transition hover:bg-[#FAF9F6]', cat === c.category && 'bg-gold-50')}><div className="mb-1 flex justify-between"><span className="flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-sm" style={{ background: CHART_COLORS[i % CHART_COLORS.length] }} />{c.category}</span><span className="num"><b>{pkrShort(c.total)}</b> <span className="text-xs text-[#999]">{(c.total / s.total * 100).toFixed(0)}%</span></span></div><Bar value={c.total} max={cats[0].total} color={CHART_COLORS[i % CHART_COLORS.length]} h={6} /></button>)}{!cats.length && <p className="text-sm text-[#999]">No spending yet.</p>}</div>
        </Card>
      </div>
      <div className="mt-5 grid gap-5 xl:grid-cols-[1.6fr_1fr]">
        <Card title="Total spent against budget">
          <div className="h-52"><ResponsiveContainer><LineChart data={cumulative} margin={{ left: -6, top: 10, right: 10 }}><CartesianGrid vertical={false} stroke="#EFECE4" /><XAxis dataKey="label" tick={{ fontSize: 10, fill: '#999' }} interval={Math.max(0, Math.floor(cumulative.length / 8))} tickLine={false} axisLine={false} /><YAxis tick={{ fontSize: 10, fill: '#999' }} tickFormatter={v => pkrShort(v)} tickLine={false} axisLine={false} domain={[0, Math.max(p.budget * 1.05, run)]} /><Tooltip formatter={(v: any) => pkr(v)} /><ReferenceLine y={p.budget} stroke="#B23B2E" strokeDasharray="5 4" label={{ value: `Budget ${pkrShort(p.budget)}`, position: 'insideTopRight', fontSize: 10, fill: '#B23B2E' }} /><Line type="monotone" dataKey="total" stroke={p.color} strokeWidth={2.5} dot={false} name="Spent" /></LineChart></ResponsiveContainer></div>
        </Card>
        <Card title="Biggest vendors"><div className="space-y-3">{vendors.map(([v, t]) => <div key={v} className="flex items-center justify-between text-sm"><span className="truncate pr-3">{v}</span><b className="num">{pkrShort(t)}</b></div>)}</div></Card>
      </div>

      <Card className="mt-5" pad={false}>
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-4">
          <h3 className="mr-2 text-[15px] font-bold text-brand-700">Entries</h3>
          <div className="flex min-w-[200px] flex-1 items-center gap-2 rounded-lg border border-[#DCD8CD] px-3 py-2"><Search size={15} className="text-[#999]" /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Search description or vendor" className="w-full bg-transparent text-sm outline-none" /></div>
          <Select value={cat} onChange={e => setCat(e.target.value)} className="w-auto"><option value="">All categories</option>{SITE_CATEGORIES.map(c => <option key={c}>{c}</option>)}</Select>
          <Input type="date" value={day} onChange={e => setDay(e.target.value)} className="w-auto" />
          {(cat || day || q) && <Button size="sm" variant="ghost" icon={<X size={13} />} onClick={() => { setCat(''); setDay(''); setQ('') }}>Clear</Button>}
          <span className="ml-auto text-sm text-[#666]">{filtered.length} entries · <b className="text-brand-700">{pkr(filtered.reduce((t, e) => t + e.amount, 0))}</b></span>
        </div>
        {groups.length ? <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr><th className="th pl-5">Category</th><th className="th">Description</th><th className="th">Vendor</th><th className="th">Paid by</th><th className="th">Entered by</th><th className="th text-right">Amount</th><th className="th pr-5 text-right"></th></tr></thead>
          <tbody>{groups.slice(0, 40).map(([d, es]) => [
            <tr key={d} className="bg-[#FAF8F2]"><td colSpan={5} className={cx('px-5 py-2 text-xs font-bold', s.top?.[0] === d ? 'text-gold-700' : 'text-brand-700')}>{format(new Date(d), 'EEEE d MMMM yyyy')}{s.top?.[0] === d && <Badge tone="gold" className="ml-2">Highest-spend day</Badge>}</td><td className="num px-3 py-2 text-right text-xs font-bold text-brand-700">{pkr(es.reduce((t, e) => t + e.amount, 0))}</td><td /></tr>,
            ...es.map(e => <tr key={e.id} className="group hover:bg-[#FAF9F6]"><td className="td pl-5"><Badge>{e.category}</Badge></td><td className="td">{e.description}{e.receiptId && <button onClick={() => openReceipt(e.receiptId!)} className="ml-2 inline-flex items-center gap-0.5 text-[11px] font-semibold text-gold-700 hover:underline"><Paperclip size={11} />receipt</button>}</td><td className="td text-[#666]">{e.vendor}</td><td className="td text-[#666]">{e.paidVia}</td><td className="td text-[#666]">{name(e.enteredBy)}</td><td className="td num text-right font-semibold">{n0(e.amount)}</td>
              <td className="td pr-5 text-right">{canEdit && <span className="inline-flex gap-1 opacity-60 group-hover:opacity-100"><button onClick={() => setEdit({ ...e })} className="rounded p-1.5 hover:bg-brand-50" aria-label="Edit"><Pencil size={14} /></button><button onClick={() => setDel(e)} className="rounded p-1.5 hover:bg-[#FDF3F1] hover:text-[#B23B2E]" aria-label="Delete"><Trash2 size={14} /></button></span>}</td></tr>),
          ])}</tbody></table>{groups.length > 40 && <p className="border-t border-line px-5 py-3 text-xs text-[#999]">Showing the latest 40 days. Export to see everything.</p>}</div> : <Empty title="No entries" sub={cat || day || q ? 'Nothing matches these filters.' : 'Record the first expense for this site.'} action={canEdit && !(cat || day || q) ? <Button variant="gold" onClick={() => setEdit({ projectId: p.id })}>Record expense</Button> : undefined} />}
      </Card>

      <ExpenseModal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Edit expense' : `Record expense · ${p.name}`} categories={SITE_CATEGORIES} withVendor initial={edit || undefined}
        onSave={(e, another) => { saveProjectExpense({ id: e.id, projectId: p.id, date: e.date, category: e.category, description: e.description, vendor: e.vendor || '', amount: e.amount, paidVia: e.paidVia, enteredBy: (edit as any)?.enteredBy || me.id, receiptId: e.receiptId } as any, me.id); toast(e.id ? 'Entry updated' : `${pkr(e.amount)} recorded`); if (!another) setEdit(null) }} />
      <Confirm open={!!del} onClose={() => setDel(null)} danger title="Delete this entry?" confirmLabel="Delete" body={del && <>Remove <b>{pkr(del.amount)}</b> · {del.description} on {fmtDate(del.date)}? The deletion is recorded in the activity log.</>} onConfirm={() => { deleteProjectExpense(del!.id, me.id); toast('Entry deleted') }} />
      <Modal open={ep} onClose={() => setEp(false)} title="Edit project" width={480} footer={<><Button variant="outline" onClick={() => setEp(false)}>Cancel</Button><Button onClick={() => { updateExpenseProject(p.id, { name: pf.name, location: pf.location, budget: +pf.budget.replace(/\D/g, '') || p.budget, status: pf.status as any, managerId: pf.managerId, description: pf.description }); setEp(false); toast('Project updated') }}>Save</Button></>}>
        <div className="space-y-3"><Field label="Name"><Input value={pf.name} onChange={e => setPf({ ...pf, name: e.target.value })} /></Field><Field label="Location"><Input value={pf.location} onChange={e => setPf({ ...pf, location: e.target.value })} /></Field>
          <div className="grid gap-3 sm:grid-cols-2"><Field label="Budget (PKR)"><Input value={pf.budget} onChange={e => { const d = e.target.value.replace(/\D/g, ''); setPf({ ...pf, budget: d ? Number(d).toLocaleString('en-PK') : '' }) }} /></Field><Field label="Status"><Select value={pf.status} onChange={e => setPf({ ...pf, status: e.target.value })}><option value="active">Active</option><option value="on hold">On hold</option><option value="completed">Completed</option></Select></Field></div>
          <Field label="Project manager"><Select value={pf.managerId} onChange={e => setPf({ ...pf, managerId: e.target.value })}>{users.filter(u => u.role === 'pm').map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</Select></Field>
          <Field label="Description"><Textarea value={pf.description} onChange={e => setPf({ ...pf, description: e.target.value })} /></Field></div>
      </Modal>
    </div>
  )
}
