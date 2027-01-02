import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Bar as RBar, BarChart, CartesianGrid, Cell, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { format, isToday, startOfMonth } from 'date-fns'
import { ArrowLeft, BadgeDollarSign, CalendarDays, CheckCircle2, Download, Flame, Paperclip, Pencil, Plus, Search, Trash2, TrendingUp, Upload, Wallet, X } from 'lucide-react'
import { Avatar, Badge, Bar, Button, Card, Confirm, Empty, Field, Input, Modal, PageHeader, Select, Stat, Tabs, Textarea, cx } from '../../../components/ui'
import ExpenseModal, { type ExpenseDraft } from '../../../components/ExpenseModal'
import ExpenseImport from '../../../components/ExpenseImport'
import PeriodTotals from '../../../components/PeriodTotals'
import { useMe, useStore, useUserName } from '../../../store/useStore'
import { CHART_COLORS, byCategory, dailySeries } from '../../../lib/metrics'
import { openStoredImage } from '../../../lib/docs'
import { downloadCSV, fmtDate, n0, pkr, pkrShort } from '../../../lib/format'
import { SITE_CATEGORIES, type ProjectExpense } from '../../../data/types'
import { INVESTOR_SHARE, investorCut, projectMoney } from '../../../lib/investors'
import { projectEnd, projectStats } from './Projects'

export default function ProjectDetail() {
  const { id } = useParams()
  const me = useMe()!
  const { expenseProjects, projectExpenses, users, investors, saveProjectExpense, deleteProjectExpense, updateExpenseProject, importProjectExpenses, setProjectSale, toast } = useStore()
  const name = useUserName()
  const p = expenseProjects.find(x => x.id === id)
  const rows = useMemo(() => projectExpenses.filter(e => e.projectId === id).sort((a, b) => +new Date(b.date) - +new Date(a.date)), [projectExpenses, id])
  const [range, setRange] = useState<'14' | '30' | 'all'>('30')
  const [cat, setCat] = useState(''); const [q, setQ] = useState(''); const [day, setDay] = useState(''); const [period, setPeriod] = useState('') // '' | yyyy | yyyy-MM
  const [imp, setImp] = useState(false)
  const [edit, setEdit] = useState<Partial<ExpenseDraft> | null>(null); const [del, setDel] = useState<ProjectExpense | null>(null)
  const [ep, setEp] = useState(false); const [pf, setPf] = useState({ name: '', location: '', budget: '', status: 'active', managerId: '', description: '', startDate: '', endDate: '', investorId: '' })
  const [selling, setSelling] = useState(false); const [sf, setSf] = useState({ price: '', date: '', buyer: '', note: '' }); const [unsell, setUnsell] = useState(false)
  const [closing, setClosing] = useState(false); const [closeDate, setCloseDate] = useState('')
  if (!p) return <div className="p-10 text-center text-sm">Project not found. <Link to="/admin/projects" className="text-gold-700 underline">Back</Link></div>
  if (me.role === 'pm' && p.managerId !== me.id) return <div className="p-10 text-center"><p className="font-bold text-brand-700">This project is managed by someone else</p></div>
  const end = projectEnd(p, rows)
  const done = p.status === 'completed'
  const s = projectStats(rows, p.startDate, end)
  const days = range === 'all' ? s.days : +range
  const series = dailySeries(rows, Math.min(days, 120), end)
  const maxDay = series.reduce((m, d) => d.total > m.total ? d : m, series[0] || { total: 0, day: '' })
  let run = 0
  // running total: by day for shorter projects, by month when the project ran for more than a year
  const cumulative = s.days <= 365
    ? dailySeries(rows, s.days, end).map(d => ({ label: d.label, total: (run += d.total) }))
    : (() => { const out: { label: string; total: number }[] = []; const first = startOfMonth(new Date(Math.min(new Date(p.startDate).getTime(), ...rows.map(e => new Date(e.date).getTime())))); for (let m = first; m <= end; m = new Date(m.getFullYear(), m.getMonth() + 1, 1)) { run += rows.filter(e => { const d = new Date(e.date); return d.getFullYear() === m.getFullYear() && d.getMonth() === m.getMonth() }).reduce((t, e) => t + e.amount, 0); out.push({ label: format(m, 'MMM yy'), total: run }) } return out })()
  const cats = byCategory(rows)
  const vendors = Object.entries(rows.reduce<Record<string, number>>((m, e) => { m[e.vendor || '—'] = (m[e.vendor || '—'] || 0) + e.amount; return m }, {})).sort((a, b) => b[1] - a[1]).slice(0, 5)
  const filtered = rows.filter(e => (!cat || e.category === cat) && (!day || format(new Date(e.date), 'yyyy-MM-dd') === day) && (!period || format(new Date(e.date), 'yyyy-MM').startsWith(period)) && (!q || `${e.description} ${e.vendor}`.toLowerCase().includes(q.toLowerCase())))
  const entryYears = [...new Set(rows.map(e => new Date(e.date).getFullYear()))].sort((a, b) => b - a)
  const entryMonths = (y: number) => [...new Set(rows.filter(e => new Date(e.date).getFullYear() === y).map(e => format(new Date(e.date), 'yyyy-MM')))].sort().reverse()
  const groups = filtered.reduce<[string, ProjectExpense[]][]>((g, e) => { const k = format(new Date(e.date), 'yyyy-MM-dd'); const last = g[g.length - 1]; if (last && last[0] === k) last[1].push(e); else g.push([k, [e]]); return g }, [])
  const pct = p.budget ? s.total / p.budget * 100 : 0
  const canEdit = me.role === 'owner' || p.managerId === me.id
  const isOwner = me.role === 'owner'
  const investor = investors.find(i => i.id === p.investorId)
  const money = projectMoney(p, projectExpenses)
  const sharePct = Math.round(INVESTOR_SHARE * 100)
  // the split for the price being typed in the sale window
  const typed = +sf.price.replace(/\D/g, '') || 0
  const typedProfit = typed - money.cost
  const typedInvestor = p.investorId ? investorCut(typedProfit) : 0
  const openSale = () => { setSf({ price: p.sale ? n0(p.sale.price) : '', date: format(p.sale ? new Date(p.sale.date) : new Date(), 'yyyy-MM-dd'), buyer: p.sale?.buyer || '', note: p.sale?.note || '' }); setSelling(true) }
  const saveSale = () => {
    if (!typed) return toast('Enter the sale price', 'warn')
    setProjectSale(p.id, { price: typed, date: new Date(`${sf.date}T12:00:00`).toISOString(), buyer: sf.buyer.trim() || undefined, note: sf.note.trim() || undefined }, me.id)
    setSelling(false); toast(investor ? `Sale recorded · ${pkr(typedInvestor)} added to ${investor.name}'s account` : 'Sale recorded')
  }
  const exportCsv = () => downloadCSV(`${p.name} expenses.csv`, [['Date', 'Category', 'Description', 'Vendor', 'Paid by', 'Amount (PKR)', 'Entered by'], ...filtered.map(e => [format(new Date(e.date), 'yyyy-MM-dd'), e.category, e.description, e.vendor, e.paidVia, e.amount, name(e.enteredBy)])])
  const openReceipt = (rid: string) => openStoredImage(rid, `receipt-${rid}.jpg`)
  return (
    <div className="mx-auto max-w-[1400px] p-5 lg:p-8">
      <Link to="/admin/projects" className="mb-3 inline-flex items-center gap-1.5 text-sm text-[#7b827c] hover:text-brand-700"><ArrowLeft size={15} /> {me.role === 'pm' ? 'My projects' : 'Project expenses'}</Link>
      <PageHeader title={<span className="flex items-center gap-3">{p.name}<Badge tone={p.status === 'active' ? 'green' : p.status === 'completed' ? 'dark' : 'amber'}>{p.status === 'active' ? 'Active' : p.status === 'completed' ? 'Completed' : 'On hold'}</Badge></span>}
        sub={<span className="flex flex-wrap items-center gap-x-3 gap-y-1">{p.location}<span className="flex items-center gap-1.5"><Avatar name={name(p.managerId)} size={18} color="#9A7A2C" />{name(p.managerId)}</span><span>Started {fmtDate(p.startDate)}{done && p.endDate ? ` · completed ${fmtDate(p.endDate)}` : ''}</span>{p.description && <span>· {p.description}</span>}</span>}
        actions={<>{isOwner && !p.sale && !p.investorId && <Button variant="outline" icon={<BadgeDollarSign size={15} />} onClick={openSale}>Record sale</Button>}{me.role === 'owner' && !done && <Button variant="outline" icon={<CheckCircle2 size={14} />} onClick={() => { setCloseDate(format(rows.length ? new Date(rows[0].date) : new Date(), 'yyyy-MM-dd')); setClosing(true) }}>Mark as completed</Button>}{me.role === 'owner' && <Button variant="outline" icon={<Pencil size={14} />} onClick={() => { setPf({ name: p.name, location: p.location, budget: p.budget ? n0(p.budget) : '', status: p.status, managerId: p.managerId, description: p.description, startDate: format(new Date(p.startDate), 'yyyy-MM-dd'), endDate: format(p.endDate ? new Date(p.endDate) : end, 'yyyy-MM-dd'), investorId: p.investorId || '' }); setEp(true) }}>Edit project</Button>}<Button variant="outline" icon={<Download size={15} />} onClick={exportCsv}>Export</Button>{canEdit && <Button variant="outline" icon={<Upload size={15} />} onClick={() => setImp(true)}>Import old data</Button>}{canEdit && <Button variant="gold" icon={<Plus size={15} />} onClick={() => setEdit({ projectId: p.id })}>Record expense</Button>}</>} />

      {isOwner && (p.sale || p.investorId) && (
        <div className="mb-5 rounded-xl border border-gold-200 bg-gold-50 p-4">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span className="flex h-9 w-9 flex-none items-center justify-center rounded-lg bg-gold-500 text-white"><BadgeDollarSign size={18} /></span>
            <div className="min-w-[200px] flex-1 text-sm">
              <p className="font-bold text-brand-700">{p.sale ? `Sold for ${pkr(money.price)} on ${fmtDate(p.sale.date)}${p.sale.buyer ? ` to ${p.sale.buyer}` : ''}` : 'Not sold yet'}</p>
              <p className="text-xs text-[#6d6550]">{investor ? <>Built with the money of <Link to={`/admin/investors/${investor.id}`} className="font-semibold text-gold-700 hover:underline">{investor.name}</Link>. {p.sale ? '' : `When it is sold, the profit is split ${sharePct} / ${100 - sharePct}.`}</> : p.investorId ? 'Its investor was removed.' : 'Dastoor\'s own money: the whole profit is company income.'}{p.sale?.note ? ` ${p.sale.note}` : ''}</p>
            </div>
            {p.sale ? <span className="flex gap-2"><Button size="sm" variant="outline" icon={<Pencil size={13} />} onClick={openSale}>Edit sale</Button><Button size="sm" variant="ghost" onClick={() => setUnsell(true)}>Undo sale</Button></span> : <Button size="sm" variant="gold" icon={<BadgeDollarSign size={14} />} onClick={openSale}>Record sale</Button>}
          </div>
          {p.sale && <div className="mt-3 grid grid-cols-2 gap-3 border-t border-gold-200 pt-3 text-sm lg:grid-cols-5">
            {[['Sold for', money.price], ['Total spent', money.cost], [money.profit < 0 ? 'Loss' : 'Profit', money.profit], [investor ? `${investor.name} · ${sharePct}%` : 'Investor share', money.investorShare], [`Dastoor income${investor ? ` · ${100 - sharePct}%` : ''}`, money.companyShare]].map(([l, v]) => <div key={l as string}><p className="text-[11px] text-[#8a7f60]">{l}</p><p className={cx('num font-extrabold', (v as number) < 0 ? 'text-[#B23B2E]' : 'text-brand-700')}>{pkr(v as number)}</p></div>)}
          </div>}
        </div>
      )}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5 [&>*:last-child]:col-span-2 lg:[&>*:last-child]:col-span-1">
        <Stat label="Total spent" value={pkrShort(s.total)} sub={p.budget ? `${pct.toFixed(0)}% of ${pkrShort(p.budget)} budget` : 'No budget set'} tone={pct > 90 ? 'down' : 'neutral'} icon={<Wallet size={16} />} />
        <Stat label={done ? 'Days in total' : 'Days running'} value={s.days} sub={`Money spent on ${s.spendDays} of them`} icon={<CalendarDays size={16} />} />
        <Stat label="Average per day" value={pkrShort(s.avg)} sub={`${pkrShort(s.avgActive)} on working days`} icon={<TrendingUp size={16} />} />
        <Stat label="Highest-spend day" value={s.top ? pkrShort(s.top[1]) : '—'} sub={s.top ? <button onClick={() => setDay(s.top![0])} className="font-semibold text-gold-700 hover:underline">{format(new Date(s.top[0]), 'EEE d MMM yyyy')} →</button> : 'No entries yet'} icon={<Flame size={16} />} />
        {done ? <Stat label="Entries" value={n0(rows.length)} sub={rows.length ? `${fmtDate(rows[rows.length - 1].date)} to ${fmtDate(rows[0].date)}` : 'None yet'} icon={<CalendarDays size={16} />} /> : <Stat label="Spent today" value={pkrShort(s.today)} sub={`${rows.filter(e => isToday(new Date(e.date))).length} entries`} icon={<CalendarDays size={16} />} />}
      </div>
      {p.budget > 0 && <div className="mt-4"><div className="mb-1 flex justify-between text-xs text-[#888]"><span>Budget used</span><span>{pkr(s.total)} of {pkr(p.budget)} · {s.total > p.budget ? `${pkr(s.total - p.budget)} over budget` : `${pkr(p.budget - s.total)} left`}</span></div><Bar value={s.total} max={p.budget} color={pct > 90 ? '#B23B2E' : p.color} h={10} /></div>}

      <div className="mt-5 grid gap-5 xl:grid-cols-[1.6fr_1fr]">
        <Card title="Daily spending" action={<Tabs value={range} onChange={setRange} tabs={[{ id: '14', label: done ? 'Last 14 days' : '14 days' }, { id: '30', label: done ? 'Last 30 days' : '30 days' }, { id: 'all', label: 'Since start' }]} />}>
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
        <Card title={p.budget ? 'Total spent against budget' : 'Total spent over time'}>
          <div className="h-52"><ResponsiveContainer><LineChart data={cumulative} margin={{ left: -6, top: 10, right: 10 }}><CartesianGrid vertical={false} stroke="#EFECE4" /><XAxis dataKey="label" tick={{ fontSize: 10, fill: '#999' }} interval={Math.max(0, Math.floor(cumulative.length / 8))} tickLine={false} axisLine={false} /><YAxis tick={{ fontSize: 10, fill: '#999' }} tickFormatter={v => pkrShort(v)} tickLine={false} axisLine={false} domain={[0, Math.max(p.budget * 1.05, run)]} /><Tooltip formatter={(v: any) => pkr(v)} />{p.budget > 0 && <ReferenceLine y={p.budget} stroke="#B23B2E" strokeDasharray="5 4" label={{ value: `Budget ${pkrShort(p.budget)}`, position: 'insideTopRight', fontSize: 10, fill: '#B23B2E' }} />}<Line type="monotone" dataKey="total" stroke={p.color} strokeWidth={2.5} dot={false} name="Spent" /></LineChart></ResponsiveContainer></div>
        </Card>
        <Card title="Biggest vendors"><div className="space-y-3">{vendors.map(([v, t]) => <div key={v} className="flex items-center justify-between text-sm"><span className="truncate pr-3">{v}</span><b className="num">{pkrShort(t)}</b></div>)}</div></Card>
      </div>

      <div className="mt-5"><PeriodTotals rows={rows} selected={period} onPick={v => { setPeriod(period === v ? '' : v); setDay('') }} title="Spending by year and month" /></div>

      <Card className="mt-5" pad={false}>
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-4">
          <h3 className="mr-2 text-[15px] font-bold text-brand-700">Entries</h3>
          {entryYears.length > 0 && <Select value={period} onChange={e => { setPeriod(e.target.value); setDay('') }} className="w-auto min-w-0 flex-1 sm:flex-none" aria-label="Period"><option value="">All dates</option>{entryYears.map(y => <optgroup key={y} label={String(y)}><option value={String(y)}>All of {y}</option>{entryMonths(y).map(m => <option key={m} value={m}>{format(new Date(`${m}-01T00:00:00`), 'MMMM yyyy')}</option>)}</optgroup>)}</Select>}
          <div className="flex min-w-[200px] flex-1 items-center gap-2 rounded-lg border border-[#DCD8CD] px-3 py-2"><Search size={15} className="text-[#999]" /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Search description or vendor" className="w-full bg-transparent text-sm outline-none" /></div>
          <Select value={cat} onChange={e => setCat(e.target.value)} className="w-auto min-w-0 flex-1 sm:flex-none"><option value="">All categories</option>{[...new Set([...SITE_CATEGORIES, ...rows.map(e => e.category)])].map(c => <option key={c}>{c}</option>)}</Select>
          <Input type="date" value={day} onChange={e => setDay(e.target.value)} className="w-auto min-w-0 flex-1 sm:flex-none" />
          {(cat || day || q || period) && <Button size="sm" variant="ghost" icon={<X size={13} />} onClick={() => { setCat(''); setDay(''); setQ(''); setPeriod('') }}>Clear</Button>}
          <span className="ml-auto text-sm text-[#666]">{filtered.length} entries · <b className="text-brand-700">{pkr(filtered.reduce((t, e) => t + e.amount, 0))}</b></span>
        </div>
        {groups.length ? <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr><th className="th pl-5">Category</th><th className="th">Description</th><th className="th">Vendor</th><th className="th">Paid by</th><th className="th">Entered by</th><th className="th text-right">Amount</th><th className="th pr-5 text-right"></th></tr></thead>
          <tbody>{groups.slice(0, 60).map(([d, es]) => [
            <tr key={d} className="bg-[#FAF8F2]"><td colSpan={5} className={cx('px-5 py-2 text-xs font-bold', s.top?.[0] === d ? 'text-gold-700' : 'text-brand-700')}>{format(new Date(d), 'EEEE d MMMM yyyy')}{s.top?.[0] === d && <Badge tone="gold" className="ml-2">Highest-spend day</Badge>}</td><td className="num px-3 py-2 text-right text-xs font-bold text-brand-700">{pkr(es.reduce((t, e) => t + e.amount, 0))}</td><td /></tr>,
            ...es.map(e => <tr key={e.id} className="group hover:bg-[#FAF9F6]"><td className="td pl-5"><Badge>{e.category}</Badge></td><td className="td">{e.description}{e.receiptId && <button onClick={() => openReceipt(e.receiptId!)} className="ml-2 inline-flex items-center gap-0.5 text-[11px] font-semibold text-gold-700 hover:underline"><Paperclip size={11} />receipt</button>}</td><td className="td text-[#666]">{e.vendor}</td><td className="td text-[#666]">{e.paidVia}</td><td className="td text-[#666]">{name(e.enteredBy)}</td><td className="td num text-right font-semibold">{n0(e.amount)}</td>
              <td className="td pr-5 text-right">{canEdit && <span className="inline-flex gap-1 opacity-60 group-hover:opacity-100"><button onClick={() => setEdit({ ...e })} className="rounded p-1.5 hover:bg-brand-50" aria-label="Edit"><Pencil size={14} /></button><button onClick={() => setDel(e)} className="rounded p-1.5 hover:bg-[#FDF3F1] hover:text-[#B23B2E]" aria-label="Delete"><Trash2 size={14} /></button></span>}</td></tr>),
          ])}</tbody></table>{groups.length > 60 && <p className="border-t border-line px-5 py-3 text-xs text-[#999]">Showing the latest 60 days with spending. Pick a year or month above (or click one in the table) to see older entries, or Export to get everything.</p>}</div> : <Empty title="No entries" sub={cat || day || q || period ? 'Nothing matches these filters.' : 'Record the first expense for this site.'} action={canEdit && !(cat || day || q || period) ? <Button variant="gold" onClick={() => setEdit({ projectId: p.id })}>Record expense</Button> : undefined} />}
      </Card>

      <ExpenseModal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Edit expense' : `Record expense · ${p.name}`} categories={SITE_CATEGORIES} withVendor initial={edit || undefined}
        onSave={(e, another) => { saveProjectExpense({ id: e.id, projectId: p.id, date: e.date, category: e.category, description: e.description, vendor: e.vendor || '', amount: e.amount, paidVia: e.paidVia, enteredBy: (edit as any)?.enteredBy || me.id, receiptId: e.receiptId } as any, me.id); const m = format(new Date(e.date), 'yyyy-MM'); if (period && !m.startsWith(period)) setPeriod(m); toast(e.id ? 'Entry updated' : `${pkr(e.amount)} recorded · ${fmtDate(e.date)}`); if (!another) setEdit(null) }} />
      <ExpenseImport open={imp} onClose={() => setImp(false)} title={`Import old expenses · ${p.name}`} categories={SITE_CATEGORIES} withVendor fileName={p.name.replace(/[^\w]+/g, '-').toLowerCase()}
        onImport={list => { importProjectExpenses(p.id, list.map(r => ({ date: new Date(`${r.date}T12:00:00`).toISOString(), category: r.category, description: r.description, vendor: r.vendor, amount: r.amount, paidVia: r.paidVia })), me.id); setPeriod(''); toast(`${list.length} expenses added to ${p.name}`) }} />
      <Modal open={closing} onClose={() => setClosing(false)} title={`Mark ${p.name} as completed`} width={420} footer={<><Button variant="outline" onClick={() => setClosing(false)}>Cancel</Button><Button icon={<CheckCircle2 size={15} />} onClick={() => { updateExpenseProject(p.id, { status: 'completed', endDate: new Date(`${closeDate}T12:00:00`).toISOString() }); setClosing(false); toast(`${p.name} marked as completed`) }}>Mark as completed</Button></>}>
        <div className="space-y-3 text-sm"><p className="text-[#555]">The project moves to the Completed tab and its figures stop counting days after this date. You can still add or correct old entries, and reopen it from Edit project.</p><Field label="Completion date"><Input type="date" value={closeDate} min={format(new Date(p.startDate), 'yyyy-MM-dd')} max={format(new Date(), 'yyyy-MM-dd')} onChange={e => setCloseDate(e.target.value)} /></Field></div>
      </Modal>
      <Confirm open={!!del} onClose={() => setDel(null)} danger title="Delete this entry?" confirmLabel="Delete" body={del && <>Remove <b>{pkr(del.amount)}</b> · {del.description} on {fmtDate(del.date)}? The deletion is recorded in the activity log.</>} onConfirm={() => { deleteProjectExpense(del!.id, me.id); toast('Entry deleted') }} />
      <Modal open={ep} onClose={() => setEp(false)} title="Edit project" width={480} footer={<><Button variant="outline" onClick={() => setEp(false)}>Cancel</Button><Button onClick={() => { if (!pf.name.trim()) return toast('The project needs a name', 'warn'); if (pf.status === 'completed' && pf.endDate < pf.startDate) return toast('The completion date is before the start date', 'warn'); updateExpenseProject(p.id, { name: pf.name.trim(), location: pf.location, budget: +pf.budget.replace(/\D/g, '') || 0, status: pf.status as any, managerId: pf.managerId, description: pf.description, startDate: new Date(`${pf.startDate}T12:00:00`).toISOString(), endDate: pf.status === 'completed' ? new Date(`${pf.endDate}T12:00:00`).toISOString() : undefined, investorId: pf.investorId || undefined }); setEp(false); toast('Project updated') }}>Save</Button></>}>
        <div className="space-y-3"><Field label="Name"><Input value={pf.name} onChange={e => setPf({ ...pf, name: e.target.value })} /></Field><Field label="Location"><Input value={pf.location} onChange={e => setPf({ ...pf, location: e.target.value })} /></Field>
          <div className="grid gap-3 sm:grid-cols-2"><Field label="Budget (PKR) · optional" hint="Planned total spend. Empty = no budget"><Input value={pf.budget} onChange={e => { const d = e.target.value.replace(/\D/g, ''); setPf({ ...pf, budget: d ? Number(d).toLocaleString('en-PK') : '' }) }} /></Field><Field label="Status"><Select value={pf.status} onChange={e => setPf({ ...pf, status: e.target.value })}><option value="active">Active</option><option value="on hold">On hold</option><option value="completed">Completed</option></Select></Field></div>
          <div className="grid gap-3 sm:grid-cols-2"><Field label="Start date"><Input type="date" value={pf.startDate} max={format(new Date(), 'yyyy-MM-dd')} onChange={e => setPf({ ...pf, startDate: e.target.value })} /></Field>{pf.status === 'completed' && <Field label="Completion date"><Input type="date" value={pf.endDate} min={pf.startDate} max={format(new Date(), 'yyyy-MM-dd')} onChange={e => setPf({ ...pf, endDate: e.target.value })} /></Field>}</div>
          <Field label="Project manager" hint="To add a new one: Settings → Team accounts → Add person, role Project manager"><Select value={pf.managerId} onChange={e => setPf({ ...pf, managerId: e.target.value })}>{users.filter(u => u.role === 'pm').map(u => <option key={u.id} value={u.id}>{u.name}{u.active ? '' : ' (deactivated)'}</option>)}<option value={me.id}>{me.name} (owner, no separate manager)</option></Select></Field>
          <Field label="Built with an investor's money?" hint={p.sale ? 'This project is sold: changing the investor moves its profit share to the new account.' : 'The investor sees this project and its spending in their account.'}><Select value={pf.investorId} onChange={e => setPf({ ...pf, investorId: e.target.value })}><option value="">No, Dastoor's own money</option>{investors.map(i => <option key={i.id} value={i.id}>{i.name}</option>)}</Select></Field>
          <Field label="Description"><Textarea value={pf.description} onChange={e => setPf({ ...pf, description: e.target.value })} /></Field></div>
      </Modal>
      <Modal open={selling} onClose={() => setSelling(false)} title={p.sale ? `Edit the sale of ${p.name}` : `Record the sale of ${p.name}`} width={500} footer={<><Button variant="outline" onClick={() => setSelling(false)}>Cancel</Button><Button icon={<BadgeDollarSign size={15} />} onClick={saveSale}>{p.sale ? 'Save sale' : 'Record sale'}</Button></>}>
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Sold for (PKR)"><Input value={sf.price} onChange={e => { const d = e.target.value.replace(/\D/g, ''); setSf({ ...sf, price: d ? Number(d).toLocaleString('en-PK') : '' }) }} inputMode="numeric" placeholder="e.g. 38,500,000" autoFocus /></Field>
            <Field label="Sale date"><Input type="date" value={sf.date} max={format(new Date(), 'yyyy-MM-dd')} onChange={e => setSf({ ...sf, date: e.target.value })} /></Field>
          </div>
          <Field label="Buyer (optional)"><Input value={sf.buyer} onChange={e => setSf({ ...sf, buyer: e.target.value })} /></Field>
          <Field label="Note (optional)"><Input value={sf.note} onChange={e => setSf({ ...sf, note: e.target.value })} placeholder="e.g. Payment in two parts" /></Field>
          <div className="rounded-lg border border-line bg-[#FAF9F6] p-4 text-sm">
            {([['Sold for', typed], ['Total spent on the project', -money.cost], [typedProfit < 0 ? 'Loss' : 'Profit', typedProfit, true], ...(p.investorId ? [[typedProfit < 0 ? `${investor?.name || 'Investor'} · no share of a loss` : `${investor?.name || 'Investor'} · ${sharePct}%`, typedInvestor], [typedProfit < 0 ? 'Dastoor carries the loss' : `Dastoor income · ${100 - sharePct}%`, typedProfit - typedInvestor, true]] : [['Dastoor income (no investor)', typedProfit, true]])] as [string, number, boolean?][]).map(([l, v, b]) => (
              <div key={l} className={cx('flex justify-between border-b border-[#EEE9DD] py-1.5 last:border-0', b && 'font-bold text-brand-700', typed > 0 && v < 0 && b && 'text-[#B23B2E]')}><span>{l}</span><span className="num">{typed ? pkr(v) : '—'}</span></div>
            ))}
          </div>
          <p className="text-xs text-[#8b8f88]">{investor ? `${investor.name}'s share of a profit is added to their account at once and they see it when they sign in. A loss is Dastoor's alone. ` : ''}The project is marked as completed. Expenses added later change the profit and the split automatically.</p>
        </div>
      </Modal>
      <Confirm open={unsell} onClose={() => setUnsell(false)} danger title="Undo this sale?" confirmLabel="Undo sale" body={<>The sale of <b>{p.name}</b> is removed{investor ? <> and <b>{pkr(money.investorShare)}</b> comes off {investor.name}'s account</> : ''}. The project stays completed; its expenses are not touched.</>} onConfirm={() => { setProjectSale(p.id, null, me.id); toast('Sale removed') }} />
    </div>
  )
}
