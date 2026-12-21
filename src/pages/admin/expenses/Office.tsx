import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Bar as RBar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { endOfMonth, format, isSameMonth, isToday, startOfMonth, subMonths, getDate, getDaysInMonth } from 'date-fns'
import { CalendarDays, Download, Paperclip, Pencil, Plus, Receipt, Search, Trash2, TrendingDown, TrendingUp, Wallet, X } from 'lucide-react'
import { Badge, Button, Card, Confirm, Empty, PageHeader, Select, Stat, Tabs, cx } from '../../../components/ui'
import ExpenseModal, { type ExpenseDraft } from '../../../components/ExpenseModal'
import { useMe, useStore, useUserName } from '../../../store/useStore'
import { CHART_COLORS, byCategory, dailySeries, isThisWeek } from '../../../lib/metrics'
import { openStoredImage } from '../../../lib/docs'
import { downloadCSV, fmtDate, n0, pkr, pkrShort } from '../../../lib/format'
import { OFFICE_CATEGORIES, type OfficeExpense } from '../../../data/types'

export default function Office() {
  const me = useMe()!
  const [params, setParams] = useSearchParams()
  const { officeExpenses: rows, saveOfficeExpense, deleteOfficeExpense, toast } = useStore()
  const name = useUserName()
  const [edit, setEdit] = useState<Partial<ExpenseDraft> | null>(null); const [del, setDel] = useState<OfficeExpense | null>(null)
  const [range, setRange] = useState<'30' | '90'>('30')
  const [dayToDay, setDayToDay] = useState(false)
  const months = Array.from({ length: 6 }, (_, i) => subMonths(startOfMonth(new Date()), i))
  const [month, setMonth] = useState(format(new Date(), 'yyyy-MM'))
  const [cat, setCat] = useState(''); const [q, setQ] = useState('')
  useEffect(() => { if (params.get('add') === '1') { setEdit({}); setParams({}, { replace: true }) } }, [params]) // eslint-disable-line
  const now = new Date()
  const sum = (xs: OfficeExpense[]) => xs.reduce((s, e) => s + e.amount, 0)
  const thisMonth = rows.filter(e => isSameMonth(new Date(e.date), now))
  const lastMonthSame = rows.filter(e => isSameMonth(new Date(e.date), subMonths(now, 1)) && getDate(new Date(e.date)) <= getDate(now))
  const change = sum(lastMonthSame) ? (sum(thisMonth) - sum(lastMonthSame)) / sum(lastMonthSame) * 100 : 0
  const today = rows.filter(e => isToday(new Date(e.date)))
  const week = rows.filter(e => isThisWeek(e.date))
  const series = dailySeries(dayToDay ? rows.filter(e => e.category !== 'Rent' && e.category !== 'Salaries') : rows, +range)
  const peak = series.reduce((m, d) => d.total > m.total ? d : m, series[0])
  const monthly = useMemo(() => [...months].reverse().map(m => { const xs = rows.filter(e => isSameMonth(new Date(e.date), m)); const o: any = { month: format(m, 'MMM') }; for (const c of OFFICE_CATEGORIES) o[c] = xs.filter(e => e.category === c).reduce((s, e) => s + e.amount, 0); o.total = sum(xs); return o }), [rows]) // eslint-disable-line
  const sel = new Date(`${month}-01T00:00:00`)
  const inMonth = rows.filter(e => new Date(e.date) >= startOfMonth(sel) && new Date(e.date) <= endOfMonth(sel))
  const cats = byCategory(inMonth)
  const filtered = inMonth.filter(e => (!cat || e.category === cat) && (!q || e.description.toLowerCase().includes(q.toLowerCase()))).sort((a, b) => +new Date(b.date) - +new Date(a.date))
  const daysSoFar = isSameMonth(sel, now) ? getDate(now) : getDaysInMonth(sel)
  const canEdit = me.role === 'owner' || me.role === 'admin'
  const exportCsv = () => downloadCSV(`office-expenses-${month}.csv`, [['Date', 'Category', 'Description', 'Paid by', 'Amount (PKR)', 'Entered by'], ...filtered.map(e => [format(new Date(e.date), 'yyyy-MM-dd'), e.category, e.description, e.paidVia, e.amount, name(e.enteredBy)])])
  const openReceipt = (rid: string) => openStoredImage(rid, `receipt-${rid}.jpg`)
  return (
    <div className="mx-auto max-w-[1400px] p-5 lg:p-8">
      <PageHeader title="Office expenses" sub="Day-to-day running costs of the office, entered by the admin" actions={<><Button variant="outline" icon={<Download size={15} />} onClick={exportCsv}>Export</Button>{canEdit && <Button variant="gold" icon={<Plus size={15} />} onClick={() => setEdit({})}>Record expense</Button>}</>} />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Today" value={pkrShort(sum(today))} sub={`${today.length} entries`} icon={<CalendarDays size={16} />} />
        <Stat label="This week" value={pkrShort(sum(week))} sub={`${week.length} entries`} icon={<Receipt size={16} />} />
        <Stat label={`${format(now, 'MMMM')} so far`} value={pkrShort(sum(thisMonth))} sub={Math.abs(change) < 1 && sum(lastMonthSame) ? 'In line with last month' : sum(lastMonthSame) ? <span className="flex items-center gap-1">{change >= 0 ? <TrendingUp size={12} /> : <TrendingDown size={12} />}{Math.abs(change).toFixed(0)}% vs same days last month</span> : 'First month'} tone={change > 10 ? 'down' : 'up'} icon={<Wallet size={16} />} />
        <Stat label="Average per day" value={pkrShort(sum(thisMonth) / Math.max(1, getDate(now)))} sub="This month, including rent and salaries" icon={<TrendingUp size={16} />} />
      </div>
      <div className="mt-5 grid gap-5 xl:grid-cols-[1.6fr_1fr]">
        <Card title="Daily spending" action={<Tabs value={range} onChange={setRange} tabs={[{ id: '30', label: '30 days' }, { id: '90', label: '90 days' }]} />}>
          <div className="h-64"><ResponsiveContainer><BarChart data={series} margin={{ left: -6, top: 6 }}><CartesianGrid vertical={false} stroke="#EFECE4" /><XAxis dataKey="label" tick={{ fontSize: 10, fill: '#999' }} interval={Math.floor(series.length / 10)} tickLine={false} axisLine={false} /><YAxis tick={{ fontSize: 10, fill: '#999' }} tickFormatter={v => pkrShort(v)} tickLine={false} axisLine={false} /><Tooltip formatter={(v: any) => [pkr(v), 'Spent']} cursor={{ fill: '#F4F1E9' }} /><RBar dataKey="total" radius={[3, 3, 0, 0]}>{series.map(d => <Cell key={d.day} fill={d.day === peak.day ? '#B8963E' : '#3F6B4A'} />)}</RBar></BarChart></ResponsiveContainer></div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#888]"><span><span className="text-gold-600">■</span> Highest day: {format(new Date(peak.day), 'd MMM')} · {pkr(peak.total)}</span><label className="flex cursor-pointer items-center gap-2 font-semibold text-brand-700"><input type="checkbox" checked={dayToDay} onChange={e => setDayToDay(e.target.checked)} className="accent-[#1E3A24]" />Hide rent &amp; salaries</label></div>
        </Card>
        <Card title="Last 6 months" action="by category">
          <div className="h-64"><ResponsiveContainer><BarChart data={monthly} margin={{ left: -6, top: 6 }}><CartesianGrid vertical={false} stroke="#EFECE4" /><XAxis dataKey="month" tick={{ fontSize: 11, fill: '#777' }} tickLine={false} axisLine={false} /><YAxis tick={{ fontSize: 10, fill: '#999' }} tickFormatter={v => pkrShort(v)} tickLine={false} axisLine={false} /><Tooltip formatter={(v: any) => pkr(v)} cursor={{ fill: '#F4F1E9' }} />{OFFICE_CATEGORIES.map((c, i) => <RBar key={c} dataKey={c} stackId="m" fill={CHART_COLORS[i % CHART_COLORS.length]} />)}</BarChart></ResponsiveContainer></div>
        </Card>
      </div>
      <div className="mt-5 grid gap-5 xl:grid-cols-[1fr_1.6fr]">
        <Card title={`${format(sel, 'MMMM yyyy')} by category`} action={pkr(sum(inMonth))}>
          {cats.length ? <>
            <div className="h-48"><ResponsiveContainer><PieChart><Pie data={cats} dataKey="total" nameKey="category" innerRadius={50} outerRadius={80} paddingAngle={1.5} onClick={(d: any) => setCat(cat === d.category ? '' : d.category)} cursor="pointer">{cats.map((c, i) => <Cell key={c.category} fill={CHART_COLORS[OFFICE_CATEGORIES.indexOf(c.category as any) % CHART_COLORS.length] || CHART_COLORS[i]} stroke="#fff" />)}</Pie><Tooltip formatter={(v: any) => pkr(v)} /></PieChart></ResponsiveContainer></div>
            <div className="mt-2 space-y-1.5">{cats.map(c => <button key={c.category} onClick={() => setCat(cat === c.category ? '' : c.category)} className={cx('flex w-full items-center justify-between rounded-lg px-2 py-1 text-sm hover:bg-[#FAF9F6]', cat === c.category && 'bg-gold-50')}><span className="flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-sm" style={{ background: CHART_COLORS[OFFICE_CATEGORIES.indexOf(c.category as any) % CHART_COLORS.length] }} />{c.category}</span><span className="num"><b>{pkrShort(c.total)}</b> <span className="text-xs text-[#999]">{(c.total / sum(inMonth) * 100).toFixed(0)}%</span></span></button>)}</div>
          </> : <p className="text-sm text-[#999]">No spending recorded this month.</p>}
        </Card>
        <Card pad={false}>
          <div className="flex flex-wrap items-center gap-2 border-b border-line p-4">
            <Select value={month} onChange={e => { setMonth(e.target.value); setCat('') }} className="w-auto font-semibold">{months.map(m => <option key={+m} value={format(m, 'yyyy-MM')}>{format(m, 'MMMM yyyy')}</option>)}</Select>
            <div className="flex min-w-[180px] flex-1 items-center gap-2 rounded-lg border border-[#DCD8CD] px-3 py-2"><Search size={15} className="text-[#999]" /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Search" className="w-full bg-transparent text-sm outline-none" /></div>
            <Select value={cat} onChange={e => setCat(e.target.value)} className="w-auto"><option value="">All categories</option>{OFFICE_CATEGORIES.map(c => <option key={c}>{c}</option>)}</Select>
            {(cat || q) && <Button size="sm" variant="ghost" icon={<X size={13} />} onClick={() => { setCat(''); setQ('') }}>Clear</Button>}
          </div>
          <div className="flex justify-between border-b border-line bg-[#FAF8F2] px-5 py-2 text-xs text-[#666]"><span>{filtered.length} entries · average {pkrShort(sum(filtered) / Math.max(1, daysSoFar))} a day</span><b className="text-brand-700">{pkr(sum(filtered))}</b></div>
          {filtered.length ? <div className="scroll-thin max-h-[480px] overflow-auto"><table className="w-full text-sm"><thead className="sticky top-0 bg-white"><tr><th className="th pl-5">Date</th><th className="th">Category</th><th className="th">Description</th><th className="th">Paid by</th><th className="th text-right">Amount</th><th className="th pr-5" /></tr></thead>
            <tbody>{filtered.map(e => <tr key={e.id} className="group hover:bg-[#FAF9F6]"><td className="td whitespace-nowrap pl-5 text-[#666]">{fmtDate(e.date)}</td><td className="td"><Badge>{e.category}</Badge></td><td className="td">{e.description}{e.receiptId && <button onClick={() => openReceipt(e.receiptId!)} className="ml-2 inline-flex items-center gap-0.5 text-[11px] font-semibold text-gold-700 hover:underline"><Paperclip size={11} />receipt</button>}</td><td className="td text-[#666]">{e.paidVia}</td><td className="td num text-right font-semibold">{n0(e.amount)}</td>
              <td className="td pr-5 text-right">{canEdit && <span className="inline-flex gap-1 opacity-60 group-hover:opacity-100"><button onClick={() => setEdit({ ...e })} className="rounded p-1.5 hover:bg-brand-50" aria-label="Edit"><Pencil size={14} /></button><button onClick={() => setDel(e)} className="rounded p-1.5 hover:bg-[#FDF3F1] hover:text-[#B23B2E]" aria-label="Delete"><Trash2 size={14} /></button></span>}</td></tr>)}</tbody></table></div>
            : <Empty title="No entries" sub="Nothing recorded for these filters." />}
        </Card>
      </div>
      <ExpenseModal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Edit office expense' : 'Record an office expense'} categories={OFFICE_CATEGORIES} initial={edit || undefined}
        onSave={(e, another) => { saveOfficeExpense({ id: e.id, date: e.date, category: e.category, description: e.description, amount: e.amount, paidVia: e.paidVia, enteredBy: (edit as any)?.enteredBy || me.id, receiptId: e.receiptId } as any, me.id); toast(e.id ? 'Entry updated' : `${pkr(e.amount)} recorded`); if (!another) setEdit(null) }} />
      <Confirm open={!!del} onClose={() => setDel(null)} danger title="Delete this entry?" confirmLabel="Delete" body={del && <>Remove <b>{pkr(del.amount)}</b> · {del.description} on {fmtDate(del.date)}?</>} onConfirm={() => { deleteOfficeExpense(del!.id, me.id); toast('Entry deleted') }} />
    </div>
  )
}
